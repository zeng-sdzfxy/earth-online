import type { DatabaseSync } from "node:sqlite";
import { ATTRIBUTES, type Attribute } from "../../src/shared.ts";
import type { AttributeDefinitionInput } from "../../src/attributes/contracts.ts";
export const builtinMethod = "本人主观自评（0–100整数），未经标准化测量";
export const isBuiltin = (key: string) => ATTRIBUTES.some((a) => a.key === key);
export const defaultAttributeDefinitions: AttributeDefinitionInput[] =
  ATTRIBUTES.map((a, index) => ({
    ...a,
    description: "系统内置稳定维度，显示名称可修订，原始语义与经济关联保持。",
    unit: "分",
    parent: null,
    method: builtinMethod,
    order: index,
    active: true,
  }));
export function seedAttributeDefinitions(
  db: DatabaseSync,
  userId: string,
  at: string,
) {
  const insert = db.prepare(
    "INSERT INTO attribute_definition_versions(user_id,attribute_key,version,definition_json,created_at) VALUES(?,?,1,?,?)",
  );
  for (const definition of defaultAttributeDefinitions)
    insert.run(userId, definition.key, JSON.stringify(definition), at);
}
// The model keeps its original eleven-key protocol; private configuration never
// rides along with the expanded dashboard projection.
export function modelAttributes(attributes: Attribute[]) {
  return ATTRIBUTES.map((a) => {
    const value = attributes.find((v) => v.key === a.key)!;
    return {
      ...a,
      score: value.score,
      previous: value.previous,
      assessedAt: value.assessedAt,
      practice: value.practice,
    };
  });
}
