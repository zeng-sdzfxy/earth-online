import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { InitialAssessment } from "../../src/system/contracts.ts";

export function createRouteRepository(db: DatabaseSync, clock: () => Date) {
  const stamp = () => clock().toISOString();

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
    approve(userId: string, goalId: string, proposalId = "initial") {
      db.prepare(
        "UPDATE route_proposals SET status='approved' WHERE user_id=? AND id=? AND status='pending'",
      ).run(userId, proposalId);
      db.prepare(
        "UPDATE system_profiles SET route_status='approved',goal_id=?,updated_at=? WHERE user_id=?",
      ).run(goalId, stamp(), userId);
    },
  };
}
