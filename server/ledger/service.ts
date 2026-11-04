import { readTaskGrowth } from "../tasks/growth.ts";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import { ATTRIBUTES } from "../domain/rules.ts";
interface Dependencies {
  requireUser: (id: string) => unknown;
  clock: () => Date;
  today: (id: string) => string;
}
interface Entry {
  user_id: string;
  source: string;
  exp: number;
  coins: number;
  attribute: string | null;
  practice: number;
  local_date: string;
  rule_version: number;
}
// All ledger writes live here. Savepoints join the caller's business transaction,
// and also make a direct posting atomic without opening a nested BEGIN.
export function createLedger(db: DatabaseSync, dependencies: Dependencies) {
  const { requireUser, clock, today } = dependencies;
  function one<T>(sql: string, ...params: (string | number)[]) {
    return db.prepare(sql).get(...params) as unknown as T | undefined;
  }
  function balance(userId: string) {
    return one<{ exp: number; coins: number }>(
      "SELECT COALESCE(SUM(exp),0) exp,COALESCE(SUM(coins),0) coins FROM ledger WHERE user_id=?",
      userId,
    )!;
  }
  function atomic(operation: () => void) {
    db.exec("SAVEPOINT ledger_post");
    try {
      operation();
      db.exec("RELEASE ledger_post");
    } catch (error) {
      db.exec("ROLLBACK TO ledger_post; RELEASE ledger_post");
      throw error;
    }
  }
  function append(entry: Entry, insufficient: string) {
    for (const value of [
      entry.exp,
      entry.coins,
      entry.practice,
      entry.rule_version,
    ])
      if (!Number.isSafeInteger(value))
        throw new DomainError("账本金额或规则版本无效");
    if (
      entry.rule_version < 1 ||
      (entry.attribute !== null &&
        !ATTRIBUTES.some((a) => a.key === entry.attribute))
    )
      throw new DomainError("账本属性或规则版本无效");
    const existing = one<Entry>(
      "SELECT * FROM ledger WHERE source=?",
      entry.source,
    );
    if (existing) {
      if (
        (Object.keys(entry) as (keyof Entry)[]).some(
          (key) => existing[key] !== entry[key],
        )
      )
        throw new DomainError("账本来源已用于不同结算", 409);
      return;
    }
    const totals = balance(entry.user_id);
    const exp = totals.exp + entry.exp,
      coins = totals.coins + entry.coins;
    if (!Number.isSafeInteger(exp) || !Number.isSafeInteger(coins))
      throw new DomainError("账本余额超出安全范围");
    if (coins < 0) throw new DomainError(insufficient);
    if (exp < 0) throw new DomainError("经验余额不足，无法冲正");
    db.prepare(
      "INSERT INTO ledger(id,user_id,source,exp,coins,attribute,practice,local_date,created_at,rule_version) VALUES(?,?,?,?,?,?,?,?,?,?)",
    ).run(
      randomUUID(),
      entry.user_id,
      entry.source,
      entry.exp,
      entry.coins,
      entry.attribute,
      entry.practice,
      entry.local_date,
      clock().toISOString(),
      entry.rule_version,
    );
  }
  function completion(userId: string, id: string, revision: number) {
    requireUser(userId);
    if (!Number.isSafeInteger(revision) || revision < 1)
      throw new DomainError("完成修订无效");
    const value = one<{
      task_id: string;
      local_date: string;
      revision: number;
      reversed: number;
      exp: number;
      coins: number;
      attribute: string;
      rule_version: number;
    }>(
      "SELECT c.task_id,c.local_date,c.revision,c.reversed,t.exp,t.coins,t.attribute,t.rule_version FROM completions c JOIN tasks t ON t.id=c.task_id AND t.user_id=c.user_id WHERE c.id=? AND c.user_id=?",
      id,
      userId,
    );
    if (!value) throw new DomainError("完成记录不存在", 404);
    if (value.revision !== revision)
      throw new DomainError("完成修订已变化", 409);
    return value;
  }
  return {
    balance,
    practice(userId: string, attribute: string) {
      return one<{ value: number }>(
        "SELECT COALESCE(SUM(practice),0) value FROM ledger WHERE user_id=? AND attribute=?",
        userId,
        attribute,
      )!.value;
    },
    dailyExp(userId: string, day: string) {
      return one<{ value: number }>(
        "SELECT COALESCE(SUM(exp),0) value FROM ledger WHERE user_id=? AND local_date=?",
        userId,
        day,
      )!.value;
    },
    awardCompletion(userId: string, id: string, revision: number) {
      atomic(() => {
        const c = completion(userId, id, revision);
        if (c.reversed) throw new DomainError("完成记录已撤销", 409);
        if (c.exp < 0 || c.coins < 0) throw new DomainError("任务奖励无效");
        const backfill = one<{ exp: number; coins: number }>(
          "SELECT exp,coins FROM personal_backfills WHERE completion_id=? AND user_id=?",
          id,
          userId,
        );
        const growth = readTaskGrowth(db, userId, c.task_id);
        const points = backfill
          ? Object.fromEntries(Object.keys(growth.points).map((k) => [k, 0]))
          : growth.points;
        if (
          !backfill &&
          Object.values(points).reduce((a, b) => a + b, 0) !== c.exp
        )
          throw new DomainError("任务分配总额与奖励快照不一致", 409);
        append(
          {
            user_id: userId,
            source: `complete:${id}:${revision}`,
            exp: backfill?.exp ?? c.exp,
            coins: backfill?.coins ?? c.coins,
            attribute: c.attribute,
            practice: points[c.attribute] ?? 0,
            local_date: c.local_date,
            rule_version: c.rule_version,
          },
          "系统币不足",
        );
        for (const [attribute, practice] of Object.entries(points))
          if (attribute !== c.attribute && practice > 0)
            append(
              {
                user_id: userId,
                source: `complete:${id}:${revision}:practice:${attribute}`,
                exp: 0,
                coins: 0,
                attribute,
                practice,
                local_date: c.local_date,
                rule_version: c.rule_version,
              },
              "系统币不足",
            );
      });
    },
    reverseCompletion(userId: string, id: string, revision: number) {
      atomic(() => {
        completion(userId, id, revision);
        const original = one<Entry>(
          "SELECT * FROM ledger WHERE user_id=? AND source=?",
          userId,
          `complete:${id}:${revision}`,
        );
        if (!original) throw new DomainError("原奖励流水不存在，无法撤销", 409);
        append(
          {
            user_id: userId,
            source: `undo:${id}:${revision}`,
            exp: -original.exp,
            coins: -original.coins,
            practice: -original.practice,
            attribute: original.attribute,
            local_date: original.local_date,
            rule_version: original.rule_version,
          },
          "奖励系统币已使用，余额不足，无法撤销",
        );
        const prefix = `complete:${id}:${revision}:practice:`;
        const parts = db
          .prepare(
            "SELECT * FROM ledger WHERE user_id=? AND substr(source,1,length(?))=? ORDER BY source",
          )
          .all(userId, prefix, prefix) as unknown as Entry[];
        for (const part of parts)
          append(
            {
              ...part,
              source: `undo:${id}:${revision}:practice:${part.attribute}`,
              exp: 0,
              coins: 0,
              practice: -part.practice,
            },
            "系统币不足",
          );
      });
    },
    debitRedemption(userId: string, id: string) {
      atomic(() => {
        requireUser(userId);
        const redemption = one<{ cost: number; created_at: string }>(
          "SELECT cost,created_at FROM redemptions WHERE id=? AND user_id=?",
          id,
          userId,
        );
        if (!redemption) throw new DomainError("兑换记录不存在", 404);
        if (!Number.isSafeInteger(redemption.cost) || redemption.cost < 1)
          throw new DomainError("兑换金额无效");
        // Existing source is stable across midnight; retries retain its original date.
        const existing = one<Entry>(
          "SELECT * FROM ledger WHERE source=?",
          `redeem:${id}`,
        );
        append(
          {
            user_id: userId,
            source: `redeem:${id}`,
            exp: 0,
            coins: -redemption.cost,
            attribute: null,
            practice: 0,
            local_date: existing?.local_date ?? today(userId),
            rule_version: 1,
          },
          "系统币不足，再完成一些任务吧",
        );
      });
    },
  };
}
