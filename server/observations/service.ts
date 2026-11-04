import { attributeDefinitions } from "../attributes/service.ts";
import { isBuiltin } from "../attributes/defaults.ts";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import type { InitialAssessment } from "../../src/system/contracts.ts";

// The only observation INSERT. Public methods fix provenance; callers cannot
// supply an arbitrary source. Savepoints join registration/assessment transactions.
export function createObservations(
  db: DatabaseSync,
  { clock }: { clock: () => Date },
) {
  type Source =
    "self_report" | "ai_initial_v1" | "ai_followup_v2" | "ai_action_v1";
  function append(
    userId: string,
    entries: [string, number][],
    source: Source,
    versions?: Record<string, number>,
  ) {
    db.exec("SAVEPOINT observation_append");
    try {
      if (!db.prepare("SELECT id FROM users WHERE id=?").get(userId))
        throw new DomainError("请重新登录", 401);
      const definitions =
        source === "self_report" ? attributeDefinitions(db, userId) : [];
      for (const [key, score] of entries) {
        const definition = definitions.find((d) => d.key === key);
        if (source === "self_report") {
          if (!definition) throw new DomainError("未知属性");
          if (!definition.active)
            throw new DomainError("该属性已停用，历史仍可查看");
          if (
            (!definition.builtin || versions?.[key] !== undefined) &&
            versions?.[key] !== definition.version
          )
            throw new DomainError(
              "属性定义版本已变化，请重新加载并核对自评",
              409,
            );
        } else if (!isBuiltin(key)) throw new DomainError("未知属性");
        if (!Number.isInteger(score) || score < 0 || score > 100)
          throw new DomainError("能力自评须为 0–100 整数");
      }
      if (
        versions &&
        Object.keys(versions).some((k) => !entries.some(([key]) => key === k))
      )
        throw new DomainError("定义版本与自评范围不一致");
      if (source === "self_report")
        entries.sort(
          ([a], [b]) =>
            definitions.findIndex((d) => d.key === a) -
            definitions.findIndex((d) => d.key === b),
        );
      for (const [key, score] of entries) {
        const id = randomUUID();
        db.prepare(
          "INSERT INTO observations(id,user_id,attribute,score,source,created_at) VALUES(?,?,?,?,?,?)",
        ).run(id, userId, key, score, source, clock().toISOString());
        if (source === "self_report")
          db.prepare(
            "INSERT INTO observation_definition_links VALUES(?,?,?,?)",
          ).run(
            userId,
            id,
            key,
            definitions.find((d) => d.key === key)!.version,
          );
      }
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
    actionAssessment(userId: string, values: Record<string, number>) {
      append(userId, Object.entries(values), "ai_action_v1");
    },
    selfReport(
      userId: string,
      values: Record<string, number>,
      definitionVersions?: Record<string, number>,
    ) {
      append(userId, Object.entries(values), "self_report", definitionVersions);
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
