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
  balance: (id: string) => { coins: number };
  appendLedger: (
    userId: string,
    source: string,
    exp: number,
    coins: number,
    attribute: string | null,
    practice: number,
    day?: string,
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
    balance,
    appendLedger,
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
        if (task.origin === "system" && task.scheduled_date !== day)
          throw new DomainError("该任务不是今日日期，无法领取奖励");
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
        appendLedger(
          userId,
          `complete:${completionId}:${revision}`,
          task.exp,
          task.coins,
          task.attribute,
          task.exp,
        );
        refreshAchievements(userId);
      });
    },
    undoTask(userId: string, id: string) {
      return transaction(() => {
        const task = requireTask(userId, id),
          key = taskOccurrence(task, today(userId));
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
        if (balance(userId).coins < task.coins)
          throw new DomainError("奖励系统币已使用，余额不足，无法撤销");
        run("UPDATE completions SET reversed=1 WHERE id=?", completion.id);
        appendLedger(
          userId,
          `undo:${completion.id}:${completion.revision}`,
          -task.exp,
          -task.coins,
          task.attribute,
          -task.exp,
          completion.local_date,
        );
      });
    },
  };
}
