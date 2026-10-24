import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type {
  WeaknessScan,
  ScanSnapshot,
  ScanResult,
  ScanProposal,
} from "../../src/weakness/contracts.ts";
import type { QuestDraft } from "../../src/system/contracts.ts";
import { DomainError } from "../domain/error.ts";
import { captureSnapshot } from "./snapshot.ts";
export function createWeaknesses(
  db: DatabaseSync,
  options: {
    requireUser: (id: string) => { id: string; timezone: string };
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const { requireUser, clock, transaction } = options;
  const stamp = () => clock().toISOString();
  function proposal(userId: string, id: string) {
    requireUser(userId);
    const r = db
      .prepare("SELECT * FROM weakness_proposals WHERE user_id=? AND id=?")
      .get(userId, id) as any;
    if (!r) throw new DomainError("候选调整不存在", 404);
    return {
      id: r.id,
      scanId: r.scan_id,
      findingId: r.finding_id,
      tasks: JSON.parse(r.tasks_json),
      status: r.status,
      revision: r.revision,
      createdAt: r.created_at,
    } as ScanProposal;
  }
  function detail(userId: string, id: string): WeaknessScan {
    requireUser(userId);
    const r = db
      .prepare("SELECT * FROM weakness_scans WHERE user_id=? AND id=?")
      .get(userId, id) as any;
    if (!r) throw new DomainError("扫描不存在", 404);
    return {
      id: r.id,
      requestKey: r.request_key,
      snapshot: JSON.parse(r.snapshot_json),
      result: JSON.parse(r.result_json),
      memoryToken: r.memory_token,
      createdAt: r.created_at,
      feedback: (
        db
          .prepare(
            "SELECT finding_id,state,revision FROM weakness_feedback WHERE user_id=? AND scan_id=?",
          )
          .all(userId, id) as any[]
      ).map((x) => ({
        findingId: x.finding_id,
        state: x.state,
        revision: x.revision,
      })),
      proposals: (
        db
          .prepare(
            "SELECT id FROM weakness_proposals WHERE user_id=? AND scan_id=? ORDER BY rowid DESC",
          )
          .all(userId, id) as any[]
      ).map((x) => proposal(userId, x.id)),
    };
  }
  function finding(userId: string, scanId: string, findingId: string) {
    const scan = detail(userId, scanId),
      item = scan.result.findings.find((f) => f.id === findingId);
    if (!item) throw new DomainError("观察不存在", 404);
    return { scan, item };
  }
  function feedback(userId: string, scanId: string, findingId: string) {
    finding(userId, scanId, findingId);
    return db
      .prepare(
        "SELECT state,revision FROM weakness_feedback WHERE user_id=? AND scan_id=? AND finding_id=?",
      )
      .get(userId, scanId, findingId) as
      { state: string; revision: number } | undefined;
  }
  function putFeedback(
    userId: string,
    scanId: string,
    findingId: string,
    state: string,
    revision: number,
  ) {
    const current = feedback(userId, scanId, findingId);
    if ((current?.revision ?? 0) !== revision)
      throw new DomainError("建议状态已变化，请刷新", 409);
    db.prepare(
      "INSERT INTO weakness_feedback(user_id,scan_id,finding_id,state,revision,updated_at) VALUES(?,?,?,?,1,?) ON CONFLICT(user_id,scan_id,finding_id) DO UPDATE SET state=excluded.state,revision=weakness_feedback.revision+1,updated_at=excluded.updated_at",
    ).run(userId, scanId, findingId, state, stamp());
  }
  function count(userId: string, kind: "scan" | "proposal") {
    requireUser(userId);
    const table = kind === "scan" ? "weakness_scans" : "weakness_proposals";
    return Number(
      db
        .prepare(
          `SELECT COUNT(*) n FROM ${table} WHERE user_id=? AND substr(created_at,1,10)=?`,
        )
        .get(userId, stamp().slice(0, 10))?.n,
    );
  }
  return {
    detail,
    proposal,
    finding,
    feedback,
    count,
    capture(userId: string, days: number, useMemory: boolean, memory: any[]) {
      return captureSnapshot(
        db,
        requireUser(userId),
        clock(),
        days,
        useMemory,
        memory,
      );
    },
    list(userId: string) {
      requireUser(userId);
      return (
        db
          .prepare(
            "SELECT id,created_at,snapshot_json,result_json FROM weakness_scans WHERE user_id=? ORDER BY rowid DESC LIMIT 50",
          )
          .all(userId) as any[]
      ).map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        days: JSON.parse(r.snapshot_json).days,
        summary: JSON.parse(r.result_json).summary,
      }));
    },
    findRequest(userId: string, key: string) {
      requireUser(userId);
      const r = db
        .prepare(
          "SELECT id FROM weakness_scans WHERE user_id=? AND request_key=?",
        )
        .get(userId, key);
      return r ? detail(userId, String(r.id)) : null;
    },
    save(
      userId: string,
      input: {
        requestKey: string;
        snapshot: ScanSnapshot;
        result: ScanResult;
        memoryToken: string | null;
      },
    ) {
      requireUser(userId);
      return transaction(() => {
        const duplicate = db
          .prepare(
            "SELECT id FROM weakness_scans WHERE user_id=? AND request_key=?",
          )
          .get(userId, input.requestKey);
        if (duplicate) {
          const cached = detail(userId, String(duplicate.id));
          if (
            cached.snapshot.days !== input.snapshot.days ||
            cached.snapshot.useMemory !== input.snapshot.useMemory
          )
            throw new DomainError("请求标识已用于其他扫描", 409);
          return cached;
        }
        if (count(userId, "scan") >= 5)
          throw new DomainError("每日最多保存5次扫描（UTC日）", 429);
        const id = randomUUID();
        db.prepare(
          "INSERT INTO weakness_scans(id,user_id,request_key,snapshot_json,result_json,memory_token,created_at) VALUES(?,?,?,?,?,?,?)",
        ).run(
          id,
          userId,
          input.requestKey,
          JSON.stringify(input.snapshot),
          JSON.stringify(input.result),
          input.memoryToken,
          stamp(),
        );
        return detail(userId, id);
      });
    },
    findProposalRequest(userId: string, key: string) {
      requireUser(userId);
      const r = db
        .prepare(
          "SELECT id FROM weakness_proposals WHERE user_id=? AND request_key=?",
        )
        .get(userId, key);
      return r ? proposal(userId, String(r.id)) : null;
    },
    saveProposal(
      userId: string,
      input: {
        scanId: string;
        findingId: string;
        revision: number;
        requestKey: string;
        tasks: QuestDraft[];
        target: string;
      },
    ) {
      return transaction(() => {
        finding(userId, input.scanId, input.findingId);
        const duplicate = db
          .prepare(
            "SELECT id FROM weakness_proposals WHERE user_id=? AND request_key=?",
          )
          .get(userId, input.requestKey);
        if (duplicate) {
          const cached = proposal(userId, String(duplicate.id));
          if (
            cached.scanId !== input.scanId ||
            cached.findingId !== input.findingId
          )
            throw new DomainError("请求标识已用于其他候选", 409);
          return cached;
        }
        if (count(userId, "proposal") >= 5)
          throw new DomainError("每日最多保存5个候选（UTC日）", 429);
        const pending = db
          .prepare(
            "SELECT id FROM weakness_proposals WHERE user_id=? AND scan_id=? AND finding_id=? AND status='pending'",
          )
          .get(userId, input.scanId, input.findingId);
        if (pending) throw new DomainError("请先批准或拒绝已有候选", 409);
        putFeedback(
          userId,
          input.scanId,
          input.findingId,
          "accepted",
          input.revision,
        );
        const id = randomUUID();
        db.prepare(
          "INSERT INTO weakness_proposals(id,user_id,scan_id,finding_id,request_key,tasks_json,target_json,status,revision,created_at) VALUES(?,?,?,?,?,?,?,'pending',1,?)",
        ).run(
          id,
          userId,
          input.scanId,
          input.findingId,
          input.requestKey,
          JSON.stringify(input.tasks),
          input.target,
          stamp(),
        );
        return proposal(userId, id);
      });
    },
    rejectFinding(
      userId: string,
      scanId: string,
      findingId: string,
      revision: number,
    ) {
      transaction(() => {
        putFeedback(userId, scanId, findingId, "rejected", revision);
        db.prepare(
          "UPDATE weakness_proposals SET status='rejected',revision=revision+1 WHERE user_id=? AND scan_id=? AND finding_id=? AND status='pending'",
        ).run(userId, scanId, findingId);
      });
      return detail(userId, scanId);
    },
    decide(
      userId: string,
      id: string,
      revision: number,
      approve: boolean,
      target: () => string,
      apply: (tasks: QuestDraft[]) => void,
    ) {
      return transaction(() => {
        const p = proposal(userId, id);
        if (p.status === "approved" && approve) return p;
        if (p.status !== "pending" || p.revision !== revision)
          throw new DomainError("候选状态已变化，请刷新", 409);
        if (approve) {
          const row = db
            .prepare(
              "SELECT target_json FROM weakness_proposals WHERE user_id=? AND id=?",
            )
            .get(userId, id)!;
          if (row.target_json !== target())
            throw new DomainError(
              "今日任务或主线已变化，请拒绝旧候选后重新生成",
              409,
            );
          if (feedback(userId, p.scanId, p.findingId)?.state !== "accepted")
            throw new DomainError("建议授权已变化", 409);
          apply(p.tasks);
        }
        db.prepare(
          "UPDATE weakness_proposals SET status=?,revision=revision+1 WHERE user_id=? AND id=?",
        ).run(approve ? "approved" : "rejected", userId, id);
        return proposal(userId, id);
      });
    },
  };
}
