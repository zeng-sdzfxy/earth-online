import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
// Personal server-side records only. This module has no delivery or network port.
export function createFeedback(
  db: DatabaseSync,
  dependencies: { requireUser: (id: string) => unknown; clock: () => Date },
) {
  const { requireUser, clock } = dependencies;
  return {
    create(userId: string, type: string, content: string) {
      requireUser(userId);
      if (!["suggestion", "bug"].includes(type))
        throw new DomainError("反馈类型无效");
      const value = content.trim();
      if (value.length < 3 || value.length > 2000)
        throw new DomainError("反馈内容须为 3–2000 字");
      db.prepare(
        "INSERT INTO feedback(id,user_id,type,content,created_at) VALUES(?,?,?,?,?)",
      ).run(randomUUID(), userId, type, value, clock().toISOString());
    },
  };
}
