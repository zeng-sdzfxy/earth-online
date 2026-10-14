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
    const proposal = db
      .prepare(
        "SELECT id,route_json FROM route_proposals WHERE user_id=? AND status IN ('pending','approved') ORDER BY rowid DESC LIMIT 1",
      )
      .get(userId) as { id: string; route_json: string } | undefined;
    const assessment = row?.assessment_json
      ? JSON.parse(row.assessment_json)
      : null;
    if (assessment && proposal)
      assessment.route = JSON.parse(proposal.route_json);
    return {
      routeProposalId: proposal?.id ?? "initial",
      answers: row?.answers_json ? JSON.parse(row.answers_json) : null,
      assessment,
      talent: row?.talent_json ? JSON.parse(row.talent_json) : null,
      routeStatus: row?.route_status ?? "pending",
      goalId: row?.goal_id ?? null,
    };
  }
  return {
    proposeRoute(userId: string, route: InitialAssessment["route"]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "UPDATE route_proposals SET status='superseded' WHERE user_id=? AND status='pending'",
        ).run(userId);
        db.prepare(
          "INSERT INTO route_proposals(id,user_id,route_json,created_at) VALUES(?,?,?,?)",
        ).run(randomUUID(), userId, JSON.stringify(route), stamp());
        db.prepare(
          "UPDATE system_profiles SET route_status='pending',updated_at=? WHERE user_id=?",
        ).run(stamp(), userId);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    routeCount(userId: string) {
      return Number(
        db
          .prepare(
            "SELECT COUNT(*) count FROM route_proposals WHERE user_id=? AND created_at>=?",
          )
          .get(userId, new Date(clock().getTime() - 86400000).toISOString())
          ?.count ?? 0,
      );
    },
    rejectRoute(userId: string, proposalId: string) {
      db.prepare(
        "UPDATE route_proposals SET status='rejected' WHERE id=? AND user_id=? AND status='pending'",
      ).run(proposalId, userId);
      db.prepare(
        "UPDATE system_profiles SET route_status=CASE WHEN goal_id IS NULL THEN 'pending' ELSE 'approved' END,updated_at=? WHERE user_id=?",
      ).run(stamp(), userId);
    },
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
    approve(userId: string, goalId: string, proposalId = "initial") {
      db.prepare(
        "UPDATE route_proposals SET status='approved' WHERE user_id=? AND id=? AND status='pending'",
      ).run(userId, proposalId);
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
