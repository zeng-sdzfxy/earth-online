import type { DatabaseSync } from "node:sqlite";
import { dateInZone } from "../domain/rules.ts";
import { DomainError } from "../domain/error.ts";
export function createPetTasks(
  db: DatabaseSync,
  dependencies: {
    requireUser: (id: string) => { timezone: string };
    clock: () => Date;
  },
) {
  return (userId: string) => {
    const user = dependencies.requireUser(userId),
      now = dependencies.clock(),
      today = dateInZone(now, user.timezone);
    const pending = db
      .prepare(
        `SELECT t.id,t.title FROM tasks t
      WHERE t.user_id=? AND t.archived=0
      AND (t.scheduled_date=? OR (t.origin='legacy' AND t.type='daily'))
      AND NOT EXISTS (SELECT 1 FROM completions c WHERE c.user_id=t.user_id AND c.task_id=t.id AND c.reversed=0
        AND c.occurrence=CASE WHEN t.type='daily' THEN ? ELSE 'once' END)
      ORDER BY t.created_at,t.rowid LIMIT 501`,
      )
      .all(userId, today, today) as { id: string; title: string }[];
    if (pending.length > 500)
      throw new DomainError("今日任务过多，请在主系统查看", 413);
    return { today, timezone: user.timezone, asOf: now.toISOString(), pending };
  };
}
