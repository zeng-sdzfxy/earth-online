import type { DatabaseSync } from "node:sqlite";
import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { dateInZone, shiftDate } from "../domain/rules.ts";
import { createEventBudget } from "../tasks/event-budget.ts";
import type {
  EventOffer,
  RandomEventState,
  RandomEventRecord,
} from "../../src/random-events/contracts.ts";
const catalog: EventOffer[] = [
  {
    key: "observe_v1",
    title: "观察周围一处平时忽略的细节",
    kind: "explore",
    description: "花5分钟观察身边的物品或环境，记下一处新发现。可随时停止。",
    attribute: "learning",
    minutes: 5,
    exp: 15,
    coins: 5,
  },
  {
    key: "question_v1",
    title: "记下一个想进一步了解的问题",
    kind: "challenge",
    description: "花5分钟写下一个问题和一个可尝试的了解途径，不要求当场解决。",
    attribute: "learning",
    minutes: 5,
    exp: 15,
    coins: 5,
  },
  {
    key: "pause_v1",
    title: "放下屏幕，给自己5分钟安静休息",
    kind: "rest",
    description:
      "按自己的舒适方式暂停片刻，无需运动或达到任何健康指标；不适时可跳过。",
    attribute: "emotional",
    minutes: 5,
    exp: 15,
    coins: 5,
  },
];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const inputSchema = z
  .object({
    revision: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER - 1),
    requestKey: z.string().uuid(),
    operation: z.discriminatedUnion("kind", [
      z
        .object({
          kind: z.literal("configure"),
          enabled: z.boolean(),
          intervalDays: z.union([z.literal(1), z.literal(3), z.literal(7)]),
          consent: z.boolean(),
        })
        .strict(),
      z.object({ kind: z.literal("draw"), day }).strict(),
      z
        .object({ kind: z.literal("accept"), id: z.string().uuid(), day })
        .strict(),
      z
        .object({ kind: z.literal("reschedule"), id: z.string().uuid(), day })
        .strict(),
      z
        .object({
          kind: z.literal("reject"),
          id: z.string().uuid(),
          reason: z.string().trim().max(500),
        })
        .strict(),
    ]),
  })
  .strict();
type Row = {
  id: string;
  local_date: string;
  next_eligible_day: string;
  snapshot_json: string;
  status: RandomEventRecord["status"];
  task_id: string | null;
  created_at: string;
  expires_at: string;
  decided_at: string | null;
  reason: string;
};
export function createRandomEvents(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => { timezone: string };
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
    availableMinutes: (id: string) => number | null;
    publish: (
      id: string,
      input: {
        id: string;
        title: string;
        attribute: string;
        day: string;
        rationale: string;
        reschedule: boolean;
      },
    ) => void;
  },
) {
  const budget = createEventBudget(db, deps.availableMinutes);
  const revision = (id: string) =>
    Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(revision),0) n FROM random_event_operations WHERE user_id=?",
        )
        .get(id)!.n,
    );
  const settings = (id: string): RandomEventState["settings"] => {
    const row = db
      .prepare("SELECT config_json FROM random_event_settings WHERE user_id=?")
      .get(id);
    return row
      ? JSON.parse(String(row.config_json))
      : { enabled: false, intervalDays: 1 };
  };
  const rows = (id: string) =>
    db
      .prepare(
        "SELECT * FROM random_event_records WHERE user_id=? ORDER BY local_date DESC,rowid DESC",
      )
      .all(id) as Row[];
  const nextDay = (last: Row | undefined, s: RandomEventState["settings"]) =>
    last
      ? [last.next_eligible_day, shiftDate(last.local_date, s.intervalDays)]
          .sort()
          .at(-1)!
      : null;
  function read(id: string): RandomEventState {
    const user = deps.requireUser(id);
    db.exec("SAVEPOINT random_event_read");
    try {
      const s = settings(id),
        now = deps.clock().toISOString(),
        today = dateInZone(new Date(now), user.timezone),
        all = rows(id);
      const records = all.map((r) => {
        const t = r.task_id
          ? db
              .prepare(
                "SELECT scheduled_date,archived,EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0) completed FROM tasks t WHERE t.id=? AND t.user_id=?",
              )
              .get(r.task_id, id)
          : undefined;
        const snapshot = JSON.parse(r.snapshot_json) as Pick<
          RandomEventRecord,
          "offer" | "source"
        >;
        return {
          id: r.id,
          status: r.status,
          localDate: r.local_date,
          nextEligibleDay: r.next_eligible_day,
          ...snapshot,
          createdAt: r.created_at,
          expiresAt: r.expires_at,
          expired: now >= r.expires_at,
          taskId: r.task_id,
          decidedAt: r.decided_at,
          reason: r.reason,
          task: t
            ? {
                scheduledDate: t.scheduled_date as string | null,
                archived: !!t.archived,
                completed: !!t.completed,
              }
            : null,
        };
      });
      const history = db
        .prepare(
          "SELECT revision,request_json,result_json,created_at FROM random_event_operations WHERE user_id=? ORDER BY revision DESC LIMIT 100",
        )
        .all(id)
        .map((r) => ({
          revision: Number(r.revision),
          operation: JSON.parse(String(r.request_json)).operation,
          result: JSON.parse(String(r.result_json)),
          createdAt: String(r.created_at),
        }));
      const result = {
        revision: revision(id),
        today,
        now,
        settings: s,
        nextEligibleDay: nextDay(all[0], s),
        budget: budget(id, today),
        records,
        history,
      };
      db.exec("RELEASE random_event_read");
      return result;
    } catch (e) {
      db.exec("ROLLBACK TO random_event_read; RELEASE random_event_read");
      throw e;
    }
  }
  function write(id: string, raw: unknown) {
    const user = deps.requireUser(id),
      input = inputSchema.parse(raw),
      json = JSON.stringify(input);
    return deps.transaction(() => {
      const replay = db
        .prepare(
          "SELECT request_json,result_json FROM random_event_operations WHERE user_id=? AND request_key=?",
        )
        .get(id, input.requestKey);
      if (replay) {
        if (replay.request_json !== json)
          throw new DomainError("请求标识已用于不同随机事件操作", 409);
        return JSON.parse(String(replay.result_json));
      }
      if (input.revision !== revision(id))
        throw new DomainError("随机事件已被其他页面更新，请重新加载核对", 409);
      const op = input.operation,
        s = settings(id),
        now = deps.clock(),
        at = now.toISOString(),
        today = dateInZone(now, user.timezone),
        all = rows(id);
      if (
        op.kind === "configure" &&
        !op.enabled &&
        !s.enabled &&
        op.intervalDays === s.intervalDays
      )
        return { revision: input.revision, noChange: true };
      if (
        input.revision >= 1000 &&
        !(
          op.kind === "reject" ||
          op.kind === "reschedule" ||
          (op.kind === "configure" && !op.enabled)
        )
      )
        throw new DomainError(
          "随机事件新操作已达1000条，仍可关闭、拒绝和处理已接受行动",
          413,
        );
      const result: { revision: number; id?: string; taskId?: string } = {
        revision: input.revision + 1,
      };
      if (op.kind === "configure") {
        if (op.enabled && !op.consent)
          throw new DomainError("启用前请明确同意保存随机结果");
        db.prepare(
          "INSERT INTO random_event_settings VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET config_json=excluded.config_json,updated_at=excluded.updated_at",
        ).run(
          id,
          JSON.stringify({
            enabled: op.enabled,
            intervalDays: op.intervalDays,
          }),
          at,
        );
      } else if (op.kind === "draw") {
        if (!s.enabled) throw new DomainError("随机事件已关闭，请先启用");
        if (op.day !== today)
          throw new DomainError("当地日期已变化，请重新加载核对", 409);
        if (all.length >= 365)
          throw new DomainError(
            "已保存365次随机结果，停止新抽取；已有行动仍可处理",
            413,
          );
        const eligible = nextDay(all[0], s);
        if (
          (eligible && today < eligible) ||
          (all[0] && at < all[0].created_at)
        )
          throw new DomainError(`尚未到下一次抽取日期：${eligible}`, 409);
        const index = randomInt(catalog.length),
          recordId = randomUUID();
        const snapshot = {
          offer: structuredClone(catalog[index]),
          source: {
            algorithm: "node:crypto.randomInt",
            version: 1,
            index,
            catalog: structuredClone(catalog),
            timezone: user.timezone,
            intervalDays: s.intervalDays,
          },
        };
        db.prepare(
          "INSERT INTO random_event_records(id,user_id,local_date,next_eligible_day,snapshot_json,status,created_at,expires_at) VALUES(?,?,?,?,?,'pending',?,?)",
        ).run(
          recordId,
          id,
          today,
          shiftDate(today, s.intervalDays),
          JSON.stringify(snapshot),
          at,
          new Date(now.getTime() + 86400000).toISOString(),
        );
        result.id = recordId;
      } else {
        const r = all.find((v) => v.id === op.id);
        if (!r) throw new DomainError("随机事件不存在", 404);
        if (op.kind === "reject") {
          if (r.status !== "pending")
            throw new DomainError("只能拒绝尚未接受的事件", 409);
          db.prepare(
            "UPDATE random_event_records SET status='rejected',reason=?,decided_at=? WHERE id=? AND user_id=?",
          ).run(op.reason, at, r.id, id);
        } else {
          if (op.day !== today)
            throw new DomainError("当地日期已变化，请重新加载核对", 409);
          if (op.kind === "accept") {
            if (r.status !== "pending")
              throw new DomainError("事件已有决定，不能重复接受", 409);
            if (!s.enabled)
              throw new DomainError("随机事件已关闭，不能接受", 409);
            if (at < r.created_at || at >= r.expires_at)
              throw new DomainError("事件已过期或时间回退，不能接受", 409);
          } else {
            if (r.status !== "accepted" || !r.task_id)
              throw new DomainError("只能重排已接受的行动", 409);
            const task = db
              .prepare(
                "SELECT scheduled_date,archived,EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0) completed FROM tasks t WHERE t.id=? AND t.user_id=?",
              )
              .get(r.task_id, id);
            if (
              !task ||
              task.archived ||
              task.completed ||
              task.scheduled_date === today
            )
              throw new DomainError("行动已完成、归档或已安排在今天", 409);
          }
          const b = budget(id, today);
          if (b.remaining === null)
            throw new DomainError("初始可用时间未知，请先补全初始化时间安排");
          if (b.remaining < 5)
            throw new DomainError(
              "今天剩余计划时间不足5分钟，请核对现有安排",
              409,
            );
          const { offer } = JSON.parse(r.snapshot_json) as {
            offer: EventOffer;
          };
          const taskId = r.task_id ?? r.id;
          deps.publish(id, {
            id: taskId,
            title: offer.title,
            attribute: offer.attribute,
            day: today,
            rationale: `随机事件 ${offer.key}；记录 ${r.id}；生成 ${r.created_at}`,
            reschedule: op.kind === "reschedule",
          });
          if (op.kind === "accept")
            db.prepare(
              "UPDATE random_event_records SET status='accepted',task_id=?,decided_at=? WHERE id=? AND user_id=?",
            ).run(taskId, at, r.id, id);
          result.taskId = taskId;
        }
        result.id = r.id;
      }
      db.prepare("INSERT INTO random_event_operations VALUES(?,?,?,?,?,?)").run(
        id,
        result.revision,
        input.requestKey,
        json,
        JSON.stringify(result),
        at,
      );
      return result;
    });
  }
  return { read, write };
}
