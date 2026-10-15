import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import type { Reward, Redemption } from "../../src/shared.ts";

interface RewardDependencies {
  requireUser: (id: string) => unknown;
  clock: () => Date;
  transaction: <T>(operation: () => T) => T;
  balance: (userId: string) => { coins: number };
  debit: (userId: string, redemptionId: string, cost: number) => void;
}
// Owns reward_items and redemptions. The ledger stays behind the debit port.
export function createRewards(
  db: DatabaseSync,
  dependencies: RewardDependencies,
) {
  const { requireUser, clock, transaction, balance, debit } = dependencies;
  const stamp = () => clock().toISOString();
  function create(userId: string, input: { title: string; cost: number }) {
    requireUser(userId);
    const title = input.title.trim();
    if (!title || title.length > 160)
      throw new DomainError("奖励名称须为 1–160 字");
    if (!Number.isInteger(input.cost) || input.cost < 1 || input.cost > 100000)
      throw new DomainError("奖励价格须为 1–100000 的整数");
    const id = randomUUID();
    db.prepare(
      "INSERT INTO reward_items(id,user_id,title,cost,created_at) VALUES(?,?,?,?,?)",
    ).run(id, userId, title, input.cost, stamp());
    return { id };
  }
  return {
    create,
    initializeDefaults(userId: string) {
      for (const [title, cost] of [
        ["一杯喜欢的饮品", 50],
        ["安心看一场电影", 120],
        ["给自己的小礼物", 300],
      ] as const)
        create(userId, { title, cost });
    },
    list(userId: string) {
      requireUser(userId);
      return db
        .prepare(
          "SELECT id,title,cost FROM reward_items WHERE user_id=? ORDER BY cost",
        )
        .all(userId) as unknown as Reward[];
    },
    history(userId: string) {
      requireUser(userId);
      return db
        .prepare(
          "SELECT id,title,cost,created_at FROM redemptions WHERE user_id=? ORDER BY created_at DESC,rowid DESC",
        )
        .all(userId) as unknown as Redemption[];
    },
    redeem(userId: string, itemId: string, requestKey: string) {
      requireUser(userId);
      // Preserve existing internal non-UUID request keys; HTTP requires UUIDs.
      if (!requestKey.trim() || requestKey.length > 128)
        throw new DomainError("兑换请求标识无效");
      return transaction(() => {
        const existing = db
          .prepare(
            "SELECT item_id FROM redemptions WHERE user_id=? AND request_key=?",
          )
          .get(userId, requestKey);
        if (existing) {
          if (existing.item_id !== itemId)
            throw new DomainError("请求标识已用于其他兑换", 409);
          return;
        }
        const item = db
          .prepare(
            "SELECT id,title,cost FROM reward_items WHERE id=? AND user_id=?",
          )
          .get(itemId, userId) as unknown as Reward | undefined;
        if (!item) throw new DomainError("奖励不存在", 404);
        if (balance(userId).coins < item.cost)
          throw new DomainError("系统币不足，再完成一些任务吧");
        const id = randomUUID();
        db.prepare(
          "INSERT INTO redemptions(id,user_id,item_id,request_key,title,cost,created_at) VALUES(?,?,?,?,?,?,?)",
        ).run(id, userId, itemId, requestKey, item.title, item.cost, stamp());
        debit(userId, id, item.cost);
      });
    },
  };
}
