import type { DatabaseSync } from "node:sqlite";
import { actionStreak } from "./streak.ts";
import { ACHIEVEMENTS, dateInZone } from "../domain/rules.ts";
import type { Achievement, User } from "../../src/shared.ts";
interface Dependencies {
  requireUser: (userId: string) => User;
  clock: () => Date;
}
// Honor records are permanent; current progress is always recomputed from effective facts.
export function createAchievements(
  db: DatabaseSync,
  dependencies: Dependencies,
) {
  const { requireUser, clock } = dependencies;
  function progress(userId: string) {
    const user = requireUser(userId);
    const dates = db
      .prepare(
        "SELECT local_date FROM completions WHERE user_id=? AND reversed=0",
      )
      .all(userId) as { local_date: string }[];
    return {
      count: dates.length,
      ...actionStreak(
        dates.map((row) => row.local_date),
        dateInZone(clock(), user.timezone),
      ),
    };
  }
  function honors(userId: string) {
    return new Map(
      (
        db
          .prepare(
            "SELECT achievement,unlocked_at FROM unlocks WHERE user_id=?",
          )
          .all(userId) as { achievement: string; unlocked_at: string }[]
      ).map((row) => [row.achievement, row.unlocked_at]),
    );
  }
  return {
    list(userId: string): Achievement[] {
      requireUser(userId);
      const state = progress(userId),
        unlocked = honors(userId);
      return ACHIEVEMENTS.map((item) => ({
        ...item,
        progress: Math.min(
          item.kind === "streak" ? state.streak : state.count,
          item.target,
        ),
        unlocked: unlocked.has(item.key),
        unlockedAt: unlocked.get(item.key) ?? null,
      }));
    },
    refresh(userId: string, streakOnly = false) {
      requireUser(userId);
      // Join task completion's transaction; direct internal refresh is also atomic.
      db.exec("SAVEPOINT achievement_refresh");
      try {
        const state = progress(userId),
          unlocked = honors(userId);
        for (const item of ACHIEVEMENTS) {
          if (streakOnly && item.kind !== "streak") continue;
          const value =
            item.kind === "streak" ? state.longestStreak : state.count;
          if (value < item.target || unlocked.has(item.key)) continue;
          db.prepare(
            "INSERT INTO unlocks(user_id,achievement,unlocked_at) VALUES(?,?,?) ON CONFLICT(user_id,achievement) DO NOTHING",
          ).run(userId, item.key, clock().toISOString());
        }
        db.exec("RELEASE achievement_refresh");
      } catch (error) {
        db.exec("ROLLBACK TO achievement_refresh; RELEASE achievement_refresh");
        throw error;
      }
    },
  };
}
