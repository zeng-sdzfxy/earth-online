import type { DatabaseSync } from "node:sqlite";
import { ACHIEVEMENTS } from "../domain/rules.ts";
import type { Achievement } from "../../src/shared.ts";
interface Dependencies {
  requireUser: (userId: string) => unknown;
  clock: () => Date;
}
// Honor records are permanent. Progress counts current, non-reversed completions,
// including archived tasks and past dates; it is not a learning-day streak.
export function createAchievements(
  db: DatabaseSync,
  dependencies: Dependencies,
) {
  const { requireUser, clock } = dependencies;
  const completedCount = (userId: string) =>
    Number(
      db
        .prepare(
          "SELECT COUNT(*) count FROM completions WHERE user_id=? AND reversed=0",
        )
        .get(userId)!.count,
    );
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
      const count = completedCount(userId),
        unlocked = honors(userId);
      return ACHIEVEMENTS.map((item) => ({
        ...item,
        progress: Math.min(count, item.target),
        unlocked: unlocked.has(item.key),
        unlockedAt: unlocked.get(item.key) ?? null,
      }));
    },
    refresh(userId: string) {
      requireUser(userId);
      // Join task completion's transaction; direct internal refresh is also atomic.
      db.exec("SAVEPOINT achievement_refresh");
      try {
        const count = completedCount(userId),
          unlocked = honors(userId);
        for (const item of ACHIEVEMENTS) {
          if (count < item.target || unlocked.has(item.key)) continue;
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
