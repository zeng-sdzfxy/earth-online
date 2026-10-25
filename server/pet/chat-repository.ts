import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
export function createPetChatRepository(
  db: DatabaseSync,
  requireUser: (id: string) => unknown,
) {
  const select = `SELECT m.rowid cursor,m.id,m.role,m.content,m.created_at,x.personality,x.personality_version,x.source FROM system_messages m JOIN conversation_message_meta x ON x.message_id=m.id WHERE m.user_id=? AND x.user_id=? AND x.generation=? AND x.source IN ('pet-user','pet-ai')`;
  return {
    recent(userId: string, generation: number, excludeId: string) {
      return db
        .prepare(select + " AND m.id<>? ORDER BY m.rowid DESC LIMIT 12")
        .all(userId, userId, generation, excludeId)
        .reverse()
        .map((m) => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
        }));
    },
    history(
      userId: string,
      generation: number,
      before = Number.MAX_SAFE_INTEGER,
    ) {
      requireUser(userId);
      const max = Number(
        db
          .prepare(
            "SELECT generation FROM conversation_preferences WHERE user_id=?",
          )
          .get(userId)?.generation ?? 0,
      );
      z.number().int().min(0).max(max).parse(generation);
      z.number().int().positive().parse(before);
      const rows = db
        .prepare(select + " AND m.rowid<? ORDER BY m.rowid DESC LIMIT 101")
        .all(userId, userId, generation, before);
      return {
        items: rows.slice(0, 100).reverse(),
        nextCursor: rows.length > 100 ? Number(rows[99].cursor) : null,
      };
    },
  };
}
