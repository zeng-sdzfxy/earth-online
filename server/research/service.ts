import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type {
  ResearchState,
  ResearchHistory,
  ResearchRecord,
  ResearchSuggestion,
} from "../../src/research/contracts.ts";
const text = (max: number) => z.string().trim().min(1).max(max);
const publicUrl = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((value) => {
    try {
      const u = new URL(value),
        h = u.hostname.toLowerCase();
      return (
        ["http:", "https:"].includes(u.protocol) &&
        !u.username &&
        !u.password &&
        h.includes(".") &&
        !h.includes(":") &&
        !/^\d+(\.\d+){3}$/.test(h) &&
        !/(^|\.)(localhost|local|internal|test|invalid)$/.test(h) &&
        !h.endsWith(".local")
      );
    } catch {
      return false;
    }
  }, "请填写不含账号密码的公开 HTTP(S) 来源链接");
const recordSchema = z
  .object({
    id: z.string().uuid(),
    topic: text(120),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((v) => {
        const d = new Date(v + "T00:00:00Z");
        return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === v;
      }, "研究日期无效"),
    sources: z
      .array(
        z
          .object({
            title: text(160),
            url: publicUrl,
            claim: text(2000),
            verification: z.enum(["unverified", "verified"]),
            basis: z.string().trim().max(2000),
          })
          .strict()
          .refine(
            (s) => s.verification !== "verified" || s.basis.length > 0,
            "标记已核验必须填写核验依据",
          ),
      )
      .min(1)
      .max(10),
    analysis: text(4000),
    scope: text(1000),
    limitations: text(2000),
  })
  .strict();
const suggestionSchema = z
  .object({
    id: z.string().uuid(),
    researchId: z.string().uuid(),
    title: text(120),
    proposal: text(4000),
    value: text(1000),
    cost: text(1000),
    risk: text(2000),
  })
  .strict();
export const researchInput = z
  .object({
    revision: z
      .number()
      .int()
      .min(0)
      .max(Number.MAX_SAFE_INTEGER - 1),
    requestKey: z.string().uuid(),
    operation: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("record"), record: recordSchema }).strict(),
      z
        .object({ kind: z.literal("suggestion"), suggestion: suggestionSchema })
        .strict(),
      z
        .object({
          kind: z.literal("decision"),
          id: z.string().uuid(),
          decision: z.enum(["pending", "accepted", "deferred", "rejected"]),
          reason: text(1000),
        })
        .strict(),
    ]),
  })
  .strict();
type Row = {
  revision: number;
  request_key: string;
  request_json: string;
  state_json: string;
  summary_json: string;
  created_at: string;
};
export function createResearch(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  function row(id: string, revision?: number) {
    return (
      revision === undefined
        ? db
            .prepare(
              "SELECT * FROM research_versions WHERE user_id=? ORDER BY revision DESC LIMIT 1",
            )
            .get(id)
        : db
            .prepare(
              "SELECT * FROM research_versions WHERE user_id=? AND revision=?",
            )
            .get(id, revision)
    ) as Row | undefined;
  }
  const state = (r: Row | undefined): ResearchState =>
    r
      ? { revision: r.revision, ...JSON.parse(r.state_json) }
      : { revision: 0, records: [], suggestions: [] };
  return {
    read(id: string): ResearchState {
      deps.requireUser(id);
      return state(row(id));
    },
    version(id: string, revision: number): ResearchState {
      deps.requireUser(id);
      if (!Number.isSafeInteger(revision) || revision < 1)
        throw new DomainError("研究版本无效");
      const r = row(id, revision);
      if (!r) throw new DomainError("研究版本不存在", 404);
      return state(r);
    },
    history(id: string): ResearchHistory[] {
      deps.requireUser(id);
      return (
        db
          .prepare(
            "SELECT revision,created_at,summary_json FROM research_versions WHERE user_id=? ORDER BY revision DESC",
          )
          .all(id) as Pick<Row, "revision" | "created_at" | "summary_json">[]
      ).map((r) => ({
        revision: r.revision,
        createdAt: r.created_at,
        ...JSON.parse(r.summary_json),
      }));
    },
    write(id: string, input: z.infer<typeof researchInput>) {
      deps.requireUser(id);
      const parsed = researchInput.safeParse(input);
      if (!parsed.success)
        throw new DomainError(
          "研究内容格式无效：" +
            parsed.error.issues
              .map((i) => i.message)
              .slice(0, 3)
              .join("；"),
        );
      const { revision, requestKey, operation: op } = parsed.data,
        requestJson = JSON.stringify({ revision, operation: op });
      return deps.transaction(() => {
        const replay = db
          .prepare(
            "SELECT * FROM research_versions WHERE user_id=? AND request_key=?",
          )
          .get(id, requestKey) as Row | undefined;
        if (replay) {
          if (replay.request_json !== requestJson)
            throw new DomainError("同一研究请求不能用于不同内容", 409);
          return { revision: replay.revision };
        }
        const current = state(row(id));
        if (current.revision !== revision)
          throw new DomainError(
            "研究档案已在其他页面更新，请重新加载后再保存；当前输入仍保留",
            409,
          );
        let summary: Omit<ResearchHistory, "revision" | "createdAt">;
        if (op.kind === "record") {
          const index = current.records.findIndex((r) => r.id === op.record.id);
          if (index < 0) {
            if (current.records.length >= 200)
              throw new DomainError("本轮最多保存 200 份研究档案");
            current.records.push(op.record);
          } else current.records[index] = op.record;
          summary = { kind: op.kind, title: op.record.topic };
        } else if (op.kind === "suggestion") {
          const s = op.suggestion;
          if (!current.records.some((r) => r.id === s.researchId))
            throw new DomainError("关联研究档案不存在", 404);
          const normalized = (v: string) =>
            v.normalize("NFKC").replace(/\s+/g, "").toLocaleLowerCase();
          const duplicate = current.suggestions.find(
            (r) => r.id !== s.id && normalized(r.title) === normalized(s.title),
          );
          if (duplicate)
            throw new DomainError(
              "已有同名建议「" + duplicate.title + "」，请查看并编辑已有建议",
              409,
            );
          const index = current.suggestions.findIndex((r) => r.id === s.id),
            old = current.suggestions[index];
          if (old && old.researchId !== s.researchId)
            throw new DomainError(
              "建议关联的研究档案不能更换，请在原档案补充来源",
            );
          const changed =
            old &&
            Object.entries(s).some(
              ([key, value]) => old[key as keyof ResearchSuggestion] !== value,
            );
          const next: ResearchSuggestion = {
            ...s,
            decision: changed ? "pending" : (old?.decision ?? "pending"),
            reason: changed
              ? "建议内容已修订，请重新评估"
              : (old?.reason ?? ""),
            development: "unplanned",
            installation: "not_installed",
          };
          if (index < 0) {
            if (current.suggestions.length >= 500)
              throw new DomainError("本轮最多保存 500 条建议");
            current.suggestions.push(next);
          } else current.suggestions[index] = next;
          summary = { kind: op.kind, title: s.title };
        } else {
          const s = current.suggestions.find((s) => s.id === op.id);
          if (!s) throw new DomainError("建议不存在", 404);
          s.decision = op.decision;
          s.reason = op.reason;
          summary = {
            kind: op.kind,
            title: s.title,
            decision: s.decision,
            reason: s.reason,
          };
        }
        const { revision: _, ...snapshot } = current;
        db.prepare(
          "INSERT INTO research_versions(user_id,revision,request_key,request_json,state_json,summary_json,created_at) VALUES(?,?,?,?,?,?,?)",
        ).run(
          id,
          revision + 1,
          requestKey,
          requestJson,
          JSON.stringify(snapshot),
          JSON.stringify(summary),
          deps.clock().toISOString(),
        );
        return { revision: revision + 1 };
      });
    },
  };
}
