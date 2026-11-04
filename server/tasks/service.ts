import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import { ATTRIBUTES, REWARDS } from "../domain/rules.ts";
import type { Task, TaskType, Difficulty } from "../../src/shared.ts";
interface TaskDependencies {
  requireUser: (id: string) => unknown;
  clock: () => Date;
  today: (id: string) => string;
  transaction: <T>(operation: () => T) => T;
  awardCompletion: (
    userId: string,
    completionId: string,
    revision: number,
  ) => void;
  reverseCompletion: (
    userId: string,
    completionId: string,
    revision: number,
  ) => void;
  refreshAchievements: (id: string) => void;
}
export const taskOccurrence = (task: Pick<Task, "type">, day: string) =>
  task.type === "daily" ? day : "once";
// Task lifecycle owns completion revisions; ledger and achievements participate in its transaction.
export function createTaskOperations(
  db: DatabaseSync,
  dependencies: TaskDependencies,
) {
  const {
    requireUser,
    clock,
    today,
    transaction,
    awardCompletion,
    reverseCompletion,
    refreshAchievements,
  } = dependencies;
  const stamp = () => clock().toISOString();
  type Params = (string | number | null)[];
  function one<T>(sql: string, ...params: Params): T | undefined {
    return db.prepare(sql).get(...params) as unknown as T | undefined;
  }
  const run = (sql: string, ...params: Params) =>
    db.prepare(sql).run(...params);
  function requireTask(userId: string, id: string) {
    const task = one<Task & { archived: number }>(
      "SELECT * FROM tasks WHERE id=? AND user_id=?",
      id,
      userId,
    );
    if (!task) throw new DomainError("任务不存在", 404);
    return task;
  }
  return {
    publishHidden(
      userId: string,
      input: {
        id: string;
        title: string;
        attribute: string;
        day: string;
        rationale: string;
        reschedule: boolean;
      },
    ) {
      requireUser(userId);
      if (today(userId) !== input.day)
        throw new DomainError("任务日期已变化", 409);
      if (
        !ATTRIBUTES.some((a) => a.key === input.attribute) ||
        input.title.length > 160 ||
        !input.title.trim()
      )
        throw new DomainError("隐藏任务定义无效");
      if (input.reschedule) {
        const task = requireTask(userId, input.id);
        if (
          task.archived ||
          task.origin !== "event" ||
          task.title !== input.title ||
          task.attribute !== input.attribute
        )
          throw new DomainError("原任务已变化，不能重排", 409);
        if (
          one(
            "SELECT 1 FROM completions WHERE task_id=? AND user_id=? AND reversed=0",
            input.id,
            userId,
          )
        )
          throw new DomainError("已完成任务不能重排", 409);
        run(
          "UPDATE tasks SET scheduled_date=? WHERE id=? AND user_id=?",
          input.day,
          input.id,
          userId,
        );
      } else
        db.prepare(
          "INSERT INTO tasks(id,user_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,rationale,minutes) VALUES(?,?,?,'side','easy',?,?,?,?, 'event',?,?,5)",
        ).run(
          input.id,
          userId,
          input.title,
          input.attribute,
          REWARDS.easy.exp,
          REWARDS.easy.coins,
          stamp(),
          input.day,
          input.rationale,
        );
    },
    createTask(
      userId: string,
      input: {
        title: string;
        type: TaskType;
        difficulty: Difficulty;
        attribute: string;
        goalId?: string;
      },
    ) {
      const title = input.title.trim();
      if (!title || title.length > 160)
        throw new DomainError("任务名称须为 1–160 字");
      if (!["main", "side", "daily"].includes(input.type))
        throw new DomainError("任务类型无效");
      if (!Object.hasOwn(REWARDS, input.difficulty))
        throw new DomainError("任务难度无效");
      if (!ATTRIBUTES.some((a) => a.key === input.attribute))
        throw new DomainError("任务属性无效");
      if (
        input.goalId &&
        !one(
          "SELECT id FROM goals WHERE id=? AND user_id=? AND status='active'",
          input.goalId,
          userId,
        )
      )
        throw new DomainError("目标不存在或已完成", 404);
      requireUser(userId);
      const id = randomUUID(),
        reward = REWARDS[input.difficulty];
      run(
        "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        id,
        userId,
        input.goalId || null,
        title,
        input.type,
        input.difficulty,
        input.attribute,
        reward.exp,
        reward.coins,
        stamp(),
      );
      return { id };
    },
    archiveTask(userId: string, id: string) {
      requireTask(userId, id);
      run("UPDATE tasks SET archived=1 WHERE id=? AND user_id=?", id, userId);
    },
    completeTask(userId: string, id: string) {
      return transaction(() => {
        const task = requireTask(userId, id);
        if (task.archived) throw new DomainError("任务已归档");
        const day = today(userId),
          key = taskOccurrence(task, day);
        if (
          (task.origin === "system" ||
            task.origin === "event" ||
            task.origin === "rescheduled" ||
            task.origin === "personal") &&
          task.scheduled_date !== day
        )
          throw new DomainError("该任务不是今日日期，无法领取奖励");
        const window = one<{ week_start: string; week_end: string }>(
          "SELECT week_start,week_end FROM weekly_task_windows WHERE task_id=? AND user_id=?",
          id,
          userId,
        );
        if (window && (day < window.week_start || day > window.week_end))
          throw new DomainError("该周任务不在本周，不能领取奖励");
        if (task.origin === "action" && task.scheduled_date !== day)
          throw new DomainError("自主行动请通过原补录记录处理");
        const existing = one<{
          id: string;
          reversed: number;
          revision: number;
        }>(
          "SELECT * FROM completions WHERE task_id=? AND occurrence=?",
          id,
          key,
        );
        if (existing && !existing.reversed) return;
        if (
          existing &&
          one(
            "SELECT 1 FROM personal_backfills WHERE completion_id=?",
            existing.id,
          )
        )
          throw new DomainError("此任务已按补录半奖冻结，请使用补录恢复");
        const completionId = existing?.id ?? randomUUID(),
          revision = existing ? existing.revision + 1 : 1;
        if (existing)
          run(
            "UPDATE completions SET reversed=0,revision=?,completed_at=?,local_date=? WHERE id=?",
            revision,
            stamp(),
            day,
            completionId,
          );
        else
          run(
            "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
            completionId,
            userId,
            id,
            key,
            day,
            stamp(),
          );
        awardCompletion(userId, completionId, revision);
        refreshAchievements(userId);
      });
    },
    undoTask(userId: string, id: string) {
      return transaction(() => {
        const task = requireTask(userId, id),
          key = taskOccurrence(
            task,
            task.origin === "personal"
              ? (task.scheduled_date ?? today(userId))
              : today(userId),
          );
        const completion = one<{
          id: string;
          revision: number;
          local_date: string;
        }>(
          "SELECT * FROM completions WHERE task_id=? AND occurrence=? AND reversed=0",
          id,
          key,
        );
        if (!completion) return;
        reverseCompletion(userId, completion.id, completion.revision);
        run("UPDATE completions SET reversed=1 WHERE id=?", completion.id);
        if (
          one(
            "SELECT 1 FROM personal_backfills WHERE completion_id=?",
            completion.id,
          )
        )
          run(
            "INSERT INTO personal_backfill_events VALUES(?,?,?,?,?,?,?)",
            randomUUID(),
            userId,
            completion.id,
            "undo",
            completion.revision,
            completion.local_date,
            stamp(),
          );
      });
    },
  };
}
