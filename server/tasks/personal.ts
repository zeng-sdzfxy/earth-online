import {
  growthInput,
  checkedPoints,
  saveTaskGrowth,
  readTaskGrowth,
} from "./growth.ts";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { ATTRIBUTES, REWARDS, dateInZone, shiftDate } from "../domain/rules.ts";
import { taskOccurrence } from "./service.ts";
import type { User, Task } from "../../src/shared.ts";
const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "日期无效",
  );
const weekdays = z
  .array(z.number().int().min(1).max(7))
  .max(7)
  .refine((v) => new Set(v).size === v.length);
const dates = z
  .array(daySchema)
  .max(366)
  .refine((v) => new Set(v).size === v.length);
const settingsSchema = z
  .object({ paused: z.boolean(), weekdays, restDates: dates })
  .strict();
const configSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    type: z.enum(["side", "daily"]),
    difficulty: z.enum(["easy", "normal", "hard"]),
    attribute: z.string().refine((v) => ATTRIBUTES.some((a) => a.key === v)),
    minutes: z.number().int().min(5).max(120),
    goalId: z.string().uuid().nullable(),
    weekdays,
    dates,
    paused: z.boolean(),
    growth: growthInput.optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.type === "side"
        ? v.weekdays.length === 0 && v.dates.length === 1
        : v.weekdays.length > 0 !== v.dates.length > 0,
    "支线指定一天；日常选择每周或指定日期之一",
  );
const inputSchema = z
  .object({
    revision: z.number().int().nonnegative(),
    requestKey: z.string().uuid(),
    operation: z.discriminatedUnion("kind", [
      z
        .object({
          kind: z.literal("save"),
          id: z.string().uuid(),
          config: configSchema,
        })
        .strict(),
      z
        .object({ kind: z.literal("settings"), config: settingsSchema })
        .strict(),
      z
        .object({
          kind: z.literal("backfill"),
          taskId: z.string().uuid(),
          day: daySchema,
        })
        .strict(),
      z
        .object({
          kind: z.literal("undoBackfill"),
          completionId: z.string().uuid(),
        })
        .strict(),
    ]),
  })
  .strict();
type Config = z.infer<typeof configSchema>;
type Settings = z.infer<typeof settingsSchema>;
interface Version {
  entity_id: string;
  version: number;
  effective_day: string;
  config_json: string;
  created_at: string;
}
interface Completion {
  id: string;
  reversed: number;
  revision: number;
  local_date: string;
  completed_at: string;
}
interface Dependencies {
  requireUser: (id: string) => User;
  clock: () => Date;
  transaction: <T>(fn: () => T) => T;
  awardCompletion: (id: string, c: string, r: number) => void;
  reverseCompletion: (id: string, c: string, r: number) => void;
  refreshAchievements: (id: string) => void;
}
const defaults: Settings = {
  paused: false,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  restDates: [],
};
export function createPersonalSchedules(db: DatabaseSync, deps: Dependencies) {
  const { requireUser, clock, transaction } = deps;
  const today = (id: string) => dateInZone(clock(), requireUser(id).timezone);
  const stamp = () => clock().toISOString();
  const one = <T>(sql: string, ...p: (string | number)[]) =>
    db.prepare(sql).get(...p) as T | undefined;
  const all = <T>(sql: string, ...p: (string | number)[]) =>
    db.prepare(sql).all(...p) as T[];
  const revision = (id: string) =>
    Number(
      one<{ n: number }>(
        "SELECT COALESCE(MAX(revision),0) n FROM personal_operations WHERE user_id=?",
        id,
      )!.n,
    );
  const versions = (id: string) =>
    all<Version>(
      "SELECT * FROM personal_schedule_versions WHERE user_id=? ORDER BY entity_id,version",
      id,
    );
  function effective<T>(
    rows: Version[],
    entity: string,
    day: string,
  ): T | undefined {
    return rows
      .filter((v) => v.entity_id === entity && v.effective_day <= day)
      .map((v) => JSON.parse(v.config_json) as T)
      .at(-1);
  }
  function allowed(id: string, day = today(id)) {
    const c = effective<Settings>(versions(id), "settings", day) ?? defaults;
    const weekday = new Date(day + "T12:00:00Z").getUTCDay() || 7;
    return (
      !c.paused && c.weekdays.includes(weekday) && !c.restDates.includes(day)
    );
  }
  function tick(id: string) {
    return transaction(() => {
      const day = today(id);
      if (!allowed(id, day)) return;
      const rows = versions(id),
        weekday = new Date(day + "T12:00:00Z").getUTCDay() || 7;
      for (const entity of new Set(rows.map((r) => r.entity_id))) {
        if (entity === "settings") continue;
        const v = rows
          .filter((r) => r.entity_id === entity && r.effective_day <= day)
          .at(-1);
        if (!v) continue;
        const c = JSON.parse(v.config_json) as Config;
        if (
          c.paused ||
          !(c.dates.includes(day) || c.weekdays.includes(weekday))
        )
          continue;
        if (
          one(
            "SELECT 1 FROM personal_instances WHERE user_id=? AND series_id=? AND local_date=?",
            id,
            entity,
            day,
          )
        )
          continue;
        // A one-off side series may issue exactly once, including after schedule edits.
        if (
          c.type === "side" &&
          one(
            "SELECT 1 FROM personal_instances WHERE user_id=? AND series_id=?",
            id,
            entity,
          )
        )
          continue;
        const taskId = randomUUID(),
          reward = REWARDS[c.difficulty];
        db.prepare(
          "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,rationale,minutes) VALUES(?,?,?,?,?,?,?,?,?,?,'personal',?,?,?)",
        ).run(
          taskId,
          id,
          c.goalId,
          c.title,
          c.type,
          c.difficulty,
          c.attribute,
          reward.exp,
          reward.coins,
          stamp(),
          day,
          "本人日程；基础奖励快照；不叠加天赋",
          c.minutes,
        );
        if (c.growth) saveTaskGrowth(db, id, taskId, c.growth, stamp());
        db.prepare("INSERT INTO personal_instances VALUES(?,?,?,?,?,?)").run(
          id,
          entity,
          day,
          taskId,
          v.version,
          stamp(),
        );
      }
    });
  }
  function read(id: string) {
    const day = today(id),
      rows = versions(id);
    return {
      today: day,
      timezone: requireUser(id).timezone,
      revision: revision(id),
      allowed: allowed(id, day),
      settings: effective<Settings>(rows, "settings", day) ?? defaults,
      pendingSettings:
        rows
          .filter((v) => v.entity_id === "settings" && v.effective_day > day)
          .at(-1) ?? null,
      series: [...new Set(rows.map((v) => v.entity_id))]
        .filter((v) => v !== "settings")
        .map((entity) => {
          const list = rows.filter((v) => v.entity_id === entity);
          return {
            id: entity,
            current: effective<Config>(rows, entity, day) ?? null,
            latest: JSON.parse(list.at(-1)!.config_json) as Config,
            effectiveDay: list.at(-1)!.effective_day,
            versions: list,
          };
        }),
      tasks: all<Task & { archived: number }>(
        "SELECT t.*,EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0 AND c.occurrence=CASE WHEN t.type='daily' THEN COALESCE(t.scheduled_date,?) ELSE 'once' END) completed FROM tasks t WHERE t.user_id=? AND (t.scheduled_date>=? OR t.origin='legacy') ORDER BY t.created_at DESC,t.rowid DESC LIMIT 1000",
        day,
        id,
        shiftDate(day, -7),
      ).map((t) => ({
        ...t,
        growth: readTaskGrowth(db, id, t.id),
        growthFrozen: !!db
          .prepare(
            "SELECT 1 FROM completions WHERE user_id=? AND task_id=? LIMIT 1",
          )
          .get(id, t.id),
      })),
      backfills: all<{
        completion_id: string;
        action_day: string;
        recorded_at: string;
        exp: number;
        coins: number;
        title: string;
        reversed: number;
        revision: number;
      }>(
        "SELECT b.*,t.title,c.reversed,c.revision FROM personal_backfills b JOIN completions c ON c.id=b.completion_id JOIN tasks t ON t.id=c.task_id WHERE b.user_id=? ORDER BY b.recorded_at DESC LIMIT 1000",
        id,
      ),
      events: all<{
        completion_id: string;
        kind: string;
        revision: number;
        action_day: string;
        recorded_at: string;
      }>(
        "SELECT * FROM personal_backfill_events WHERE user_id=? ORDER BY recorded_at DESC,rowid DESC LIMIT 1000",
        id,
      ),
    };
  }
  function write(id: string, raw: unknown) {
    const input = inputSchema.parse(raw);
    requireUser(id);
    return transaction(() => {
      const req = JSON.stringify(input),
        prior = one<{ request_json: string; result_json: string }>(
          "SELECT request_json,result_json FROM personal_operations WHERE user_id=? AND request_key=?",
          id,
          input.requestKey,
        );
      if (prior) {
        if (prior.request_json !== req)
          throw new DomainError("请求编号已用于其他操作", 409);
        return JSON.parse(prior.result_json) as { revision: number };
      }
      const rev = revision(id);
      if (input.revision !== rev)
        throw new DomainError("日程已变化，请刷新后重试；输入草稿保留", 409);
      const day = today(id),
        op = input.operation;
      if (op.kind === "save" || op.kind === "settings") {
        const entity = op.kind === "settings" ? "settings" : op.id;
        const previous = one<Version>(
          "SELECT * FROM personal_schedule_versions WHERE user_id=? AND entity_id=? ORDER BY version DESC LIMIT 1",
          id,
          entity,
        );
        if (op.kind === "save") {
          if (op.config.growth)
            checkedPoints(
              op.config.growth.points,
              REWARDS[op.config.difficulty].exp,
            );
          if (
            !previous &&
            Number(
              one<{ n: number }>(
                "SELECT COUNT(DISTINCT entity_id) n FROM personal_schedule_versions WHERE user_id=? AND entity_id<>'settings'",
                id,
              )!.n,
            ) >= 200
          )
            throw new DomainError("最多200项安排");
          if (
            op.config.goalId &&
            !one(
              "SELECT 1 FROM goals WHERE id=? AND user_id=? AND status='active'",
              op.config.goalId,
              id,
            )
          )
            throw new DomainError("关联主线不存在或已结束", 404);
          if (
            previous &&
            (JSON.parse(previous.config_json) as Config).type !== op.config.type
          )
            throw new DomainError("已有安排不能改变类型，请新建");
          if (
            op.config.dates.some(
              (d) =>
                (d < day &&
                  !(
                    previous &&
                    (JSON.parse(previous.config_json) as Config).dates.includes(
                      d,
                    )
                  )) ||
                d > shiftDate(day, 366),
            )
          )
            throw new DomainError("指定日期须在今天至未来366天");
        } else if (op.config.restDates.some((d) => d > shiftDate(day, 366)))
          throw new DomainError("休息日期超出未来366天");
        const from =
          previous || op.kind === "settings" ? shiftDate(day, 1) : day;
        db.prepare(
          "INSERT INTO personal_schedule_versions VALUES(?,?,?,?,?,?)",
        ).run(
          id,
          entity,
          (previous?.version ?? 0) + 1,
          from,
          JSON.stringify(op.config),
          stamp(),
        );
      } else if (op.kind === "backfill") {
        if (op.day < shiftDate(day, -7) || op.day > day)
          throw new DomainError("仅可补录今天及过去7天");
        const t = one<Task & { archived: number }>(
          "SELECT * FROM tasks WHERE id=? AND user_id=?",
          op.taskId,
          id,
        );
        if (!t) throw new DomainError("任务不存在", 404);
        if (t.archived) throw new DomainError("任务已归档，不能新补录");
        if (
          (t.origin !== "action" &&
            dateInZone(new Date(t.created_at), requireUser(id).timezone) >
              op.day) ||
          (t.scheduled_date && t.scheduled_date !== op.day)
        )
          throw new DomainError("行动日期与原任务不匹配");
        const occurrence = taskOccurrence(t, op.day),
          existing = one<Completion>(
            "SELECT * FROM completions WHERE task_id=? AND user_id=? AND occurrence=?",
            t.id,
            id,
            occurrence,
          );
        if (existing && !existing.reversed)
          throw new DomainError("该次任务已有有效完成记录", 409);
        const mark = existing
          ? one<{ action_day: string }>(
              "SELECT action_day FROM personal_backfills WHERE completion_id=?",
              existing.id,
            )
          : undefined;
        if (mark && mark.action_day !== op.day)
          throw new DomainError("补录的行动日期已冻结", 409);
        const cid = existing?.id ?? randomUUID(),
          r = (existing?.revision ?? 0) + 1;
        if (existing)
          db.prepare(
            "UPDATE completions SET reversed=0,revision=?,local_date=?,completed_at=? WHERE id=?",
          ).run(r, op.day, stamp(), cid);
        else
          db.prepare(
            "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
          ).run(cid, id, t.id, occurrence, op.day, stamp());
        if (!mark)
          db.prepare("INSERT INTO personal_backfills VALUES(?,?,?,?,?,?)").run(
            cid,
            id,
            op.day,
            Math.floor(t.exp / 2),
            Math.floor(t.coins / 2),
            stamp(),
          );
        deps.awardCompletion(id, cid, r);
        db.prepare(
          "INSERT INTO personal_backfill_events VALUES(?,?,?,?,?,?,?)",
        ).run(randomUUID(), id, cid, "complete", r, op.day, stamp());
        deps.refreshAchievements(id);
      } else {
        const c = one<Completion>(
          "SELECT c.* FROM completions c JOIN personal_backfills b ON b.completion_id=c.id WHERE c.id=? AND c.user_id=?",
          op.completionId,
          id,
        );
        if (!c) throw new DomainError("补录不存在", 404);
        if (!c.reversed) {
          deps.reverseCompletion(id, c.id, c.revision);
          db.prepare("UPDATE completions SET reversed=1 WHERE id=?").run(c.id);
          db.prepare(
            "INSERT INTO personal_backfill_events VALUES(?,?,?,?,?,?,?)",
          ).run(
            randomUUID(),
            id,
            c.id,
            "undo",
            c.revision,
            c.local_date,
            stamp(),
          );
        }
      }
      const result = { revision: rev + 1 };
      db.prepare("INSERT INTO personal_operations VALUES(?,?,?,?,?,?)").run(
        id,
        rev + 1,
        input.requestKey,
        req,
        JSON.stringify(result),
        stamp(),
      );
      return result;
    });
  }
  return { read, write, tick, allowed };
}
export type PersonalScheduleState = ReturnType<
  ReturnType<typeof createPersonalSchedules>["read"]
>;
