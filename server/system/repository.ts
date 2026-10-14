import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type {
  Awakening,
  InitialAssessment,
  InterviewAnswers,
  SystemProfile,
} from "../../src/system/contracts.ts";
export function systemRepository(db: DatabaseSync, clock: () => Date) {
  const stamp = () => clock().toISOString();
  const read = (userId: string) =>
    db.prepare("SELECT * FROM system_profiles WHERE user_id=?").get(userId) as
      Record<string, string> | undefined;
  const ensure = (userId: string) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO system_profiles(user_id,updated_at) VALUES(?,?)",
      )
      .run(userId, stamp());
  function profile(userId: string): SystemProfile {
    const row = read(userId);
    return {
      answers: row?.answers_json ? JSON.parse(row.answers_json) : null,
      assessment: row?.assessment_json ? JSON.parse(row.assessment_json) : null,
      talent: row?.talent_json ? JSON.parse(row.talent_json) : null,
      routeStatus: row?.route_status ?? "pending",
      goalId: row?.goal_id ?? null,
    };
  }
  return {
    profile,
    saveAnswers(userId: string, answers: InterviewAnswers) {
      ensure(userId);
      db.prepare(
        "UPDATE system_profiles SET answers_json=?,updated_at=? WHERE user_id=?",
      ).run(JSON.stringify(answers), stamp(), userId);
    },
    saveAssessment(userId: string, assessment: InitialAssessment) {
      if (profile(userId).assessment) return;
      db.exec("BEGIN IMMEDIATE");
      try {
        ensure(userId);
        db.prepare(
          "UPDATE system_profiles SET assessment_json=?,updated_at=? WHERE user_id=?",
        ).run(JSON.stringify(assessment), stamp(), userId);
        for (const [key, value] of Object.entries(assessment.attributes))
          db.prepare(
            "INSERT INTO observations(id,user_id,attribute,score,source,created_at) VALUES(?,?,?,?,?,?)",
          ).run(
            randomUUID(),
            userId,
            key,
            value.score,
            "ai_initial_v1",
            stamp(),
          );
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    saveTalent(userId: string, talent: Awakening) {
      ensure(userId);
      db.prepare(
        "UPDATE system_profiles SET talent_json=?,updated_at=? WHERE user_id=? AND talent_json IS NULL",
      ).run(JSON.stringify(talent), stamp(), userId);
      return profile(userId).talent!;
    },
    approve(userId: string, goalId: string) {
      db.prepare(
        "UPDATE system_profiles SET route_status='approved',goal_id=?,updated_at=? WHERE user_id=?",
      ).run(goalId, stamp(), userId);
    },
    messages(userId: string) {
      return (
        db
          .prepare(
            "SELECT id,role,content,created_at FROM system_messages WHERE user_id=? ORDER BY rowid DESC LIMIT 40",
          )
          .all(userId) as {
          id: string;
          role: string;
          content: string;
          created_at: string;
        }[]
      ).reverse();
    },
    message(userId: string, role: string, content: string) {
      db.prepare("INSERT INTO system_messages VALUES(?,?,?,?,?)").run(
        randomUUID(),
        userId,
        role,
        content,
        stamp(),
      );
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
