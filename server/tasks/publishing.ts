import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { ATTRIBUTES, REWARDS } from "../domain/rules.ts";
import type { QuestDraft, SystemProfile } from "../../src/system/contracts.ts";
export const questPublicationSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        attribute: z
          .string()
          .refine(
            (key) => ATTRIBUTES.some((a) => a.key === key),
            "未知成长方向",
          ),
        difficulty: z.enum(["easy", "normal", "hard"]),
        minutes: z.number().int().min(5).max(120),
        rationale: z.string().min(1).max(500),
      }),
    )
    .min(1)
    .max(5),
});
interface Dependencies {
  clock: () => Date;
  today: (userId: string) => string;
  transaction: <T>(operation: () => T) => T;
  profile: (userId: string) => SystemProfile;
  message: (userId: string, role: string, content: string) => void;
}
// Owns system-task publication, snapshots and adjustment archiving.
// No model call occurs inside this transaction; completion and ledger remain separate modules.
export function createQuestPublisher(
  db: DatabaseSync,
  dependencies: Dependencies,
) {
  const { clock, today, transaction, profile, message } = dependencies;
  return (
    userId: string,
    drafts: QuestDraft[],
    day: string,
    reason: string,
    expectedGoalId?: string,
  ) =>
    transaction(() => {
      if (today(userId) !== day)
        throw new DomainError("已进入新的任务日期，请重新请求");
      const batches = db
        .prepare(
          "SELECT COUNT(*) count,COALESCE(MAX(revision),0) revision FROM quest_batches WHERE user_id=? AND local_date=?",
        )
        .get(userId, day) as { count: number; revision: number };
      if (!reason && batches.count) return;
      const current = profile(userId);
      if (
        current.routeStatus !== "approved" ||
        !current.goalId ||
        !current.answers ||
        !current.assessment
      )
        throw new DomainError("请先确认主线");
      if (expectedGoalId !== undefined && expectedGoalId !== current.goalId)
        throw new DomainError("主线已变化，请重新生成任务", 409);
      if (
        !db
          .prepare(
            "SELECT id FROM goals WHERE id=? AND user_id=? AND status='active'",
          )
          .get(current.goalId, userId)
      )
        throw new DomainError("主线目标不存在或已完成", 404);
      if (batches.count >= 5)
        throw new DomainError("今日调整次数已达上限，请明天继续", 429);
      if (reason && (reason.trim().length < 2 || reason.length > 1000))
        throw new DomainError("调整理由须为 2–1000 字");
      const parsed = questPublicationSchema.safeParse({ tasks: drafts });
      if (!parsed.success)
        throw new DomainError("系统任务数据无效，请重试", 502);
      const tasks = parsed.data.tasks;
      if (new Set(tasks.map((t) => t.title)).size !== tasks.length)
        throw new DomainError("系统返回了重复行动，请重试", 502);
      const completed = db
        .prepare(
          "SELECT t.title,t.minutes FROM tasks t JOIN completions c ON c.task_id=t.id AND c.user_id=t.user_id WHERE t.user_id=? AND t.archived=0 AND (t.origin='legacy' OR t.scheduled_date=?) AND c.reversed=0 AND c.occurrence=CASE WHEN t.type='daily' THEN ? ELSE 'once' END",
        )
        .all(userId, day, day) as { title: string; minutes: number }[];
      const remaining =
        current.answers.availableMinutes -
        completed.reduce((sum, t) => sum + t.minutes, 0) -
        Number(
          db
            .prepare(
              "SELECT COALESCE(SUM(t.minutes),0) total FROM tasks t WHERE t.user_id=? AND t.archived=0 AND t.scheduled_date=? AND t.origin IN ('event','rescheduled','personal') AND NOT EXISTS(SELECT 1 FROM completions c WHERE c.task_id=t.id AND c.reversed=0)",
            )
            .get(userId, day)!.total,
        );
      if (!Number.isSafeInteger(remaining) || remaining < 5)
        throw new DomainError("今日时间预算已完成，休息后明天继续");
      if (tasks.reduce((sum, t) => sum + t.minutes, 0) > remaining)
        throw new DomainError("系统任务超出时间预算，请重试", 502);
      if (
        tasks.some((task) =>
          completed.some((done) => done.title.trim() === task.title),
        )
      )
        throw new DomainError("模型重复了已完成行动，请重试", 502);
      if (reason)
        db.prepare(
          "UPDATE tasks SET archived=1 WHERE user_id=? AND origin='system' AND scheduled_date=? AND id NOT IN (SELECT task_id FROM completions WHERE user_id=? AND reversed=0)",
        ).run(userId, day, userId);
      const stamp = clock().toISOString();
      db.prepare("INSERT INTO quest_batches VALUES(?,?,?,?,?,?)").run(
        randomUUID(),
        userId,
        day,
        batches.revision + 1,
        reason || "daily_publish",
        stamp,
      );
      for (const task of tasks) {
        const reward = REWARDS[task.difficulty];
        const bonus =
          current.talent?.attribute === task.attribute
            ? current.talent.bonusPercent
            : 0;
        db.prepare(
          "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,rationale,minutes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ).run(
          randomUUID(),
          userId,
          current.goalId,
          task.title,
          "daily",
          task.difficulty,
          task.attribute,
          Math.round(reward.exp * (1 + bonus / 100)),
          reward.coins,
          stamp,
          "system",
          day,
          task.rationale,
          task.minutes,
        );
      }
      message(
        userId,
        "system",
        reason
          ? "已按宿主情况调整未完成任务，完成记录保留。"
          : "今日任务已发布。宿主，请按自己的节奏行动。",
      );
    });
}
