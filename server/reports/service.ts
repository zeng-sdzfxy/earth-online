import {
  attributeDefinitions,
  definitionComparisonKeys,
} from "../attributes/service.ts";
import { actionStreak } from "../achievements/streak.ts";
import type { DatabaseSync } from "node:sqlite";
import type { Dashboard, User, Task, Goal } from "../../src/shared.ts";
import {
  ATTRIBUTES,
  dateInZone,
  shiftDate,
  levelFor,
} from "../domain/rules.ts";
import { featureAccess } from "../../src/system/contracts.ts";
import { taskOccurrence } from "../tasks/service.ts";

interface ReportDependencies {
  requireUser: (id: string) => User;
  clock: () => Date;
  ledger: {
    balance: (id: string) => { exp: number; coins: number };
    practice: (id: string, attribute: string) => number;
    dailyExp: (id: string, date: string) => number;
  };
}
type Projection = Pick<
  Dashboard,
  | "user"
  | "today"
  | "features"
  | "stats"
  | "tasks"
  | "goals"
  | "attributes"
  | "activity"
  | "feedback"
>;

// A read-only cross-domain projection. Ledger owns money/practice sums;
// completions retain action dates even after their task is archived.
export function createReports(
  db: DatabaseSync,
  dependencies: ReportDependencies,
) {
  const { requireUser, clock, ledger } = dependencies;
  function all<T>(sql: string, ...params: (string | number)[]): T[] {
    return db.prepare(sql).all(...params) as unknown as T[];
  }
  return {
    read(userId: string): Projection {
      const user = requireUser(userId),
        day = dateInZone(clock(), user.timezone),
        totals = ledger.balance(userId);
      const completions = all<{
        task_id: string;
        occurrence: string;
        local_date: string;
      }>(
        "SELECT task_id,occurrence,local_date FROM completions WHERE user_id=? AND reversed=0",
        userId,
      );
      const occurrences = new Map<string, Set<string>>();
      const counts = new Map<string, number>();
      for (const c of completions) {
        if (!occurrences.has(c.task_id)) occurrences.set(c.task_id, new Set());
        occurrences.get(c.task_id)!.add(c.occurrence);
        counts.set(c.local_date, (counts.get(c.local_date) ?? 0) + 1);
      }
      const tasks = all<Task>(
        "SELECT id,title,type,difficulty,attribute,goal_id,created_at,exp,coins,origin,scheduled_date,rationale,minutes FROM tasks WHERE user_id=? AND archived=0 AND (origin='legacy' OR scheduled_date=? OR id IN (SELECT task_id FROM weekly_task_windows WHERE user_id=? AND week_start<=? AND week_end>=?)) ORDER BY created_at DESC,rowid DESC",
        userId,
        day,
        userId,
        day,
        day,
      ).map((t) => ({
        ...t,
        completed: occurrences.get(t.id)?.has(taskOccurrence(t, day)) ?? false,
      }));
      const progress = new Map<string, { total: number; done: number }>();
      for (const t of tasks) {
        if (t.goal_id === null) continue;
        const p = progress.get(t.goal_id) ?? { total: 0, done: 0 };
        p.total++;
        if (t.completed) p.done++;
        progress.set(t.goal_id, p);
      }
      const goals = all<Goal>(
        "SELECT id,title,description,target_date,status FROM goals WHERE user_id=? ORDER BY created_at DESC",
        userId,
      ).map((g) => ({
        ...g,
        ...(progress.get(g.id) ?? { total: 0, done: 0 }),
      }));
      const attributes = attributeDefinitions(db, userId).map((a) => {
        let values = all<{ score: number; created_at: string }>(
          "SELECT score,created_at FROM observations WHERE user_id=? AND attribute=? ORDER BY created_at DESC,rowid DESC LIMIT 2",
          userId,
          a.key,
        );
        if (!a.builtin) {
          const methodKeys = definitionComparisonKeys(db, userId, a.key);
          values = all<{ score: number; created_at: string }>(
            "SELECT o.score,o.created_at,d.definition_json,l.definition_version FROM observations o JOIN observation_definition_links l ON l.observation_id=o.id AND l.user_id=o.user_id JOIN attribute_definition_versions d ON d.user_id=l.user_id AND d.attribute_key=l.attribute_key AND d.version=l.definition_version WHERE o.user_id=? AND o.attribute=? ORDER BY o.created_at DESC,o.rowid DESC",
            userId,
            a.key,
          )
            .filter(
              (v) =>
                methodKeys.get(
                  (v as unknown as { definition_version: number })
                    .definition_version,
                ) === methodKeys.get(a.version),
            )
            .slice(0, 2);
        }
        return {
          ...a,
          definitionVersion: a.version,
          score: values[0]?.score ?? null,
          previous: values[1]?.score ?? null,
          assessedAt: values[0]?.created_at ?? null,
          practice: ledger.practice(userId, a.key),
        };
      });
      const activity = Array.from({ length: 30 }, (_, i) => {
        const date = shiftDate(day, i - 29);
        return {
          date,
          count: counts.get(date) ?? 0,
          exp: ledger.dailyExp(userId, date),
        };
      });
      const streaks = actionStreak(counts.keys(), day);
      const level = levelFor(totals.exp);
      return {
        features: featureAccess(level.level),
        user,
        today: day,
        stats: {
          ...totals,
          ...level,
          totalCompleted: completions.length,
          todayCompleted: counts.get(day) ?? 0,
          ...streaks,
        },
        tasks,
        goals,
        attributes,
        activity,
        feedback: all(
          "SELECT id,type,content,status,created_at FROM feedback WHERE user_id=? ORDER BY created_at DESC",
          userId,
        ),
      };
    },
  };
}
