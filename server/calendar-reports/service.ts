import type { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { dateInZone, levelFor, shiftDate } from "../domain/rules.ts";
import { calendarSelection, resolveCalendarWindow } from "./window.ts";
import type {
  CalendarSnapshot,
  CalendarTask,
  CalendarCompletion,
  CalendarLedger,
  CalendarObservation,
  CalendarDocument,
  CalendarHistory,
} from "../../src/calendar-reports/contracts.ts";
const saveInput = z
  .object({
    window: calendarSelection,
    requestKey: z.string().uuid(),
    expectedFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    consent: z.literal(true),
  })
  .strict();
const validInstant = (s: string) =>
  /T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(s) &&
  Number.isFinite(Date.parse(s));
const safeSum = (values: number[]) => {
  const n = values.reduce((s, v) => s + v, 0);
  if (!Number.isSafeInteger(n))
    throw new DomainError("原记录数值异常，请保留资料后核对", 500);
  return n;
};
const limitations = [
  "完成按当前有效修订和保存的当地日期计数；账本按原流水当地日计算净值，负净值不等于能力下降。",
  "已有明确当地日而精确保存时刻未知的旧完成、排期与账本仍按原日期计入；原时刻保持未知，不编造具体时间。",
  "任务标题、属性和计划分钟取生成时当前任务定义，旧完成未保存当时任务字段快照；计划分钟不是实际耗时。",
  "观察按有效保存时间归窗，非实际观察时间；AI、手动和其他来源逐条分开，不计算混合能力分或跨方法变化。",
  "没有记录不能证明没有行动；未知时间不编造日期，自评缺失不填零；报告不推断突破、失败原因或健康效果。",
  "本报告不读取聊天、记忆、性格、兴趣、问卷或AI评估正文，不调用模型，不改变主线、任务、评分或奖励。",
];
export function createCalendarReports(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => { timezone: string };
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  function access(id: string) {
    const user = deps.requireUser(id);
    const exp = Number(
      db
        .prepare("SELECT COALESCE(SUM(exp),0) n FROM ledger WHERE user_id=?")
        .get(id)!.n,
    );
    if (levelFor(exp).level < 3)
      throw new DomainError("功能封印中，需要 LV.3", 403);
    return user;
  }
  function consistent<T>(fn: () => T): T {
    db.exec("SAVEPOINT calendar_report_read");
    try {
      const result = fn();
      db.exec("RELEASE calendar_report_read");
      return result;
    } catch (e) {
      db.exec("ROLLBACK TO calendar_report_read; RELEASE calendar_report_read");
      throw e;
    }
  }
  function capture(
    id: string,
    raw: unknown,
    user: { timezone: string },
  ): CalendarSnapshot {
    const now = deps.clock(),
      cutoff = now.toISOString(),
      window = resolveCalendarWindow(raw, user.timezone, now),
      { start, end } = window;
    const tasks = db
      .prepare(
        "SELECT id,title,attribute,scheduled_date scheduledDate,minutes,origin,archived,created_at createdAt FROM tasks WHERE user_id=? AND scheduled_date BETWEEN ? AND ? ORDER BY scheduled_date,rowid LIMIT 2001",
      )
      .all(id, start, end) as unknown as CalendarTask[];
    const completions = db
      .prepare(
        "SELECT c.id,c.task_id taskId,t.title,t.attribute,c.local_date localDate,c.completed_at completedAt,c.revision,t.minutes FROM completions c JOIN tasks t ON t.id=c.task_id AND t.user_id=c.user_id WHERE c.user_id=? AND c.reversed=0 AND c.local_date BETWEEN ? AND ? ORDER BY c.local_date,c.rowid LIMIT 2001",
      )
      .all(id, start, end) as unknown as CalendarCompletion[];
    const ledger = db
      .prepare(
        "SELECT id,source,exp,coins,practice,attribute,local_date localDate,created_at createdAt,rule_version ruleVersion FROM ledger WHERE user_id=? AND local_date BETWEEN ? AND ? ORDER BY local_date,rowid LIMIT 2001",
      )
      .all(id, start, end) as unknown as CalendarLedger[];
    const rawObservations = db
      .prepare(
        "SELECT o.id,o.attribute,o.score,o.source,o.created_at savedAt,l.definition_version definitionVersion,d.definition_json definitionJson FROM observations o LEFT JOIN observation_definition_links l ON l.observation_id=o.id AND l.user_id=o.user_id LEFT JOIN attribute_definition_versions d ON d.user_id=l.user_id AND d.attribute_key=l.attribute_key AND d.version=l.definition_version WHERE o.user_id=? AND julianday(o.created_at)>=julianday(?) AND julianday(o.created_at)<=julianday(?) AND julianday(o.created_at)<julianday(?) ORDER BY julianday(o.created_at),o.rowid LIMIT 2001",
      )
      .all(
        id,
        shiftDate(start, -1) + "T00:00:00Z",
        cutoff,
        shiftDate(end, 2) + "T00:00:00Z",
      ) as unknown as Omit<CalendarObservation, "localDate">[];
    if (
      tasks.length +
        completions.length +
        ledger.length +
        rawObservations.length >
      2000
    )
      throw new DomainError(
        "窗口原始记录过多（最多2000条），请缩短范围后重试；未截断生成",
        413,
      );
    const evidence = {
      tasks: tasks.filter(
        (t) =>
          !validInstant(t.createdAt) ||
          Date.parse(t.createdAt) <= now.getTime(),
      ),
      completions: completions.filter(
        (c) =>
          !validInstant(c.completedAt) ||
          Date.parse(c.completedAt) <= now.getTime(),
      ),
      ledger: ledger.filter(
        (l) =>
          !validInstant(l.createdAt) ||
          Date.parse(l.createdAt) <= now.getTime(),
      ),
      observations: rawObservations
        .filter((o) => validInstant(o.savedAt))
        .map((o) => ({
          ...o,
          localDate: dateInZone(new Date(o.savedAt), user.timezone),
        }))
        .filter((o) => o.localDate >= start && o.localDate <= end),
    };
    const unknown = Number(
      db
        .prepare(
          "SELECT COUNT(*) n FROM observations WHERE user_id=? AND (julianday(created_at) IS NULL OR instr(created_at,'T')=0 OR (upper(substr(created_at,-1))<>'Z' AND substr(created_at,-6,1) NOT IN ('+','-')))",
        )
        .get(id)!.n,
    );
    const practiceByAttribute: Record<string, number> = Object.fromEntries(
      [
        ...new Set(
          evidence.ledger
            .map((l) => l.attribute)
            .filter((a): a is string => a !== null),
        ),
      ].map((a) => [
        a,
        safeSum(
          evidence.ledger
            .filter((l) => l.attribute === a)
            .map((l) => l.practice),
        ),
      ]),
    );
    const facts = {
      validCompletions: evidence.completions.length,
      activeDays: new Set(evidence.completions.map((c) => c.localDate)).size,
      scheduledTasks: evidence.tasks.length,
      plannedMinutes: safeSum(evidence.tasks.map((t) => t.minutes)),
      netExp: safeSum(evidence.ledger.map((l) => l.exp)),
      netCoins: safeSum(evidence.ledger.map((l) => l.coins)),
      practiceByAttribute,
      observations: evidence.observations.length,
    };
    const activity = Array.from({ length: window.days }, (_, i) => {
      const date = shiftDate(start, i),
        dayLedger = evidence.ledger.filter((l) => l.localDate === date);
      return {
        date,
        completions: evidence.completions.filter((c) => c.localDate === date)
          .length,
        netExp: safeSum(dayLedger.map((l) => l.exp)),
        netCoins: safeSum(dayLedger.map((l) => l.coins)),
      };
    });
    const content = {
      ruleVersion: "calendar_facts_v1" as const,
      window,
      facts,
      activity,
      evidence,
      omittedUnknownTimes: { observations: unknown },
      limitations: [...limitations],
    };
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(content))
      .digest("hex");
    return { ...content, cutoff, fingerprint };
  }
  function detailUnchecked(id: string, reportId: string): CalendarDocument {
    const r = db
      .prepare(
        "SELECT id,snapshot_json,created_at FROM calendar_reports WHERE user_id=? AND id=?",
      )
      .get(id, reportId);
    if (!r) throw new DomainError("报告不存在", 404);
    return {
      id: String(r.id),
      createdAt: String(r.created_at),
      snapshot: JSON.parse(String(r.snapshot_json)),
    };
  }
  return {
    preview(id: string, raw: unknown) {
      return consistent(() => capture(id, raw, access(id)));
    },
    list(id: string): CalendarHistory {
      return consistent(() => {
        const user = access(id);
        return {
          today: dateInZone(deps.clock(), user.timezone),
          timezone: user.timezone,
          limit: 100,
          reports: db
            .prepare(
              "SELECT id,created_at,json_extract(snapshot_json,'$.window') window_json FROM calendar_reports WHERE user_id=? ORDER BY rowid DESC LIMIT 100",
            )
            .all(id)
            .map((r) => ({
              id: String(r.id),
              createdAt: String(r.created_at),
              window: JSON.parse(String(r.window_json)),
            })),
        };
      });
    },
    detail(id: string, reportId: string) {
      return consistent(() => {
        access(id);
        return detailUnchecked(id, reportId);
      });
    },
    save(id: string, raw: unknown): CalendarDocument {
      const input = saveInput.parse(raw),
        json = JSON.stringify(input);
      return deps.transaction(() => {
        const user = access(id),
          cached = db
            .prepare(
              "SELECT id,request_json FROM calendar_reports WHERE user_id=? AND request_key=?",
            )
            .get(id, input.requestKey);
        if (cached) {
          if (cached.request_json !== json)
            throw new DomainError("请求标识已用于其他报告或预览", 409);
          return detailUnchecked(id, String(cached.id));
        }
        if (
          Number(
            db
              .prepare(
                "SELECT COUNT(*) n FROM calendar_reports WHERE user_id=?",
              )
              .get(id)!.n,
          ) >= 100
        )
          throw new DomainError(
            "已保存100份报告，仍可预览、查看和下载已有报告",
            413,
          );
        const snapshot = capture(id, input.window, user);
        if (snapshot.fingerprint !== input.expectedFingerprint)
          throw new DomainError(
            "记录、日期或时区已变化，请重新预览并核对后保存",
            409,
          );
        const reportId = randomUUID();
        db.prepare("INSERT INTO calendar_reports VALUES(?,?,?,?,?,?)").run(
          reportId,
          id,
          input.requestKey,
          json,
          JSON.stringify(snapshot),
          snapshot.cutoff,
        );
        return detailUnchecked(id, reportId);
      });
    },
  };
}
