import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import type { SystemProfile } from "../../src/system/contracts.ts";
interface GoalDependencies {
  requireUser: (id: string) => unknown;
  clock: () => Date;
  transaction: <T>(operation: () => T) => T;
  profile: (id: string) => SystemProfile;
  approve: (userId: string, goalId: string, proposalId: string) => void;
}
// Goals own their writes. Profile consent joins the same caller transaction;
// task history and rewards are never rewritten when a goal changes status.
export function createGoals(db: DatabaseSync, dependencies: GoalDependencies) {
  const { requireUser, clock, transaction, profile, approve } = dependencies;
  function create(
    userId: string,
    input: { title: string; description: string; targetDate: string },
  ) {
    requireUser(userId);
    if (!input.title.trim() || input.title.length > 160)
      throw new DomainError("目标名称须为 1–160 字");
    if (input.description.length > 2000)
      throw new DomainError("目标说明不能超过 2000 字");
    const date = input.targetDate;
    if (
      date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date)
    )
      throw new DomainError("无效目标日期");
    const id = randomUUID();
    db.prepare(
      "INSERT INTO goals(id,user_id,title,description,target_date,created_at) VALUES(?,?,?,?,?,?)",
    ).run(
      id,
      userId,
      input.title,
      input.description,
      date,
      clock().toISOString(),
    );
    return { id };
  }
  return {
    create,
    finish(userId: string, id: string) {
      if (
        db
          .prepare(
            "SELECT 1 FROM life_chapters WHERE user_id=? AND goal_id=? AND report_json IS NULL LIMIT 1",
          )
          .get(userId, id)
      )
        throw new DomainError("请先结算本主线的全部章节", 409);
      // Preserve the existing missing/foreign target 404 contract.
      if (
        !db
          .prepare(
            "UPDATE goals SET status='completed' WHERE id=? AND user_id=?",
          )
          .run(id, userId).changes
      )
        throw new DomainError("目标不存在", 404);
    },
    approveRoute(userId: string, proposalId?: string) {
      requireUser(userId);
      return transaction(() => {
        const p = profile(userId);
        if (proposalId && proposalId !== p.routeProposalId)
          throw new DomainError("请查看最新路线方案后再确认", 409);
        if (p.goalId && p.routeStatus === "approved") return { id: p.goalId };
        if (!p.assessment || !p.talent)
          throw new DomainError("请先完成问答与天赋觉醒");
        const route = p.assessment.route;
        const goal = create(userId, {
          title: route.title,
          description: `${route.description}\n周期：${route.horizon}\n${route.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
          targetDate: "",
        });
        if (p.goalId)
          db.prepare(
            "UPDATE goals SET status='paused' WHERE id=? AND user_id=?",
          ).run(p.goalId, userId);
        approve(userId, goal.id, p.routeProposalId);
        return goal;
      });
    },
  };
}
