import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
export const personalities = {
  companion: {
    name: "温和陪伴",
    instruction: "温和陪伴：耐心、友善、有分寸地陪伴，鼓励具体行动。",
  },
  rational: {
    name: "简洁理性",
    instruction:
      "简洁理性：直接给出结论、依据和小步骤，区分事实与不确定性，减少修饰。",
  },
  coach: {
    name: "严格督促",
    instruction:
      "严格督促：清楚指出目标和行动差距，提出可行检查点；不得羞辱、威胁、操控或代替用户决定。",
  },
};
export const preferenceInput = z
  .object({
    revision: z.number().int().positive(),
    personality: z.enum(["companion", "rational", "coach"]),
  })
  .strict();
export const archiveInput = z
  .object({
    revision: z.number().int().positive(),
    requestKey: z.string().uuid(),
  })
  .strict();
const deletionBase = {
  revision: z.number().int().positive(),
  requestKey: z.string().uuid(),
};
export const deleteArchivesInput = z.union([
  z.object({ ...deletionBase, all: z.literal(true) }).strict(),
  z
    .object({
      ...deletionBase,
      archiveIds: z
        .array(z.string().uuid())
        .min(1)
        .max(2000)
        .refine((ids) => new Set(ids).size === ids.length, "归档编号不能重复"),
    })
    .strict(),
]);
export function createConversations(
  db: DatabaseSync,
  options: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const { requireUser, clock, transaction } = options;
  type DeleteResult = {
    deletedArchives: number;
    deletedMessages: number;
    preferences: ReturnType<typeof preferences>;
  };
  // Retries in this process are idempotent. After a restart the stale revision
  // rejects a replay, so an old "delete all" can never remove new archives.
  const deletions = new Map<
    string,
    { scope: string; at: number; result: DeleteResult }
  >();
  function preferences(id: string) {
    requireUser(id);
    const row = db
      .prepare(
        "SELECT generation,personality,revision FROM conversation_preferences WHERE user_id=?",
      )
      .get(id) as
      | {
          generation: number;
          personality: keyof typeof personalities;
          revision: number;
        }
      | undefined;
    return (
      row ?? { generation: 0, personality: "companion" as const, revision: 1 }
    );
  }
  function assertCurrent(
    id: string,
    expected: { revision: number; generation: number },
  ) {
    const p = preferences(id);
    if (
      p.revision !== expected.revision ||
      p.generation !== expected.generation
    )
      throw new DomainError("对话或语气已变化，请在当前对话重新请求", 409);
  }
  function put(id: string, p: ReturnType<typeof preferences>) {
    db.prepare(
      "INSERT INTO conversation_preferences(user_id,generation,personality,revision) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET generation=excluded.generation,personality=excluded.personality,revision=excluded.revision",
    ).run(id, p.generation, p.personality, p.revision);
  }
  return {
    preferences,
    assertCurrent,
    change(id: string, input: z.infer<typeof preferenceInput>) {
      const v = preferenceInput.parse(input);
      return transaction(() => {
        const p = preferences(id);
        if (v.revision !== p.revision)
          throw new DomainError("对话设置已变化，请刷新", 409);
        const next = {
          ...p,
          personality: v.personality,
          revision: p.revision + 1,
        };
        put(id, next);
        return next;
      });
    },
    archive(id: string, input: z.infer<typeof archiveInput>) {
      const v = archiveInput.parse(input);
      return transaction(() => {
        const p = preferences(id);
        const previous = db
          .prepare(
            "SELECT result_json,base_revision FROM conversation_archives WHERE user_id=? AND request_key=?",
          )
          .get(id, v.requestKey);
        if (previous) {
          if (previous.base_revision !== v.revision)
            throw new DomainError("请求标识范围冲突", 409);
          const saved = JSON.parse(String(previous.result_json));
          if (saved.deleted)
            throw new DomainError("该归档已删除，不能重复归档旧对话", 410);
          return saved as typeof p;
        }
        if (p.revision !== v.revision)
          throw new DomainError("对话已变化，请刷新", 409);
        const next = {
          ...p,
          generation: p.generation + 1,
          revision: p.revision + 1,
        };
        db.prepare(
          "INSERT INTO conversation_archives(id,user_id,generation,request_key,base_revision,result_json,created_at) VALUES(?,?,?,?,?,?,?)",
        ).run(
          randomUUID(),
          id,
          p.generation,
          v.requestKey,
          p.revision,
          JSON.stringify(next),
          clock().toISOString(),
        );
        put(id, next);
        return next;
      });
    },
    archives(id: string, before = Number.MAX_SAFE_INTEGER) {
      requireUser(id);
      z.number().int().nonnegative().parse(before);
      return db
        .prepare(
          "SELECT id,generation,created_at FROM conversation_archives WHERE user_id=? AND generation<? AND COALESCE(json_extract(result_json,'$.deleted'),0)=0 ORDER BY generation DESC LIMIT 100",
        )
        .all(id, before);
    },
    deleteArchives(
      id: string,
      input: z.infer<typeof deleteArchivesInput>,
    ): DeleteResult {
      const v = deleteArchivesInput.parse(input);
      requireUser(id);
      const now = clock().getTime();
      for (const [key, item] of deletions)
        if (now - item.at > 10 * 60_000) deletions.delete(key);
      const key = `${id}:${v.requestKey}`;
      const scope = JSON.stringify({
        revision: v.revision,
        ...("all" in v
          ? { all: true }
          : { archiveIds: [...v.archiveIds].sort() }),
      });
      const prior = deletions.get(key);
      if (prior) {
        if (prior.scope !== scope)
          throw new DomainError("请求标识范围冲突", 409);
        return prior.result;
      }
      const result = transaction(() => {
        const p = preferences(id);
        if (v.revision !== p.revision)
          throw new DomainError("对话已变化，请刷新后重新确认删除范围", 409);
        const archived = db
          .prepare(
            "SELECT id,generation FROM conversation_archives WHERE user_id=? AND generation<? AND COALESCE(json_extract(result_json,'$.deleted'),0)=0",
          )
          .all(id, p.generation) as { id: string; generation: number }[];
        const ids = "archiveIds" in v ? new Set(v.archiveIds) : null;
        const selected = ids ? archived.filter((a) => ids.has(a.id)) : archived;
        if (ids && selected.length !== ids.size)
          throw new DomainError("部分归档不存在或已删除，请刷新后重试", 409);
        const next = { ...p, revision: p.revision + 1 };
        let deletedMessages = 0;
        for (const archive of selected) {
          const messages = db
            .prepare(
              "SELECT m.id FROM system_messages m LEFT JOIN conversation_message_meta x ON x.message_id=m.id WHERE m.user_id=? AND COALESCE(x.generation,0)=?",
            )
            .all(id, archive.generation) as { id: string }[];
          for (const message of messages) {
            // Memory text, consent, purposes and expiry remain independent.
            db.prepare(
              "UPDATE memory_items SET source_message_id=NULL,revision=revision+1,updated_at=? WHERE user_id=? AND source_message_id=?",
            ).run(clock().toISOString(), id, message.id);
            db.prepare(
              "DELETE FROM conversation_message_meta WHERE user_id=? AND message_id=?",
            ).run(id, message.id);
            deletedMessages += Number(
              db
                .prepare("DELETE FROM system_messages WHERE user_id=? AND id=?")
                .run(id, message.id).changes,
            );
          }
          // Keep the request-key tombstone without message content: retrying
          // an old archive action must not make a deleted session reappear.
          db.prepare(
            "UPDATE conversation_archives SET result_json=? WHERE user_id=? AND id=?",
          ).run(
            JSON.stringify({
              deleted: true,
              generation: archive.generation,
              revision: next.revision,
            }),
            id,
            archive.id,
          );
        }
        put(id, next);
        return {
          deletedArchives: selected.length,
          deletedMessages,
          preferences: next,
        };
      });
      if (deletions.size >= 512)
        deletions.delete(deletions.keys().next().value!);
      deletions.set(key, { scope, at: now, result });
      return result;
    },
    history(id: string, generation: number, before = Number.MAX_SAFE_INTEGER) {
      const p = preferences(id);
      z.number().int().min(0).max(p.generation).parse(generation);
      if (
        db
          .prepare(
            "SELECT 1 FROM conversation_archives WHERE user_id=? AND generation=? AND json_extract(result_json,'$.deleted')=1",
          )
          .get(id, generation)
      )
        throw new DomainError("该归档对话已删除", 410);
      z.number().int().positive().parse(before);
      const rows = db
        .prepare(
          "SELECT m.rowid cursor,m.id,m.role,m.content,m.created_at,COALESCE(x.personality,'legacy') personality,COALESCE(x.personality_version,0) personality_version,COALESCE(x.source,'legacy') source FROM system_messages m LEFT JOIN conversation_message_meta x ON x.message_id=m.id WHERE m.user_id=? AND COALESCE(x.generation,0)=? AND m.rowid<? ORDER BY m.rowid DESC LIMIT 101",
        )
        .all(id, generation, before);
      const more = rows.length > 100;
      return {
        items: rows.slice(0, 100).reverse(),
        nextCursor: more ? Number(rows[99].cursor) : null,
      };
    },
  };
}
