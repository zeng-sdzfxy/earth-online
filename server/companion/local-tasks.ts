import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import type { SystemProfile } from "../../src/system/contracts.ts";
type Dependencies = {
  requireUser: (id: string) => unknown;
  clock: () => Date;
  today: (id: string) => string;
  transaction: <T>(fn: () => T) => T;
  profile: (id: string) => SystemProfile;
};
export function createCompanionLocal(db: DatabaseSync, d: Dependencies) {
  const pool = [
    { title: "用 5 分钟整理一个今天学到的知识点", attribute: "learning" },
    { title: "用 5 分钟写下一个待验证的小问题", attribute: "professional" },
    { title: "用 5 分钟列出下一次行动的三个步骤", attribute: "execution" },
  ];
  function ready(userId: string) {
    d.requireUser(userId);
    const p = d.profile(userId);
    if (p.routeStatus !== "approved" || !p.goalId)
      throw new DomainError("请先完成评估并确认主线");
    return p;
  }
  return {
    event(userId: string, action: "view" | "accept" | "reject") {
      return d.transaction(() => {
        const profile = ready(userId),
          day = d.today(userId),
          hash = createHash("sha256")
            .update(`${userId}:${day}:encounter-v1`)
            .digest("hex");
        const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
        let task = db
          .prepare("SELECT * FROM tasks WHERE id=? AND user_id=?")
          .get(id, userId);
        if (!task) {
          const chosen = pool[parseInt(hash.slice(0, 4), 16) % pool.length];
          db.prepare(
            "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,rationale,minutes,archived) VALUES(?,?,?,?,'side','easy',?,15,5,?,'event',?,?,5,1)",
          ).run(
            id,
            userId,
            profile.goalId,
            chosen.title,
            chosen.attribute,
            d.clock().toISOString(),
            day,
            "每日可选随机探索 · 待接受",
          );
          task = db.prepare("SELECT * FROM tasks WHERE id=?").get(id)!;
        }
        let status: "pending" | "accepted" | "rejected" = String(
          task.rationale,
        ).includes("已拒绝")
          ? "rejected"
          : String(task.rationale).includes("已接受")
            ? "accepted"
            : "pending";
        if (String(task.rationale).startsWith("{"))
          status = JSON.parse(String(task.rationale)).status;
        if (action !== "view") {
          const next = action === "accept" ? "accepted" : "rejected";
          if (status !== "pending" && status !== next)
            throw new DomainError("事件已处理，不能重新抽取或改变决定", 409);
          if (status === "pending") {
            if (next === "accepted") {
              const minutes = Number(
                db
                  .prepare(
                    "SELECT COALESCE(SUM(minutes),0) total FROM tasks WHERE user_id=? AND archived=0 AND scheduled_date=?",
                  )
                  .get(userId, day)!.total,
              );
              if (minutes + 5 > (profile.answers?.availableMinutes ?? 0))
                throw new DomainError(
                  "今日时间预算不足，可以拒绝本次探索",
                  409,
                );
            }
            status = next;
            db.prepare(
              "UPDATE tasks SET archived=?,rationale=? WHERE id=? AND user_id=?",
            ).run(
              status === "accepted" ? 0 : 1,
              `每日可选随机探索 · ${status === "accepted" ? "已接受" : "已拒绝"}`,
              id,
              userId,
            );
          }
        }
        return {
          id,
          title: String(task.title),
          day,
          status,
          exp: Number(task.exp),
          coins: Number(task.coins),
          minutes: 5,
          source: "每日可选随机探索 · 每日一次，可拒绝，不重抽",
        };
      });
    },
    scheduled(userId: string) {
      d.requireUser(userId);
      return db
        .prepare(
          "SELECT id,title,scheduled_date,exp,coins,minutes FROM tasks WHERE user_id=? AND archived=0 AND scheduled_date>? ORDER BY scheduled_date,id",
        )
        .all(userId, d.today(userId));
    },
    reschedule(
      userId: string,
      input: { taskId: string; date: string; reason: string },
    ) {
      return d.transaction(() => {
        ready(userId);
        const day = d.today(userId),
          date = new Date(input.date + "T00:00:00Z");
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
          !Number.isFinite(date.getTime()) ||
          date.toISOString().slice(0, 10) !== input.date ||
          input.date <= day ||
          date.getTime() - Date.parse(day + "T00:00:00Z") > 30 * 86400000
        )
          throw new DomainError("请选择明天起 30 天内的有效日期");
        if (input.reason.trim().length < 2 || input.reason.length > 1000)
          throw new DomainError("请填写改期理由");
        const task = db
          .prepare("SELECT * FROM tasks WHERE id=? AND user_id=?")
          .get(input.taskId, userId);
        if (!task) throw new DomainError("任务不存在", 404);
        if (task.archived) throw new DomainError("任务已归档，请刷新", 409);
        if (task.origin !== "system" && task.origin !== "rescheduled")
          throw new DomainError("仅系统未完成任务支持改期");
        if (
          db.prepare("SELECT id FROM completions WHERE task_id=?").get(task.id)
        )
          throw new DomainError("已有完成记录，不能改写历史", 409);
        const minutes = Number(
          db
            .prepare(
              "SELECT COALESCE(SUM(minutes),0) total FROM tasks WHERE user_id=? AND archived=0 AND scheduled_date=?",
            )
            .get(userId, input.date)!.total,
        );
        if (
          minutes + Number(task.minutes) >
          (d.profile(userId).answers?.availableMinutes ?? 0)
        )
          throw new DomainError("目标日期时间预算不足", 409);
        const id = randomUUID();
        db.prepare("UPDATE tasks SET archived=1 WHERE id=? AND user_id=?").run(
          task.id,
          userId,
        );
        db.prepare(
          "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,rationale,minutes) VALUES(?,?,?,?,?,?,?,?,?,?,'rescheduled',?,?,?)",
        ).run(
          id,
          userId,
          task.goal_id,
          task.title,
          task.type,
          task.difficulty,
          task.attribute,
          task.exp,
          task.coins,
          d.clock().toISOString(),
          input.date,
          `改期自 ${task.scheduled_date}：${input.reason}；${task.rationale}`,
          task.minutes,
        );
        return { id, date: input.date, title: String(task.title) };
      });
    },
  };
}
