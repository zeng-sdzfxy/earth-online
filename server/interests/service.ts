import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import {
  interestCatalog,
  analyzeInterests,
} from "../../src/interests/catalog.ts";
import type {
  InterestDetail,
  InterestRecord,
  InterestState,
} from "../../src/interests/contracts.ts";
const answers = z
  .object({
    domains: z
      .record(
        z.string(),
        z
          .object({
            preference: z.number().int().min(0).max(4).nullable(),
            horizon: z.enum(["try", "sustain", "decline"]).nullable(),
          })
          .strict(),
      )
      .refine(
        (v) =>
          Object.keys(v).every((k) =>
            interestCatalog.domains.some((d) => d.key === k),
          ),
        "未知领域",
      ),
    activities: z
      .array(z.string())
      .max(4)
      .refine(
        (v) =>
          new Set(v).size === v.length &&
          v.every((k) => interestCatalog.activities.some((a) => a.key === k)),
        "未知或重复活动",
      ),
    weeklyMinutes: z.number().finite().min(0).max(10080).nullable(),
    sessionMinutes: z.number().finite().min(0).max(1440).nullable(),
  })
  .strict();
export const interestsInput = z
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
          catalogVersion: z.literal(1),
          answers,
        })
        .strict(),
      z.object({ kind: z.literal("confirm"), id: z.string().uuid() }).strict(),
      z.object({ kind: z.literal("withdraw"), id: z.string().uuid() }).strict(),
    ]),
  })
  .strict();
type Row = {
  id: string;
  status: InterestRecord["status"];
  catalog_version: number;
  version: number;
  created_at: string;
  updated_at: string;
};
const record = (r: Row): InterestRecord => ({
  id: r.id,
  status: r.status,
  catalogVersion: r.catalog_version,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
export function createInterest(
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
          "SELECT COALESCE(MAX(revision),0) AS n FROM interests_operations WHERE user_id=?",
        )
        .get(id)!.n,
    );
  function detail(userId: string, id: string): InterestDetail {
    requireUser(userId);
    db.exec("SAVEPOINT interests_detail");
    try {
      const r = db
        .prepare("SELECT * FROM interests_assessments WHERE user_id=? AND id=?")
        .get(userId, id) as Row | undefined;
      if (!r) throw new DomainError("兴趣档案不存在", 404);
      let versions: InterestDetail["versions"] = [];
      try {
        versions = (
          db
            .prepare(
              "SELECT * FROM interests_versions WHERE user_id=? AND assessment_id=? ORDER BY version",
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
            catalog: result.catalog,
            createdAt: v.created_at,
          };
        });
      } catch {
        throw new DomainError("原始兴趣档案格式异常，请保留导出后核查", 500);
      }
      db.exec("RELEASE interests_detail");
      return { record: record(r), versions };
    } catch (e) {
      db.exec("ROLLBACK TO interests_detail; RELEASE interests_detail");
      throw e;
    }
  }
  return {
    detail,
    read(userId: string): InterestState {
      requireUser(userId);
      db.exec("SAVEPOINT interests_read");
      try {
        const rows = db
          .prepare(
            "SELECT * FROM interests_assessments WHERE user_id=? ORDER BY updated_at DESC,rowid DESC",
          )
          .all(userId) as Row[];
        const result = {
          revision: revision(userId),
          currentId: rows.find((r) => r.status === "confirmed")?.id ?? null,
          records: rows.map(record),
          catalog: interestCatalog,
        };
        db.exec("RELEASE interests_read");
        return result;
      } catch (e) {
        db.exec("ROLLBACK TO interests_read; RELEASE interests_read");
        throw e;
      }
    },
    write(userId: string, raw: unknown) {
      const input = interestsInput.parse(raw);
      requireUser(userId);
      return transaction(() => {
        const hash = createHash("sha256")
            .update(JSON.stringify(input))
            .digest("hex"),
          op = input.operation;
        const existing = db
          .prepare(
            "SELECT revision,request_hash,assessment_id FROM interests_operations WHERE user_id=? AND request_key=?",
          )
          .get(userId, input.requestKey) as
          | {
              revision: number;
              request_hash: string;
              assessment_id: string;
            }
          | undefined;
        if (existing) {
          if (existing.request_hash !== hash)
            throw new DomainError("请求标识用于不同内容", 409);
          return { revision: existing.revision, id: existing.assessment_id };
        }
        if (revision(userId) !== input.revision)
          throw new DomainError(
            "兴趣资料已被其他页面更新，请重新加载并核对草稿",
            409,
          );
        const row = db
          .prepare(
            "SELECT * FROM interests_assessments WHERE user_id=? AND id=?",
          )
          .get(userId, op.id) as Row | undefined;
        const at = clock().toISOString(),
          next = input.revision + 1;
        if (op.kind === "save") {
          if (
            !row &&
            Number(
              db
                .prepare(
                  "SELECT COUNT(*) AS n FROM interests_assessments WHERE user_id=?",
                )
                .get(userId)!.n,
            ) >= 100
          )
            throw new DomainError("最多100份兴趣档案", 413);
          if (row && row.version >= 100)
            throw new DomainError(
              "每份档案最多100个兴趣输入版本，请建立新复测",
              413,
            );
          const version = (row?.version ?? 0) + 1;
          if (!row)
            db.prepare(
              "INSERT INTO interests_assessments VALUES(?,?,1,'draft',1,?,?)",
            ).run(op.id, userId, at, at);
          else
            db.prepare(
              "UPDATE interests_assessments SET status='draft',version=?,updated_at=? WHERE user_id=? AND id=?",
            ).run(version, at, userId, op.id);
          db.prepare("INSERT INTO interests_versions VALUES(?,?,?,?,?,?)").run(
            userId,
            op.id,
            version,
            JSON.stringify(op.answers),
            JSON.stringify({
              analysis: analyzeInterests(op.answers, at),
              catalog: interestCatalog,
            }),
            at,
          );
        } else {
          if (!row) throw new DomainError("兴趣档案不存在", 404);
          if (op.kind === "confirm") {
            if (row.status !== "draft")
              throw new DomainError("请先保存为草稿再确认");
            db.prepare(
              "UPDATE interests_assessments SET status='superseded',updated_at=? WHERE user_id=? AND status='confirmed'",
            ).run(at, userId);
            db.prepare(
              "UPDATE interests_assessments SET status='confirmed',updated_at=? WHERE user_id=? AND id=?",
            ).run(at, userId, op.id);
          } else if (op.kind === "withdraw")
            db.prepare(
              "UPDATE interests_assessments SET status='withdrawn',updated_at=? WHERE user_id=? AND id=?",
            ).run(at, userId, op.id);
        }
        db.prepare(
          "INSERT INTO interests_operations VALUES(?,?,?,?,?,?,?)",
        ).run(userId, next, input.requestKey, hash, op.id, op.kind, at);
        return { revision: next, id: op.id };
      });
    },
  };
}
