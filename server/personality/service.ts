import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import {
  personalityQuestionnaire,
  analyzePersonality,
} from "../../src/personality/questionnaire.ts";
import type {
  PersonalityDetail,
  PersonalityRecord,
  PersonalityState,
} from "../../src/personality/contracts.ts";
const answers = z
  .record(z.string(), z.number().int().min(0).max(4).nullable())
  .refine(
    (v) =>
      Object.keys(v).every((k) =>
        personalityQuestionnaire.questions.some((q) => q.id === k),
      ),
    "未知问卷题目",
  );
export const personalityInput = z
  .object({
    revision: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER - 1),
    requestKey: z.string().uuid(),
    operation: z.discriminatedUnion("kind", [
      z
        .object({
          kind: z.literal("save"),
          id: z.string().uuid(),
          consent: z.literal(true),
          questionnaireVersion: z.literal(1),
          answers,
        })
        .strict(),
      z.object({ kind: z.literal("confirm"), id: z.string().uuid() }).strict(),
      z.object({ kind: z.literal("withdraw"), id: z.string().uuid() }).strict(),
      z
        .object({
          kind: z.literal("delete"),
          id: z.string().uuid(),
          confirmed: z.literal(true),
        })
        .strict(),
    ]),
  })
  .strict();
type Row = {
  id: string;
  status: PersonalityRecord["status"];
  questionnaire_version: number;
  version: number;
  created_at: string;
  updated_at: string;
};
const record = (r: Row): PersonalityRecord => ({
  id: r.id,
  status: r.status,
  questionnaireVersion: r.questionnaire_version,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
export function createPersonality(
  db: DatabaseSync,
  {
    clock,
    requireUser,
    transaction,
  }: {
    clock: () => Date;
    requireUser: (id: string) => unknown;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const revision = (id: string) =>
    Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(revision),0) AS n FROM personality_operations WHERE user_id=?",
        )
        .get(id)!.n,
    );
  function detail(userId: string, id: string): PersonalityDetail {
    requireUser(userId);
    db.exec("SAVEPOINT personality_detail");
    try {
      const r = db
        .prepare(
          "SELECT * FROM personality_assessments WHERE user_id=? AND id=?",
        )
        .get(userId, id) as Row | undefined;
      if (!r) throw new DomainError("性格自述不存在", 404);
      let versions: PersonalityDetail["versions"] = [];
      if (r.status !== "deleted")
        try {
          versions = (
            db
              .prepare(
                "SELECT * FROM personality_versions WHERE user_id=? AND assessment_id=? ORDER BY version",
              )
              .all(userId, id) as {
              version: number;
              answers_json: string;
              result_json: string;
              created_at: string;
            }[]
          ).map((v) => {
            const result = JSON.parse(v.result_json);
            return {
              version: v.version,
              answers: JSON.parse(v.answers_json),
              result: result.analysis,
              questionnaire: result.questionnaire,
              createdAt: v.created_at,
            };
          });
        } catch {
          throw new DomainError("原始性格档案格式异常，请保留导出后核查", 500);
        }
      db.exec("RELEASE personality_detail");
      return { record: record(r), versions };
    } catch (e) {
      db.exec("ROLLBACK TO personality_detail; RELEASE personality_detail");
      throw e;
    }
  }
  return {
    detail,
    read(userId: string): PersonalityState {
      requireUser(userId);
      db.exec("SAVEPOINT personality_read");
      try {
        const rows = db
          .prepare(
            "SELECT * FROM personality_assessments WHERE user_id=? ORDER BY updated_at DESC,rowid DESC",
          )
          .all(userId) as Row[];
        const result = {
          revision: revision(userId),
          currentId: rows.find((r) => r.status === "confirmed")?.id ?? null,
          records: rows.map(record),
          questionnaire: personalityQuestionnaire,
        };
        db.exec("RELEASE personality_read");
        return result;
      } catch (e) {
        db.exec("ROLLBACK TO personality_read; RELEASE personality_read");
        throw e;
      }
    },
    write(userId: string, raw: unknown) {
      const input = personalityInput.parse(raw);
      requireUser(userId);
      return transaction(() => {
        const hash = createHash("sha256")
            .update(JSON.stringify(input))
            .digest("hex"),
          op = input.operation;
        const existing = db
          .prepare(
            "SELECT revision,request_hash,assessment_id FROM personality_operations WHERE user_id=? AND request_key=?",
          )
          .get(userId, input.requestKey) as
          | {
              revision: number;
              request_hash: string | null;
              assessment_id: string;
            }
          | undefined;
        if (existing) {
          if (existing.request_hash === null)
            throw new DomainError("原操作资料已删除，不能重放", 409);
          if (existing.request_hash !== hash)
            throw new DomainError("请求标识用于不同内容", 409);
          return { revision: existing.revision, id: existing.assessment_id };
        }
        if (revision(userId) !== input.revision)
          throw new DomainError(
            "性格资料已被其他页面更新，请重新加载并核对草稿",
            409,
          );
        const row = db
          .prepare(
            "SELECT * FROM personality_assessments WHERE user_id=? AND id=?",
          )
          .get(userId, op.id) as Row | undefined;
        if (row?.status === "deleted")
          throw new DomainError("该性格资料已删除，不能恢复或覆盖", 410);
        const at = clock().toISOString(),
          next = input.revision + 1;
        if (op.kind === "save") {
          if (
            !row &&
            Number(
              db
                .prepare(
                  "SELECT COUNT(*) AS n FROM personality_assessments WHERE user_id=?",
                )
                .get(userId)!.n,
            ) >= 100
          )
            throw new DomainError("最多100份性格档案（含已删除记录）", 413);
          if (row && row.version >= 100)
            throw new DomainError(
              "每份档案最多100个问卷版本，请建立新复测",
              413,
            );
          const version = (row?.version ?? 0) + 1;
          if (!row)
            db.prepare(
              "INSERT INTO personality_assessments VALUES(?,?,1,'draft',1,?,?)",
            ).run(op.id, userId, at, at);
          else
            db.prepare(
              "UPDATE personality_assessments SET status='draft',version=?,updated_at=? WHERE user_id=? AND id=?",
            ).run(version, at, userId, op.id);
          db.prepare(
            "INSERT INTO personality_versions VALUES(?,?,?,?,?,?)",
          ).run(
            userId,
            op.id,
            version,
            JSON.stringify(op.answers),
            JSON.stringify({
              analysis: analyzePersonality(op.answers),
              questionnaire: personalityQuestionnaire,
            }),
            at,
          );
        } else {
          if (!row) throw new DomainError("性格自述不存在", 404);
          if (op.kind === "confirm") {
            if (row.status !== "draft")
              throw new DomainError("请先保存为草稿再确认");
            const current = detail(userId, op.id).versions.at(-1)!;
            if (current.result.dimensions.every((d) => d.mean === null))
              throw new DomainError(
                "信息不足，至少一个方面需2条明确回答才能确认",
              );
            db.prepare(
              "UPDATE personality_assessments SET status='superseded',updated_at=? WHERE user_id=? AND status='confirmed'",
            ).run(at, userId);
            db.prepare(
              "UPDATE personality_assessments SET status='confirmed',updated_at=? WHERE user_id=? AND id=?",
            ).run(at, userId, op.id);
          } else if (op.kind === "withdraw")
            db.prepare(
              "UPDATE personality_assessments SET status='withdrawn',updated_at=? WHERE user_id=? AND id=?",
            ).run(at, userId, op.id);
          else {
            db.prepare(
              "UPDATE personality_versions SET answers_json=NULL,result_json=NULL WHERE user_id=? AND assessment_id=?",
            ).run(userId, op.id);
            db.prepare(
              "UPDATE personality_operations SET request_hash=NULL WHERE user_id=? AND assessment_id=?",
            ).run(userId, op.id);
            db.prepare(
              "UPDATE personality_assessments SET status='deleted',updated_at=? WHERE user_id=? AND id=?",
            ).run(at, userId, op.id);
          }
        }
        db.prepare(
          "INSERT INTO personality_operations VALUES(?,?,?,?,?,?,?)",
        ).run(userId, next, input.requestKey, hash, op.id, op.kind, at);
        return { revision: next, id: op.id };
      });
    },
  };
}
