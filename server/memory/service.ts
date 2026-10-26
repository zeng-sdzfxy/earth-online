import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { MemoryItem, MemoryPurpose } from "../../src/memory/contracts.ts";
import { DomainError } from "../domain/error.ts";

const content = z.string().trim().min(1).max(1000);
export const memoryInput = z
  .object({
    content,
    kind: z.enum(["manual", "user_statement", "inference"]).default("manual"),
    sensitive: z.boolean().default(false),
    sourceMessageId: z.string().uuid().optional(),
  })
  .strict();
export const memoryUpdate = z
  .object({
    revision: z.number().int().positive(),
    action: z.enum(["confirm", "correct", "disable"]),
    content: content.optional(),
    purposes: z
      .array(z.enum(["dialogue", "assessment", "tasks", "weakness"]))
      .min(1)
      .max(4)
      .optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    sensitive: z.boolean().optional(),
  })
  .strict();
type Row = Omit<MemoryItem, "sensitive" | "purposes"> & {
  sensitive: number;
  purposes: string;
};

export function createMemories(
  db: DatabaseSync,
  options: {
    clock: () => Date;
    requireUser: (id: string) => unknown;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const { clock, requireUser, transaction } = options;
  const stamp = () => clock().toISOString();
  const project = (row: Row): MemoryItem => ({
    ...row,
    sensitive: !!row.sensitive,
    purposes: JSON.parse(row.purposes),
    status:
      row.expires_at && Date.parse(row.expires_at) <= clock().getTime()
        ? "expired"
        : row.status,
  });
  function read(userId: string, id: string) {
    requireUser(userId);
    const row = db
      .prepare("SELECT * FROM memory_items WHERE user_id=? AND id=?")
      .get(userId, id) as (Row & { user_id: string }) | undefined;
    if (!row) throw new DomainError("记忆不存在", 404);
    const { user_id: _owner, ...safe } = row;
    return project(safe);
  }
  function bump(userId: string) {
    db.prepare(
      "INSERT INTO memory_context(user_id,generation) VALUES(?,1) ON CONFLICT(user_id) DO UPDATE SET generation=generation+1",
    ).run(userId);
  }
  function list(userId: string) {
    requireUser(userId);
    return (
      db
        .prepare(
          "SELECT id FROM memory_items WHERE user_id=? ORDER BY created_at DESC,rowid DESC",
        )
        .all(userId) as { id: string }[]
    ).map((row) => read(userId, row.id));
  }
  function context(userId: string, purpose: MemoryPurpose) {
    return list(userId).filter(
      (item) => item.status === "confirmed" && item.purposes.includes(purpose),
    );
  }
  function token(userId: string) {
    requireUser(userId);
    const generation =
      db
        .prepare("SELECT generation FROM memory_context WHERE user_id=?")
        .get(userId)?.generation ?? 0;
    return JSON.stringify([
      generation,
      ...list(userId)
        .filter((item) => item.status === "confirmed")
        .map((item) => [item.id, item.revision]),
    ]);
  }
  return {
    list,
    context,
    token,
    claimSuggestion(userId: string) {
      requireUser(userId);
      return transaction(() => {
        const day = stamp().slice(0, 10);
        db.prepare(
          "INSERT INTO memory_context(user_id) VALUES(?) ON CONFLICT(user_id) DO NOTHING",
        ).run(userId);
        const row = db
          .prepare(
            "SELECT suggestion_day,suggestion_count FROM memory_context WHERE user_id=?",
          )
          .get(userId)!;
        const count =
          row.suggestion_day === day ? Number(row.suggestion_count) : 0;
        if (count >= 3) return false;
        db.prepare(
          "UPDATE memory_context SET suggestion_day=?,suggestion_count=? WHERE user_id=?",
        ).run(day, count + 1, userId);
        return true;
      });
    },
    source(userId: string, id: string) {
      const item = read(userId, id);
      if (!item.source_message_id)
        throw new DomainError(
          item.kind === "manual"
            ? "此记忆为手动输入"
            : "原始对话已删除或不可用，记忆内容和授权仍保留",
          404,
        );
      const row = db
        .prepare(
          "SELECT content,created_at FROM system_messages WHERE user_id=? AND id=?",
        )
        .get(userId, item.source_message_id);
      if (!row) throw new DomainError("原始消息不可用", 404);
      return row;
    },
    add(userId: string, input: unknown) {
      requireUser(userId);
      const value = memoryInput.parse(input);
      if (value.kind !== "manual" && !value.sourceMessageId) {
        // Manually entered hypotheses are still explicitly marked as hypotheses.
        if (value.kind === "user_statement")
          throw new DomainError("用户陈述需要原始消息来源");
      }
      if (value.sourceMessageId) {
        const source = db
          .prepare("SELECT role FROM system_messages WHERE user_id=? AND id=?")
          .get(userId, value.sourceMessageId);
        if (!source || source.role !== "user")
          throw new DomainError("请选择自己的宿主消息作为来源");
        const duplicate = db
          .prepare(
            "SELECT id FROM memory_items WHERE user_id=? AND source_message_id=? AND content=?",
          )
          .get(userId, value.sourceMessageId, value.content);
        if (duplicate) return read(userId, String(duplicate.id));
      }
      if (list(userId).length >= 100)
        throw new DomainError("最多保留100条记忆，请先整理候选", 429);
      const id = randomUUID(),
        now = stamp(),
        expiry = new Date(clock().getTime() + 90 * 86400000).toISOString();
      db.prepare(
        "INSERT INTO memory_items(id,user_id,content,kind,sensitive,status,purposes,source_message_id,created_at,updated_at,expires_at,confirmed_at,revision) VALUES(?,?,?,?,?,'pending','[]',?,?,?,?,NULL,1)",
      ).run(
        id,
        userId,
        value.content,
        value.kind,
        Number(value.sensitive),
        value.sourceMessageId ?? null,
        now,
        now,
        expiry,
      );
      return read(userId, id);
    },
    update(userId: string, id: string, input: unknown) {
      const value = memoryUpdate.parse(input);
      return transaction(() => {
        const item = read(userId, id);
        if (item.revision !== value.revision)
          throw new DomainError("记忆已变化，请刷新后重试", 409);
        if (value.action === "confirm") {
          if (
            !value.purposes ||
            new Set(value.purposes).size !== value.purposes.length
          )
            throw new DomainError("请明确选择用途");
          const expiry =
            value.expiresAt === undefined ? item.expires_at : value.expiresAt;
          if (expiry && Date.parse(expiry) <= clock().getTime())
            throw new DomainError("有效期必须晚于当前时间");
          if (
            list(userId).filter((i) => i.status === "confirmed").length >= 40 &&
            item.status !== "confirmed"
          )
            throw new DomainError("最多40条生效记忆，请先停用部分记忆", 429);
          db.prepare(
            "UPDATE memory_items SET status='confirmed',purposes=?,expires_at=?,confirmed_at=?,updated_at=?,revision=revision+1 WHERE user_id=? AND id=?",
          ).run(
            JSON.stringify(value.purposes),
            expiry,
            stamp(),
            stamp(),
            userId,
            id,
          );
        } else if (value.action === "correct") {
          if (!value.content) throw new DomainError("请填写纠正内容");
          db.prepare(
            "UPDATE memory_items SET content=?,sensitive=?,status='pending',purposes='[]',confirmed_at=NULL,updated_at=?,revision=revision+1 WHERE user_id=? AND id=?",
          ).run(
            value.content,
            Number(value.sensitive ?? item.sensitive),
            stamp(),
            userId,
            id,
          );
        } else {
          db.prepare(
            "UPDATE memory_items SET status='disabled',purposes='[]',confirmed_at=NULL,updated_at=?,revision=revision+1 WHERE user_id=? AND id=?",
          ).run(stamp(), userId, id);
        }
        bump(userId);
        return read(userId, id);
      });
    },
    remove(userId: string, id: string, revision: number) {
      z.number().int().positive().parse(revision);
      transaction(() => {
        const item = read(userId, id);
        if (item.revision !== revision)
          throw new DomainError("记忆已变化，请刷新后重试", 409);
        db.prepare("DELETE FROM memory_items WHERE user_id=? AND id=?").run(
          userId,
          id,
        );
        bump(userId);
      });
    },
    prompt(userId: string, purpose: MemoryPurpose) {
      const current = token(userId);
      const state = db
        .prepare(
          "SELECT fingerprint,cutoff FROM memory_context WHERE user_id=?",
        )
        .get(userId);
      let cutoff = Number(state?.cutoff ?? 0);
      if (
        state?.fingerprint !== current &&
        ((state?.fingerprint && state.fingerprint !== "[0]") ||
          current !== "[0]")
      ) {
        cutoff = Number(
          db
            .prepare(
              "SELECT COALESCE(MAX(rowid),0) n FROM system_messages WHERE user_id=?",
            )
            .get(userId)?.n,
        );
        db.prepare(
          "INSERT INTO memory_context(user_id,fingerprint,cutoff) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET fingerprint=excluded.fingerprint,cutoff=excluded.cutoff",
        ).run(userId, current, cutoff);
      }
      return {
        token: current,
        memories: context(userId, purpose).map((item) => ({
          id: item.id,
          content: item.content,
          kind: item.kind,
          confirmedByUser: true,
          sourceMessageId: item.source_message_id,
          expiresAt: item.expires_at,
          sensitive: item.sensitive,
        })),
        recentMessages: db
          .prepare(
            "SELECT id,role,content,created_at FROM system_messages WHERE user_id=? AND rowid>? AND rowid IN (SELECT m.rowid FROM system_messages m LEFT JOIN conversation_message_meta x ON x.message_id=m.id WHERE m.user_id=? AND COALESCE(x.source,'legacy') NOT IN ('pet-user','pet-ai') AND COALESCE(x.generation,0)=COALESCE((SELECT generation FROM conversation_preferences WHERE user_id=?),0)) ORDER BY rowid DESC LIMIT 12",
          )
          .all(userId, cutoff, userId, userId)
          .reverse(),
      };
    },
    assertCurrent(userId: string, expected: string) {
      if (token(userId) !== expected)
        throw new DomainError("记忆授权或有效期已变化，请重新请求", 409);
    },
  };
}
