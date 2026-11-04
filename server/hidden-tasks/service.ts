import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { dateInZone, shiftDate } from "../domain/rules.ts";
import type {
  HiddenTaskState,
  HiddenTaskRule,
  HiddenRecord,
  HiddenSettings,
  HiddenEvidence,
} from "../../src/hidden-tasks/contracts.ts";
export const hiddenTaskRules: HiddenTaskRule[] = [
  {
    key: "learning_reflection",
    version: 1,
    name: "学习之后，留下一点复盘",
    attribute: "learning",
    condition: "授权窗口内有一项未撤销的学习属性任务完成记录。",
    title: "复盘一次学习行动，记下一个可改进点",
    minutes: 5,
    exp: 15,
    coins: 5,
  },
  {
    key: "professional_notes",
    version: 1,
    name: "专业行动，整理步骤",
    attribute: "professional",
    condition: "授权窗口内有一项未撤销的专业属性任务完成记录。",
    title: "整理一次专业行动的步骤与卡点",
    minutes: 5,
    exp: 15,
    coins: 5,
  },
  {
    key: "fitness_reflection",
    version: 1,
    name: "运动之后，记录感受",
    attribute: "fitness",
    condition: "授权窗口内有一项未撤销的体能属性任务完成记录。",
    title: "回顾一次运动感受并记录下次安排",
    minutes: 5,
    exp: 15,
    coins: 5,
  },
];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const hiddenTaskInput = z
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
          ruleKeys: z
            .array(z.string())
            .max(3)
            .refine(
              (v) =>
                new Set(v).size === v.length &&
                v.every((k) => hiddenTaskRules.some((r) => r.key === k)),
              "未知或重复规则",
            ),
          days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
          consent: z.boolean(),
        })
        .strict(),
      z.object({ kind: z.literal("check") }).strict(),
      z
        .object({
          kind: z.literal("reject"),
          id: z.string().uuid(),
          reason: z.string().trim().max(500),
        })
        .strict(),
      z
        .object({ kind: z.literal("accept"), id: z.string().uuid(), day })
        .strict(),
      z
        .object({ kind: z.literal("reschedule"), id: z.string().uuid(), day })
        .strict(),
    ]),
  })
  .strict();
type Row = {
  id: string;
  rule_key: string;
  rule_version: number;
  authorization_revision: number;
  status: HiddenRecord["status"];
  rule_json: string;
  evidence_json: string;
  task_id: string | null;
  created_at: string;
  decided_at: string | null;
  reason: string;
};
export function createHiddenTasks(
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
  const revision = (id: string) =>
    Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(revision),0) n FROM hidden_task_operations WHERE user_id=?",
        )
        .get(id)!.n,
    );
  const settings = (id: string): HiddenSettings => {
    const r = db
      .prepare(
        "SELECT config_json,authorization_revision FROM hidden_task_settings WHERE user_id=?",
      )
      .get(id) as
      { config_json: string; authorization_revision: number } | undefined;
    return r
      ? {
          ...JSON.parse(r.config_json),
          authorizationRevision: r.authorization_revision,
        }
      : { enabled: false, ruleKeys: [], days: 30, authorizationRevision: 0 };
  };
  const rows = (id: string) =>
    db
      .prepare(
        "SELECT * FROM hidden_task_records WHERE user_id=? ORDER BY created_at DESC,rowid DESC",
      )
      .all(id) as Row[];
  const sourceCurrent = (id: string, e: HiddenEvidence) =>
    !!db
      .prepare(
        "SELECT 1 FROM completions WHERE user_id=? AND id=? AND task_id=? AND revision=? AND reversed=0",
      )
      .get(id, e.completionId, e.taskId, e.completionRevision);
  function budget(id: string, today: string) {
    const raw = deps.availableMinutes(id),
      available =
        typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0
          ? raw
          : null;
    const used = Number(
      db
        .prepare(
          `SELECT COALESCE(SUM(t.minutes),0) n FROM tasks t WHERE t.user_id=? AND (
 (t.scheduled_date=? AND (t.archived=0 OR EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0 AND c.local_date=?))) OR
 (t.origin='legacy' AND (EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0 AND c.local_date=?) OR (t.archived=0 AND NOT EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0 AND c.occurrence=CASE WHEN t.type='daily' THEN ? ELSE 'once' END)))))`,
        )
        .get(id, today, today, today, today)!.n,
    );
    if (!Number.isSafeInteger(used) || used < 0)
      throw new DomainError("原任务分钟数据异常，请保留资料后核对", 500);
    return {
      available,
      used,
      remaining: available === null ? null : Math.max(0, available - used),
    };
  }
  function read(id: string): HiddenTaskState {
    const user = deps.requireUser(id);
    db.exec("SAVEPOINT hidden_task_read");
    try {
      const s = settings(id),
        today = dateInZone(deps.clock(), user.timezone),
        records = rows(id).map((r) => {
          const rule = JSON.parse(r.rule_json) as HiddenTaskRule,
            evidence = JSON.parse(r.evidence_json) as HiddenEvidence;
          const t = r.task_id
            ? (db
                .prepare(
                  "SELECT scheduled_date,archived,EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0) completed FROM tasks t WHERE id=? AND user_id=?",
                )
                .get(r.task_id, id) as
                | {
                    scheduled_date: string | null;
                    archived: number;
                    completed: number;
                  }
                | undefined)
            : undefined;
          return {
            id: r.id,
            status: r.status,
            rule,
            evidence,
            authorizationRevision: r.authorization_revision,
            sourceCurrent: sourceCurrent(id, evidence),
            authorized:
              s.enabled &&
              s.ruleKeys.includes(r.rule_key) &&
              s.authorizationRevision === r.authorization_revision,
            taskId: r.task_id,
            createdAt: r.created_at,
            decidedAt: r.decided_at,
            reason: r.reason,
            task: t
              ? {
                  scheduledDate: t.scheduled_date,
                  archived: !!t.archived,
                  completed: !!t.completed,
                }
              : null,
          };
        });
      const history = (
        db
          .prepare(
            "SELECT revision,request_json,result_json,created_at FROM hidden_task_operations WHERE user_id=? ORDER BY revision DESC",
          )
          .all(id) as {
          revision: number;
          request_json: string;
          result_json: string;
          created_at: string;
        }[]
      ).map((r) => ({
        revision: r.revision,
        operation: JSON.parse(r.request_json).operation,
        result: JSON.parse(r.result_json),
        createdAt: r.created_at,
      }));
      const result = {
        revision: revision(id),
        today,
        settings: s,
        rules: structuredClone(hiddenTaskRules),
        budget: budget(id, today),
        records,
        history,
      };
      db.exec("RELEASE hidden_task_read");
      return result;
    } catch (e) {
      db.exec("ROLLBACK TO hidden_task_read; RELEASE hidden_task_read");
      throw e;
    }
  }
  function write(id: string, raw: unknown) {
    const user = deps.requireUser(id),
      input = hiddenTaskInput.parse(raw),
      json = JSON.stringify(input);
    return deps.transaction(() => {
      const replay = db
        .prepare(
          "SELECT request_json,result_json FROM hidden_task_operations WHERE user_id=? AND request_key=?",
        )
        .get(id, input.requestKey) as
        { request_json: string; result_json: string } | undefined;
      if (replay) {
        if (replay.request_json !== json)
          throw new DomainError("请求标识用于不同隐藏任务操作", 409);
        return JSON.parse(replay.result_json);
      }
      if (revision(id) !== input.revision)
        throw new DomainError(
          "隐藏任务资料已被其他页面更新，请重新加载并核对",
          409,
        );
      const op = input.operation,
        at = deps.clock().toISOString(),
        today = dateInZone(deps.clock(), user.timezone),
        next = input.revision + 1,
        s = settings(id);
      let result: Record<string, unknown> = { revision: next };
      if (input.revision >= 1000) {
        const managing =
          op.kind === "reject" ||
          op.kind === "reschedule" ||
          (op.kind === "configure" && !op.enabled);
        if (!managing)
          throw new DomainError(
            "隐藏任务操作已达1000条，新发现与接受暂停；仍可关闭、拒绝或处理已有任务",
            413,
          );
        if (op.kind === "configure" && !op.enabled && !s.enabled)
          return { revision: input.revision, noChange: true };
      }
      if (op.kind === "configure") {
        if (op.enabled && (!op.consent || !op.ruleKeys.length))
          throw new DomainError("启用前须选择规则并明确同意读取窗口内完成记录");
        const config = {
            enabled: op.enabled,
            ruleKeys: [...op.ruleKeys].sort(),
            days: op.days,
          },
          previous = {
            enabled: s.enabled,
            ruleKeys: [...s.ruleKeys].sort(),
            days: s.days,
          },
          authRevision =
            JSON.stringify(config) === JSON.stringify(previous)
              ? s.authorizationRevision
              : next;
        db.prepare(
          "INSERT INTO hidden_task_settings VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET config_json=excluded.config_json,authorization_revision=excluded.authorization_revision,updated_at=excluded.updated_at",
        ).run(id, JSON.stringify(config), authRevision, at);
        result.authorizationRevision = authRevision;
      } else if (op.kind === "check") {
        if (!s.enabled || !s.ruleKeys.length)
          throw new DomainError("隐藏任务发现已关闭，请先明确授权");
        const start = shiftDate(today, 1 - s.days),
          events = db
            .prepare(
              `SELECT c.id completionId,c.revision completionRevision,t.id taskId,t.title,t.attribute,t.type,t.origin,c.local_date localDate,c.completed_at completedAt FROM completions c JOIN tasks t ON t.id=c.task_id AND t.user_id=c.user_id WHERE c.user_id=? AND c.reversed=0 AND c.local_date BETWEEN ? AND ? AND c.completed_at<=? AND t.attribute IN (${s.ruleKeys.map(() => "?").join(",")}) AND NOT EXISTS(SELECT 1 FROM hidden_task_records h WHERE h.user_id=c.user_id AND h.task_id=t.id) ORDER BY c.completed_at,c.id LIMIT 501`,
            )
            .all(
              id,
              start,
              today,
              at,
              ...s.ruleKeys.map(
                (k) => hiddenTaskRules.find((r) => r.key === k)!.attribute,
              ),
            ) as unknown as HiddenEvidence[];
        if (events.length > 500)
          throw new DomainError(
            "授权窗口超过500条完成记录，请缩短窗口后重试",
            413,
          );
        const created: string[] = [],
          renewed: string[] = [];
        for (const rule of hiddenTaskRules.filter((r) =>
          s.ruleKeys.includes(r.key),
        )) {
          const old = rows(id).find(
            (r) => r.rule_key === rule.key && r.rule_version === rule.version,
          );
          if (old) {
            if (
              old.status === "pending" &&
              old.authorization_revision !== s.authorizationRevision
            ) {
              const e = JSON.parse(old.evidence_json) as HiddenEvidence;
              if (
                events.some(
                  (v) =>
                    v.completionId === e.completionId &&
                    v.completionRevision === e.completionRevision,
                )
              ) {
                db.prepare(
                  "UPDATE hidden_task_records SET authorization_revision=? WHERE id=? AND user_id=?",
                ).run(s.authorizationRevision, old.id, id);
                renewed.push(old.id);
              }
            }
            continue;
          }
          const evidence = events.find((e) => e.attribute === rule.attribute);
          if (!evidence) continue;
          const recordId = randomUUID();
          db.prepare(
            "INSERT INTO hidden_task_records(id,user_id,rule_key,rule_version,authorization_revision,status,rule_json,evidence_json,created_at) VALUES(?,?,?,?,?,'pending',?,?,?)",
          ).run(
            recordId,
            id,
            rule.key,
            rule.version,
            s.authorizationRevision,
            JSON.stringify(rule),
            JSON.stringify({
              ...evidence,
              window: { start, end: today, days: s.days },
            }),
            at,
          );
          created.push(recordId);
        }
        result = {
          ...result,
          created,
          renewed,
          checkedWindow: { start, end: today, days: s.days },
          examined: events.length,
        };
      } else {
        const row = rows(id).find((r) => r.id === op.id);
        if (!row) throw new DomainError("隐藏任务候选不存在", 404);
        const rule = JSON.parse(row.rule_json) as HiddenTaskRule,
          e = JSON.parse(row.evidence_json) as HiddenEvidence;
        if (op.kind === "reject") {
          if (row.status !== "pending")
            throw new DomainError("只能拒绝尚未接受的候选", 409);
          db.prepare(
            "UPDATE hidden_task_records SET status='rejected',reason=?,decided_at=? WHERE id=? AND user_id=?",
          ).run(op.reason, at, row.id, id);
        } else {
          if (op.day !== today)
            throw new DomainError("已进入新的当地日期，请重新加载再安排", 409);
          if (op.kind === "accept") {
            if (row.status !== "pending")
              throw new DomainError("该候选已有决定，不能重复接受", 409);
            if (
              !s.enabled ||
              !s.ruleKeys.includes(row.rule_key) ||
              row.authorization_revision !== s.authorizationRevision
            )
              throw new DomainError("原授权已变化或关闭，请主动重新检查", 409);
            if (!sourceCurrent(id, e))
              throw new DomainError(
                "来源完成记录已撤销或修订，原证据不能接受",
                409,
              );
          } else if (row.status !== "accepted" || !row.task_id)
            throw new DomainError("只能重排已接受的任务", 409);
          const t = row.task_id
            ? (db
                .prepare(
                  "SELECT scheduled_date,archived,EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.user_id=t.user_id AND c.reversed=0) completed FROM tasks t WHERE id=? AND user_id=?",
                )
                .get(row.task_id, id) as
                | {
                    scheduled_date: string;
                    archived: number;
                    completed: number;
                  }
                | undefined)
            : undefined;
          if (t && (t.archived || t.completed))
            throw new DomainError("已完成或已归档任务不能重排", 409);
          if (t?.scheduled_date === today)
            throw new DomainError("任务已经安排在今天，不重复安排", 409);
          const b = budget(id, today);
          if (b.remaining === null)
            throw new DomainError("初始可用时间未知，请先补全初始化时间安排");
          if (b.remaining < rule.minutes)
            throw new DomainError(
              "今天剩余计划时间不足5分钟，请核对现有安排",
              409,
            );
          const taskId = row.task_id ?? row.id;
          deps.publish(id, {
            id: taskId,
            title: rule.title,
            attribute: rule.attribute,
            day: today,
            rationale: `隐藏任务 ${rule.key}@v${rule.version}；来源完成记录 ${e.completionId} 修订${e.completionRevision}`,
            reschedule: op.kind === "reschedule",
          });
          if (op.kind === "accept")
            db.prepare(
              "UPDATE hidden_task_records SET status='accepted',task_id=?,decided_at=? WHERE id=? AND user_id=?",
            ).run(taskId, at, row.id, id);
          result.taskId = taskId;
        }
        result.id = row.id;
      }
      db.prepare("INSERT INTO hidden_task_operations VALUES(?,?,?,?,?,?)").run(
        id,
        next,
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
