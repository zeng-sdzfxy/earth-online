import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type {
  DecisionDetail,
  DecisionInput,
  DecisionResult,
  DecisionSummary,
  DecisionVersion,
} from "../../src/decision/contracts.ts";
import { DomainError } from "../domain/error.ts";
type Row = {
  id: string;
  decision_id: string;
  version: number;
  request_key: string;
  input_json: string;
  result_json: string;
  model: string;
  created_at: string;
};
export function createDecisions(
  db: DatabaseSync,
  options: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const { requireUser, clock, transaction } = options;
  const project = (row: Row): DecisionVersion => ({
    id: row.id,
    decisionId: row.decision_id,
    version: row.version,
    requestKey: row.request_key,
    input: JSON.parse(row.input_json),
    result: JSON.parse(row.result_json),
    model: row.model,
    createdAt: row.created_at,
  });
  function findRequest(userId: string, key: string) {
    requireUser(userId);
    const row = db
      .prepare(
        "SELECT * FROM decision_versions WHERE user_id=? AND request_key=?",
      )
      .get(userId, key) as Row | undefined;
    return row ? project(row) : null;
  }
  function detail(userId: string, id: string): DecisionDetail {
    requireUser(userId);
    const rows = db
      .prepare(
        "SELECT * FROM decision_versions WHERE user_id=? AND decision_id=? ORDER BY version DESC",
      )
      .all(userId, id) as Row[];
    if (!rows.length) throw new DomainError("决策记录不存在", 404);
    return { decisionId: id, versions: rows.map(project) };
  }
  function countToday(userId: string) {
    requireUser(userId);
    return Number(
      db
        .prepare(
          "SELECT COUNT(*) n FROM decision_versions WHERE user_id=? AND substr(created_at,1,10)=?",
        )
        .get(userId, clock().toISOString().slice(0, 10))?.n,
    );
  }
  return {
    findRequest,
    detail,
    countToday,
    list(userId: string): DecisionSummary[] {
      requireUser(userId);
      return (
        db
          .prepare(
            "SELECT v.* FROM decision_versions v WHERE v.user_id=? AND v.version=(SELECT MAX(v2.version) FROM decision_versions v2 WHERE v2.decision_id=v.decision_id AND v2.user_id=v.user_id) ORDER BY v.created_at DESC,v.rowid DESC LIMIT 100",
          )
          .all(userId) as Row[]
      ).map((row) => ({
        id: row.decision_id,
        question: JSON.parse(row.input_json).question,
        version: row.version,
        createdAt: row.created_at,
      }));
    },
    save(
      userId: string,
      request: {
        input: DecisionInput;
        result: DecisionResult;
        requestKey: string;
        model: string;
        decisionId?: string;
        baseVersion?: number;
      },
    ): DecisionVersion {
      requireUser(userId);
      return transaction(() => {
        const existing = findRequest(userId, request.requestKey);
        if (existing) {
          if (
            JSON.stringify(existing.input) !== JSON.stringify(request.input) ||
            (!request.decisionId && existing.version !== 1) ||
            existing.decisionId !==
              (request.decisionId ?? existing.decisionId) ||
            (request.baseVersion !== undefined &&
              existing.version !== request.baseVersion + 1)
          )
            throw new DomainError("请求标识已用于其他分析", 409);
          return existing;
        }
        const latest = request.decisionId
          ? detail(userId, request.decisionId).versions[0]
          : null;
        if (latest && latest.version !== request.baseVersion)
          throw new DomainError("版本已变化，请加载最新分析后重试", 409);
        if (countToday(userId) >= 10)
          throw new DomainError("今日分析已达10次上限（UTC日）", 429);
        const decisionId = request.decisionId ?? randomUUID(),
          id = randomUUID(),
          version = (latest?.version ?? 0) + 1,
          now = clock().toISOString();
        if (!latest)
          db.prepare(
            "INSERT INTO decision_cases(id,user_id,created_at) VALUES(?,?,?)",
          ).run(decisionId, userId, now);
        db.prepare(
          "INSERT INTO decision_versions(id,user_id,decision_id,version,request_key,input_json,result_json,model,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
        ).run(
          id,
          userId,
          decisionId,
          version,
          request.requestKey,
          JSON.stringify(request.input),
          JSON.stringify(request.result),
          request.model,
          now,
        );
        return findRequest(userId, request.requestKey)!;
      });
    },
  };
}
