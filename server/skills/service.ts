import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import { SKILLS } from "../domain/rules.ts";

type Progress = { skill: string; level: number };

// Owns skill_progress; account lookup is read-only and supplied by composition.
export function createSkills(
  db: DatabaseSync,
  requireUser: (id: string) => unknown,
  clock: () => Date,
) {
  const progress = (userId: string) =>
    db
      .prepare("SELECT skill,level FROM skill_progress WHERE user_id=?")
      .all(userId) as Progress[];
  return {
    list(userId: string) {
      requireUser(userId);
      const saved = progress(userId);
      return SKILLS.map((skill) => ({
        ...skill,
        level: saved.find((p) => p.skill === skill.key)?.level ?? 0,
        available: skill.prerequisites.every((key) =>
          saved.some((p) => p.skill === key && p.level >= 1),
        ),
      }));
    },
    update(userId: string, key: string, level: number) {
      requireUser(userId);
      const skill = SKILLS.find((s) => s.key === key);
      if (!skill) throw new DomainError("技能不存在", 404);
      if (!Number.isInteger(level) || level < 0 || level > 5)
        throw new DomainError("技能熟练度必须为 0–5 的整数");
      db.exec("BEGIN IMMEDIATE");
      try {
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
          SKILLS.some(
            (s) =>
              s.prerequisites.includes(key) &&
              saved.some((p) => p.skill === s.key && p.level > 0),
          )
        )
          throw new DomainError("已有后续技能，请先调整后续技能");
        if (saved.find((p) => p.skill === key)?.level !== level) {
          db.prepare(
            "INSERT INTO skill_progress(user_id,skill,level,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,skill) DO UPDATE SET level=excluded.level,updated_at=excluded.updated_at",
          ).run(userId, key, level, clock().toISOString());
        }
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
