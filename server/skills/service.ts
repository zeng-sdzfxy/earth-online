import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { SKILLS } from "../domain/rules.ts";
import type { SkillDefinition } from "../../src/shared.ts";

const skillKey = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/);
export const skillTreeInput = z
  .object({
    revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    requestKey: z.string().uuid(),
    nodes: z
      .array(
        z
          .object({
            key: skillKey,
            name: z.string().trim().min(1).max(60),
            description: z.string().trim().max(500),
            prerequisites: z.array(skillKey).max(10),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
type SaveTree = z.infer<typeof skillTreeInput>;
type Progress = { skill: string; level: number };
type Version = {
  revision: number;
  request_key: string;
  definitions_json: string;
  created_at: string;
};

// Owns definitions and self-reported progress. Neither operation can award currency.
export function createSkills(
  db: DatabaseSync,
  requireUser: (id: string) => unknown,
  clock: () => Date,
) {
  const progress = (userId: string) =>
    db
      .prepare("SELECT skill,level FROM skill_progress WHERE user_id=?")
      .all(userId) as Progress[];
  function current(userId: string) {
    const row = db
      .prepare(
        "SELECT * FROM skill_tree_versions WHERE user_id=? ORDER BY revision DESC LIMIT 1",
      )
      .get(userId) as Version | undefined;
    return {
      revision: row?.revision ?? 0,
      nodes: row
        ? (JSON.parse(row.definitions_json) as SkillDefinition[])
        : structuredClone(SKILLS),
    };
  }
  function transaction<T>(operation: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function validateGraph(nodes: SkillDefinition[]) {
    const byKey = new Map(nodes.map((node) => [node.key, node]));
    if (byKey.size !== nodes.length) throw new DomainError("技能标识不能重复");
    for (const node of nodes) {
      if (new Set(node.prerequisites).size !== node.prerequisites.length)
        throw new DomainError("前置技能不能重复");
      if (node.prerequisites.includes(node.key))
        throw new DomainError("技能不能依赖自身");
      if (node.prerequisites.some((key) => !byKey.has(key)))
        throw new DomainError("前置技能不存在");
    }
    const visiting = new Set<string>(),
      done = new Set<string>(),
      ordered: SkillDefinition[] = [];
    function visit(key: string) {
      if (visiting.has(key))
        throw new DomainError("技能前置关系存在循环，请调整后保存");
      if (done.has(key)) return;
      visiting.add(key);
      const node = byKey.get(key)!;
      for (const prerequisite of node.prerequisites) visit(prerequisite);
      visiting.delete(key);
      done.add(key);
      ordered.push(node);
    }
    for (const node of nodes) visit(node.key);
    return ordered;
  }
  return {
    snapshot(userId: string) {
      requireUser(userId);
      const saved = progress(userId),
        tree = current(userId);
      return {
        skillTreeRevision: tree.revision,
        skills: validateGraph(tree.nodes).map((skill) => ({
          ...skill,
          level: saved.find((p) => p.skill === skill.key)?.level ?? 0,
          available: skill.prerequisites.every((key) =>
            saved.some((p) => p.skill === key && p.level >= 1),
          ),
        })),
      };
    },
    list(userId: string) {
      return this.snapshot(userId).skills;
    },
    history(userId: string) {
      requireUser(userId);
      return (
        db
          .prepare(
            "SELECT * FROM skill_tree_versions WHERE user_id=? ORDER BY revision DESC",
          )
          .all(userId) as Version[]
      ).map((row) => ({
        revision: row.revision,
        createdAt: row.created_at,
        nodes: JSON.parse(row.definitions_json) as SkillDefinition[],
      }));
    },
    save(userId: string, input: SaveTree) {
      requireUser(userId);
      const parsed = skillTreeInput.safeParse(input);
      if (!parsed.success)
        throw new DomainError("技能配置无效：请检查标识、名称、长度和前置数量");
      const { revision, requestKey } = parsed.data;
      const nodes = validateGraph(
        parsed.data.nodes.map((node) => ({
          ...node,
          prerequisites: [...node.prerequisites].sort(),
        })),
      );
      const json = JSON.stringify(nodes);
      return transaction(() => {
        const replay = db
          .prepare(
            "SELECT * FROM skill_tree_versions WHERE user_id=? AND request_key=?",
          )
          .get(userId, requestKey) as Version | undefined;
        if (replay) {
          if (
            replay.revision !== revision + 1 ||
            replay.definitions_json !== json
          )
            throw new DomainError("同一保存请求不能用于不同配置", 409);
          return { revision: replay.revision };
        }
        const tree = current(userId);
        if (tree.revision !== revision)
          throw new DomainError(
            "技能树已在其他页面更新，请重新加载后再编辑",
            409,
          );
        const keys = new Set(nodes.map((node) => node.key));
        if (tree.nodes.some((node) => !keys.has(node.key)))
          throw new DomainError("已有技能必须保留，不能删除或替换标识");
        const saved = progress(userId);
        for (const node of nodes)
          if (
            saved.some((p) => p.skill === node.key && p.level > 0) &&
            node.prerequisites.some(
              (key) => !saved.some((p) => p.skill === key && p.level >= 1),
            )
          )
            throw new DomainError(
              "已有熟练度的技能需要先掌握新增前置，请先调整自评或前置关系",
            );
        if (json === JSON.stringify(tree.nodes))
          return { revision: tree.revision };
        const next = revision + 1;
        db.prepare(
          "INSERT INTO skill_tree_versions(user_id,revision,request_key,definitions_json,created_at) VALUES(?,?,?,?,?)",
        ).run(userId, next, requestKey, json, clock().toISOString());
        return { revision: next };
      });
    },
    update(userId: string, key: string, level: number) {
      requireUser(userId);
      if (!Number.isInteger(level) || level < 0 || level > 5)
        throw new DomainError("技能熟练度必须为 0–5 的整数");
      transaction(() => {
        const nodes = current(userId).nodes,
          skill = nodes.find((s) => s.key === key);
        if (!skill) throw new DomainError("技能不存在", 404);
        const saved = progress(userId);
        if (
          level > 0 &&
          !skill.prerequisites.every((key) =>
            saved.some((p) => p.skill === key && p.level >= 1),
          )
        )
          throw new DomainError("请先掌握前置技能");
        if (
          level === 0 &&
          nodes.some(
            (s) =>
              s.prerequisites.includes(key) &&
              saved.some((p) => p.skill === s.key && p.level > 0),
          )
        )
          throw new DomainError("已有后续技能，请先调整后续技能");
        if (saved.find((p) => p.skill === key)?.level !== level)
          db.prepare(
            "INSERT INTO skill_progress(user_id,skill,level,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,skill) DO UPDATE SET level=excluded.level,updated_at=excluded.updated_at",
          ).run(userId, key, level, clock().toISOString());
      });
    },
  };
}
