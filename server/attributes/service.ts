import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { isBuiltin, builtinMethod } from "./defaults.ts";
import type {
  AttributeDefinition,
  AttributeDefinitionState,
} from "../../src/attributes/contracts.ts";
const text = (max: number) => z.string().trim().min(1).max(max);
export const attributeDefinitionInput = z
  .object({
    revision: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER - 1),
    requestKey: z.string().uuid(),
    definition: z
      .object({
        key: text(64),
        name: text(32),
        short: text(8),
        description: z.string().trim().max(500),
        unit: z.literal("分"),
        parent: z.null(),
        method: text(240),
        order: z.number().int().min(0).max(999),
        active: z.boolean(),
      })
      .strict(),
  })
  .strict();
export function attributeDefinitions(
  db: DatabaseSync,
  userId: string,
): AttributeDefinition[] {
  return (
    db
      .prepare(
        "SELECT v.* FROM attribute_definition_versions v WHERE user_id=? AND version=(SELECT MAX(version) FROM attribute_definition_versions WHERE user_id=v.user_id AND attribute_key=v.attribute_key) ORDER BY rowid",
      )
      .all(userId) as {
      attribute_key: string;
      version: number;
      definition_json: string;
      created_at: string;
    }[]
  )
    .map((r) => ({
      ...JSON.parse(r.definition_json),
      version: r.version,
      createdAt: r.created_at,
      builtin: isBuiltin(r.attribute_key),
    }))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
}
export function createAttributeDefinitions(
  db: DatabaseSync,
  {
    requireUser,
    clock,
    transaction,
  }: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const revision = (id: string) =>
    Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(revision),0) AS n FROM attribute_definition_operations WHERE user_id=?",
        )
        .get(id)!.n,
    );
  return {
    read(userId: string): AttributeDefinitionState {
      requireUser(userId);
      db.exec("SAVEPOINT attribute_definitions_read");
      try {
        const result = {
          revision: revision(userId),
          definitions: attributeDefinitions(db, userId),
        };
        db.exec("RELEASE attribute_definitions_read");
        return result;
      } catch (e) {
        db.exec(
          "ROLLBACK TO attribute_definitions_read; RELEASE attribute_definitions_read",
        );
        throw e;
      }
    },
    history(userId: string, key: string): AttributeDefinition[] {
      requireUser(userId);
      const rows = db
        .prepare(
          "SELECT * FROM attribute_definition_versions WHERE user_id=? AND attribute_key=? ORDER BY version",
        )
        .all(userId, key) as {
        definition_json: string;
        version: number;
        created_at: string;
      }[];
      if (!rows.length) throw new DomainError("属性定义不存在", 404);
      return rows.map((r) => ({
        ...JSON.parse(r.definition_json),
        version: r.version,
        createdAt: r.created_at,
        builtin: isBuiltin(key),
      }));
    },
    save(userId: string, raw: unknown) {
      const input = attributeDefinitionInput.parse(raw);
      requireUser(userId);
      return transaction(() => {
        const json = JSON.stringify(input),
          existing = db
            .prepare(
              "SELECT revision,request_json FROM attribute_definition_operations WHERE user_id=? AND request_key=?",
            )
            .get(userId, input.requestKey) as
            { revision: number; request_json: string } | undefined;
        if (existing) {
          if (existing.request_json !== json)
            throw new DomainError("请求标识已用于不同内容", 409);
          return { revision: existing.revision };
        }
        if (revision(userId) !== input.revision)
          throw new DomainError(
            "定义已被其他页面更新，请重新加载并核对草稿",
            409,
          );
        const definitions = attributeDefinitions(db, userId),
          d = input.definition,
          previous = definitions.find((v) => v.key === d.key);
        if (
          !isBuiltin(d.key) &&
          !/^custom_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
            d.key,
          )
        )
          throw new DomainError("新属性须使用稳定custom_UUID标识");
        if (
          isBuiltin(d.key) &&
          (!previous || !d.active || d.method !== builtinMethod)
        )
          throw new DomainError(
            "内置属性的稳定标识、启用状态和评分方法不能改变",
          );
        if (!previous && definitions.length >= 64)
          throw new DomainError("最多64项主属性");
        if (
          definitions.some(
            (v) =>
              v.key !== d.key &&
              v.name.toLocaleLowerCase() === d.name.toLocaleLowerCase(),
          )
        )
          throw new DomainError("属性名称已存在", 409);
        const version = (previous?.version ?? 0) + 1,
          at = clock().toISOString();
        db.prepare(
          "INSERT INTO attribute_definition_versions VALUES(?,?,?,?,?)",
        ).run(userId, d.key, version, JSON.stringify(d), at);
        db.prepare(
          "INSERT INTO attribute_definition_operations VALUES(?,?,?,?,?)",
        ).run(userId, input.revision + 1, input.requestKey, json, at);
        return { revision: input.revision + 1 };
      });
    },
  };
}

// A method edit starts a new epoch even when its text later returns to an old
// wording. Metadata-only revisions and disable/restore retain the epoch.
export function definitionComparisonKeys(
  db: DatabaseSync,
  userId: string,
  key: string,
): Map<number, string> {
  const rows = db
    .prepare(
      "SELECT version,definition_json FROM attribute_definition_versions WHERE user_id=? AND attribute_key=? ORDER BY version",
    )
    .all(userId, key) as { version: number; definition_json: string }[];
  const result = new Map<number, string>();
  let previous: string | undefined,
    epoch = 0;
  for (const row of rows) {
    const d = JSON.parse(row.definition_json),
      signature = JSON.stringify([d.unit, d.parent, d.method]);
    if (signature !== previous) epoch = row.version;
    result.set(
      row.version,
      isBuiltin(key) ? `builtin:${key}` : `custom:${key}:method-v${epoch}`,
    );
    previous = signature;
  }
  return result;
}
