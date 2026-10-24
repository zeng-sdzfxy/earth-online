import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
export const toolCallSchema = z.discriminatedUnion("tool", [
  z
    .object({
      tool: z.literal("growth_summary"),
      args: z
        .object({ days: z.union([z.literal(1), z.literal(7), z.literal(30)]) })
        .strict(),
    })
    .strict(),
  z
    .object({
      tool: z.literal("weakness_candidate"),
      args: z
        .object({
          scanId: z.string().uuid(),
          findingId: z.string().regex(/^finding-[1-5]$/),
          revision: z.number().int().min(0),
        })
        .strict(),
    })
    .strict(),
]);
export type ToolCall = z.infer<typeof toolCallSchema>;
export interface ToolRequest {
  id: string;
  requestKey: string;
  tool: ToolCall["tool"];
  args: ToolCall["args"];
  reason: string;
  context: any;
  status: string;
  revision: number;
  expiresAt: string;
  result: any;
  createdAt: string;
  updatedAt: string;
}
export function createToolRequests(
  db: DatabaseSync,
  options: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const runtimeId = randomUUID();
  const { requireUser, clock, transaction } = options,
    stamp = () => clock().toISOString();
  function detail(userId: string, id: string): ToolRequest {
    requireUser(userId);
    const r = db
      .prepare("SELECT * FROM tool_requests WHERE user_id=? AND id=?")
      .get(userId, id);
    if (!r) throw new DomainError("工具申请不存在", 404);
    const expired =
      ["pending", "running"].includes(String(r.status)) &&
      (String(r.expires_at) <= stamp() || r.runtime_id !== runtimeId);
    return {
      id: String(r.id),
      requestKey: String(r.request_key),
      tool: r.tool as ToolCall["tool"],
      args: JSON.parse(String(r.args_json)),
      reason: String(r.reason),
      context: JSON.parse(String(r.context_json)),
      status: expired ? "expired" : String(r.status),
      revision: Number(r.revision),
      expiresAt: String(r.expires_at),
      result: r.result_json ? JSON.parse(String(r.result_json)) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }
  function event(userId: string, id: string, name: string) {
    db.prepare(
      "INSERT INTO tool_events(id,user_id,request_id,event,created_at) VALUES(?,?,?,?,?)",
    ).run(randomUUID(), userId, id, name, stamp());
  }
  function requireRunning(userId: string, id: string) {
    const r = detail(userId, id);
    if (r.status !== "running")
      throw new DomainError("工具授权已撤回、过期或状态已变化", 409);
    return r;
  }
  return {
    detail,
    requireRunning,
    list(userId: string) {
      requireUser(userId);
      return db
        .prepare(
          "SELECT id FROM tool_requests WHERE user_id=? ORDER BY rowid DESC LIMIT 100",
        )
        .all(userId)
        .map((r) => detail(userId, String(r.id)));
    },
    events(userId: string, id: string) {
      detail(userId, id);
      return db
        .prepare(
          "SELECT event,created_at FROM tool_events WHERE user_id=? AND request_id=? ORDER BY rowid",
        )
        .all(userId, id);
    },
    find(userId: string, key: string) {
      requireUser(userId);
      const r = db
        .prepare(
          "SELECT id FROM tool_requests WHERE user_id=? AND request_key=?",
        )
        .get(userId, key);
      return r ? detail(userId, String(r.id)) : null;
    },
    propose(
      userId: string,
      input: {
        requestKey: string;
        tool: string;
        args: unknown;
        reason: string;
        context: unknown;
      },
    ) {
      requireUser(userId);
      z.string().uuid().parse(input.requestKey);
      const call = toolCallSchema.parse({ tool: input.tool, args: input.args });
      const reason = z.string().trim().min(1).max(700).parse(input.reason);
      return transaction(() => {
        const previous = db
          .prepare(
            "SELECT id FROM tool_requests WHERE user_id=? AND request_key=?",
          )
          .get(userId, input.requestKey);
        if (previous) {
          const old = detail(userId, String(previous.id));
          if (
            old.tool !== call.tool ||
            JSON.stringify(old.args) !== JSON.stringify(call.args)
          )
            throw new DomainError("请求标识范围冲突", 409);
          return old;
        }
        const id = randomUUID();
        db.prepare(
          "INSERT INTO tool_requests(id,user_id,request_key,tool,args_json,reason,context_json,runtime_id,status,revision,expires_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'pending',1,?,?,?)",
        ).run(
          id,
          userId,
          input.requestKey,
          call.tool,
          JSON.stringify(call.args),
          reason,
          JSON.stringify(input.context),
          runtimeId,
          new Date(clock().getTime() + 10 * 60 * 1000).toISOString(),
          stamp(),
          stamp(),
        );
        event(userId, id, "proposed");
        return detail(userId, id);
      });
    },
    begin(userId: string, id: string, revision: number) {
      z.number().int().positive().parse(revision);
      return transaction(() => {
        const r = detail(userId, id);
        if (r.status === "succeeded") return r;
        if (r.revision !== revision || r.status !== "pending")
          throw new DomainError("工具申请已变化、撤回或过期，请刷新", 409);
        db.prepare(
          "UPDATE tool_requests SET status='running',revision=revision+1,updated_at=? WHERE user_id=? AND id=?",
        ).run(stamp(), userId, id);
        event(userId, id, "approved");
        return detail(userId, id);
      });
    },
    complete(userId: string, id: string, work: () => unknown) {
      return transaction(() => {
        requireRunning(userId, id);
        const result = work();
        requireRunning(userId, id);
        db.prepare(
          "UPDATE tool_requests SET status='succeeded',revision=revision+1,result_json=?,updated_at=? WHERE user_id=? AND id=?",
        ).run(JSON.stringify(result), stamp(), userId, id);
        event(userId, id, "succeeded");
        return detail(userId, id);
      });
    },
    fail(userId: string, id: string) {
      return transaction(() => {
        const r = detail(userId, id);
        if (r.status !== "running") return r;
        db.prepare(
          "UPDATE tool_requests SET status='failed',revision=revision+1,updated_at=? WHERE user_id=? AND id=?",
        ).run(stamp(), userId, id);
        event(userId, id, "failed");
        return detail(userId, id);
      });
    },
    decide(
      userId: string,
      id: string,
      revision: number,
      action: "reject" | "revoke",
    ) {
      z.enum(["reject", "revoke"]).parse(action);
      return transaction(() => {
        const r = detail(userId, id);
        if (
          r.revision !== revision ||
          !(
            action === "reject" ? ["pending"] : ["pending", "running"]
          ).includes(r.status)
        )
          throw new DomainError(
            "工具状态已变化，已执行的结果不会自动撤销",
            409,
          );
        db.prepare(
          "UPDATE tool_requests SET status=?,revision=revision+1,updated_at=? WHERE user_id=? AND id=?",
        ).run(
          action === "reject" ? "rejected" : "revoked",
          stamp(),
          userId,
          id,
        );
        event(userId, id, action === "reject" ? "rejected" : "revoked");
        return detail(userId, id);
      });
    },
  };
}
