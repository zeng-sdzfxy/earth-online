import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function createMessages(db: DatabaseSync, clock: () => Date) {
  const stamp = () => clock().toISOString();

  return {
    messages(userId: string) {
      return db
        .prepare(
          "SELECT m.id,m.role,m.content,m.created_at,COALESCE(x.personality,'legacy') personality,COALESCE(x.personality_version,0) personality_version,COALESCE(x.source,'legacy') source FROM system_messages m LEFT JOIN conversation_message_meta x ON x.message_id=m.id WHERE m.user_id=? AND COALESCE(x.generation,0)=COALESCE((SELECT generation FROM conversation_preferences WHERE user_id=?),0) ORDER BY m.rowid DESC LIMIT 40",
        )
        .all(userId, userId)
        .reverse() as {
        id: string;
        role: string;
        content: string;
        created_at: string;
        personality: string;
        personality_version: number;
        source: string;
      }[];
    },
    message(
      userId: string,
      role: string,
      content: string,
      source = role === "user" ? "user" : "system",
    ) {
      const id = randomUUID();
      db.exec("SAVEPOINT write_system_message");
      try {
        db.prepare(
          "INSERT INTO system_messages(id,user_id,role,content,created_at) VALUES(?,?,?,?,?)",
        ).run(id, userId, role, content, stamp());
        const p = db
          .prepare(
            "SELECT generation,personality FROM conversation_preferences WHERE user_id=?",
          )
          .get(userId);
        db.prepare(
          "INSERT INTO conversation_message_meta(message_id,user_id,generation,personality,personality_version,source) VALUES(?,?,?,?,?,?)",
        ).run(
          id,
          userId,
          p?.generation ?? 0,
          p?.personality ?? "companion",
          1,
          source,
        );
        db.exec("RELEASE write_system_message");
        return id;
      } catch (e) {
        db.exec(
          "ROLLBACK TO write_system_message; RELEASE write_system_message",
        );
        throw e;
      }
    },
  };
}

export const assessmentNotice =
  "宿主初始分析已完成。请查看基础数值并开启天赋觉醒。";
export const welcomeMessage = (nickname: string) =>
  `${nickname}，终于等到你了。我是陪你成长的系统。先让我了解你的经历与目标，之后我们一起完成能力评估和天赋觉醒。`;
