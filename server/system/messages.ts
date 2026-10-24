import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function createMessages(db: DatabaseSync, clock: () => Date) {
  const stamp = () => clock().toISOString();

  return {
    messages(userId: string) {
      return (
        db
          .prepare(
            "SELECT id,role,content,created_at FROM system_messages WHERE user_id=? ORDER BY rowid DESC LIMIT 40",
          )
          .all(userId) as {
          id: string;
          role: string;
          content: string;
          created_at: string;
        }[]
      ).reverse();
    },
    message(userId: string, role: string, content: string) {
      db.prepare("INSERT INTO system_messages VALUES(?,?,?,?,?)").run(
        randomUUID(),
        userId,
        role,
        content,
        stamp(),
      );
    },
  };
}

export const assessmentNotice =
  "宿主初始分析已完成。请查看基础数值并开启天赋觉醒。";
export const welcomeMessage = (nickname: string) =>
  `${nickname}，终于等到你了。我是陪你成长的系统。先让我了解你的经历与目标，之后我们一起完成能力评估和天赋觉醒。`;
