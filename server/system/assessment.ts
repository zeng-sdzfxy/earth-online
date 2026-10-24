import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type {
  InitialAssessment,
  InterviewAnswers,
  SystemProfile,
} from "../../src/system/contracts.ts";
import { createObservations } from "../observations/service.ts";
import { assessmentNotice } from "./messages.ts";

export function createAssessmentRepository(
  db: DatabaseSync,
  clock: () => Date,
  {
    profile,
    message,
  }: {
    profile: (id: string) => SystemProfile;
    message: (id: string, role: string, content: string) => void;
  },
) {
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

  const observations = createObservations(db, { clock });
  return {
    saveAnswers(userId: string, answers: InterviewAnswers) {
      ensure(userId);
      if (read(userId)?.assessment_json) {
        db.prepare(
          "INSERT INTO interview_drafts VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET answers_json=excluded.answers_json,updated_at=excluded.updated_at",
        ).run(userId, JSON.stringify(answers), stamp());
        return;
      }
      db.prepare(
        "UPDATE system_profiles SET answers_json=?,updated_at=? WHERE user_id=?",
      ).run(JSON.stringify(answers), stamp(), userId);
    },
    findRevision(userId: string, answers: InterviewAnswers) {
      const hash = createHash("sha256")
        .update(JSON.stringify(answers))
        .digest("hex");
      const row = db
        .prepare(
          "SELECT assessment_json FROM assessment_revisions WHERE user_id=? AND request_hash=?",
        )
        .get(userId, hash);
      return row
        ? (JSON.parse(String(row.assessment_json)) as InitialAssessment)
        : null;
    },
    saveRevision(
      userId: string,
      answers: InterviewAnswers,
      assessment: InitialAssessment,
    ) {
      const requestHash = createHash("sha256")
        .update(JSON.stringify(answers))
        .digest("hex");
      if (
        db
          .prepare(
            "SELECT id FROM assessment_revisions WHERE user_id=? AND request_hash=?",
          )
          .get(userId, requestHash)
      )
        return;
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("INSERT INTO assessment_revisions VALUES(?,?,?,?,?,?)").run(
          randomUUID(),
          userId,
          JSON.stringify(answers),
          JSON.stringify(assessment),
          requestHash,
          stamp(),
        );
        observations.followupAssessment(userId, assessment.attributes);
        message(userId, "system", assessmentNotice);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    saveAssessment(userId: string, assessment: InitialAssessment) {
      if (profile(userId).assessment) return;
      db.exec("BEGIN IMMEDIATE");
      try {
        ensure(userId);
        db.prepare(
          "UPDATE system_profiles SET assessment_json=?,updated_at=? WHERE user_id=?",
        ).run(JSON.stringify(assessment), stamp(), userId);
        observations.initialAssessment(userId, assessment.attributes);
        message(userId, "system", assessmentNotice);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
