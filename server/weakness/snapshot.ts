import { ATTRIBUTES } from "../../src/shared.ts";
import type { DatabaseSync } from "node:sqlite";
import { dateInZone, shiftDate } from "../domain/rules.ts";
import { DomainError } from "../domain/error.ts";
import type {
  ScanEvidence,
  ScanSnapshot,
} from "../../src/weakness/contracts.ts";
export function captureSnapshot(
  db: DatabaseSync,
  user: { id: string; timezone: string },
  now: Date,
  days: number,
  useMemory: boolean,
  memory: ScanEvidence[],
): ScanSnapshot {
  const end = dateInZone(now, user.timezone),
    start = shiftDate(end, 1 - days),
    cutoff = now.toISOString();
  db.exec("SAVEPOINT weakness_snapshot");
  try {
    const rawTasks = db
      .prepare(
        "SELECT id,title,origin,scheduled_date,archived,minutes,attribute,created_at FROM tasks WHERE user_id=? AND created_at<=? AND ((scheduled_date BETWEEN ? AND ?) OR (origin='legacy' AND substr(created_at,1,10)>=?)) ORDER BY rowid LIMIT 501",
      )
      .all(user.id, cutoff, start, end, shiftDate(start, -2)) as any[];
    const completions = db
      .prepare(
        "SELECT c.id,c.task_id,c.local_date,c.completed_at,c.revision,t.title,t.attribute,t.scheduled_date FROM completions c JOIN tasks t ON t.id=c.task_id AND t.user_id=c.user_id WHERE c.user_id=? AND c.reversed=0 AND c.local_date BETWEEN ? AND ? AND c.completed_at<=? ORDER BY c.local_date,c.rowid LIMIT 1001",
      )
      .all(user.id, start, end, cutoff) as any[];
    const rawObservations = db
      .prepare(
        `SELECT id,attribute,score,source,created_at FROM observations WHERE user_id=? AND source='self_report' AND attribute IN (${ATTRIBUTES.map(() => "?").join(",")}) AND created_at>=? AND created_at<=? ORDER BY rowid LIMIT 501`,
      )
      .all(
        user.id,
        ...ATTRIBUTES.map((a) => a.key),
        `${shiftDate(start, -2)}T00:00:00.000Z`,
        cutoff,
      ) as any[];
    if (
      rawTasks.length > 500 ||
      completions.length > 1000 ||
      rawObservations.length > 500
    )
      throw new DomainError("窗口记录过多，请缩短扫描时间范围", 413);
    const tasks = rawTasks.filter(
      (t) =>
        t.origin !== "legacy" ||
        dateInZone(new Date(t.created_at), user.timezone) >= start,
    );
    const observations = rawObservations.filter(
      (o) => dateInZone(new Date(o.created_at), user.timezone) >= start,
    );
    const done = new Set(completions.map((c) => c.task_id));
    const eligible = tasks.filter(
      (t) =>
        t.origin === "system" &&
        t.scheduled_date < end &&
        (!t.archived || done.has(t.id)),
    );
    const evidence: ScanEvidence[] = [
      ...tasks.map((t) => ({
        id: `task:${t.id}`,
        kind: "task",
        date:
          t.scheduled_date ?? dateInZone(new Date(t.created_at), user.timezone),
        description: t.title,
        data: {
          plannedMinutes: t.minutes,
          archived: !!t.archived,
          origin: t.origin,
          attribute: t.attribute,
        },
      })),
      ...completions.map((c) => ({
        id: `completion:${c.id}`,
        kind: "completion",
        date: c.local_date,
        description: c.title,
        data: {
          taskId: c.task_id,
          completedAt: c.completed_at,
          revision: c.revision,
          attribute: c.attribute,
        },
      })),
      ...observations.map((o) => ({
        id: `observation:${o.id}`,
        kind: "self_report",
        date: dateInZone(new Date(o.created_at), user.timezone),
        description: `${o.attribute} 自评 ${o.score}`,
        data: {
          score: o.score,
          attribute: o.attribute,
          source: o.source,
          createdAt: o.created_at,
        },
      })),
      ...memory,
    ];
    const result = {
      days,
      start,
      end,
      timezone: user.timezone,
      cutoff,
      useMemory,
      evidence,
      facts: {
        validCompletions: completions.length,
        activeDays: new Set(completions.map((c) => c.local_date)).size,
        selfReports: observations.length,
        eligiblePastScheduled: eligible.length,
        completedPastScheduled: eligible.filter((t) => done.has(t.id)).length,
        uncompletedPastScheduled: eligible.filter((t) => !done.has(t.id))
          .length,
      },
    };
    db.exec("RELEASE weakness_snapshot");
    return result;
  } catch (e) {
    db.exec("ROLLBACK TO weakness_snapshot; RELEASE weakness_snapshot");
    throw e;
  }
}
