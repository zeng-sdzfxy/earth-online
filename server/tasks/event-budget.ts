import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
export function createEventBudget(
  db: DatabaseSync,
  availableMinutes: (id: string) => number | null,
) {
  function budget(id: string, today: string) {
    const raw = availableMinutes(id),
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
  return budget;
}
