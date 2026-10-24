import type { DatabaseSync } from "node:sqlite";

export function createSchedulingRepository(
  db: DatabaseSync,
  clock: () => Date,
) {
  const stamp = () => clock().toISOString();

  return {
    users() {
      return db.prepare("SELECT id,timezone FROM users").all() as {
        id: string;
        timezone: string;
      }[];
    },
    claimPublish(userId: string, day: string) {
      return !!db
        .prepare(
          "INSERT INTO system_publish_jobs(user_id,local_date,attempts,next_at) VALUES(?,?,1,?) ON CONFLICT(user_id,local_date) DO UPDATE SET attempts=attempts+1,next_at=excluded.next_at WHERE attempts<3 AND next_at<=?",
        )
        .run(
          userId,
          day,
          new Date(clock().getTime() + 15 * 60_000).toISOString(),
          stamp(),
        ).changes;
    },
    publishError(userId: string, day: string, error: string) {
      db.prepare(
        "UPDATE system_publish_jobs SET error=? WHERE user_id=? AND local_date=?",
      ).run(error.slice(0, 300), userId, day);
    },
    hasBatch(userId: string, day: string) {
      return !!db
        .prepare(
          "SELECT id FROM quest_batches WHERE user_id=? AND local_date=?",
        )
        .get(userId, day);
    },
    batchCount(userId: string, day: string) {
      return Number(
        db
          .prepare(
            "SELECT COUNT(*) count FROM quest_batches WHERE user_id=? AND local_date=?",
          )
          .get(userId, day)?.count ?? 0,
      );
    },
  };
}
