import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ATTRIBUTES } from "../domain/rules.ts";
import { DomainError } from "../domain/error.ts";
import type { InitialAssessment } from "../../src/system/contracts.ts";

// The only observation INSERT. Public methods fix provenance; callers cannot
// supply an arbitrary source. Savepoints join registration/assessment transactions.
export function createObservations(
  db: DatabaseSync,
  { clock }: { clock: () => Date },
) {
  type Source = "self_report" | "ai_initial_v1" | "ai_followup_v2";
  function append(userId: string, entries: [string, number][], source: Source) {
    if (!db.prepare("SELECT id FROM users WHERE id=?").get(userId))
      throw new DomainError("请重新登录", 401);
    for (const [key, score] of entries) {
      if (!ATTRIBUTES.some((a) => a.key === key))
        throw new DomainError("未知属性");
      if (!Number.isInteger(score) || score < 0 || score > 100)
        throw new DomainError("能力自评须为 0–100 整数");
    }
    db.exec("SAVEPOINT observation_append");
    try {
      for (const [key, score] of entries)
        db.prepare(
          "INSERT INTO observations(id,user_id,attribute,score,source,created_at) VALUES(?,?,?,?,?,?)",
        ).run(randomUUID(), userId, key, score, source, clock().toISOString());
      db.exec("RELEASE observation_append");
    } catch (error) {
      db.exec("ROLLBACK TO observation_append; RELEASE observation_append");
      throw error;
    }
  }
  function modelEntries(
    attributes: InitialAssessment["attributes"],
  ): [string, number][] {
    return Object.entries(attributes).map(([key, value]) => [key, value.score]);
  }
  return {
    selfReport(userId: string, values: Record<string, number>) {
      // Keep the original definition order for self reports and raw input order
      // for model assessments; rowid remains the same-time tie breaker.
      for (const key of Object.keys(values))
        if (!ATTRIBUTES.some((a) => a.key === key))
          throw new DomainError("未知属性");
      append(
        userId,
        ATTRIBUTES.filter((a) => values[a.key] !== undefined).map((a) => [
          a.key,
          values[a.key],
        ]),
        "self_report",
      );
    },
    initialAssessment(
      userId: string,
      attributes: InitialAssessment["attributes"],
    ) {
      append(userId, modelEntries(attributes), "ai_initial_v1");
    },
    followupAssessment(
      userId: string,
      attributes: InitialAssessment["attributes"],
    ) {
      append(userId, modelEntries(attributes), "ai_followup_v2");
    },
  };
}
