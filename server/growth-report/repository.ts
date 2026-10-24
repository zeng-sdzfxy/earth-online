import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { captureSnapshot } from "../weakness/snapshot.ts";
import { DomainError } from "../domain/error.ts";
export function createGrowthReports(
  db: DatabaseSync,
  options: {
    requireUser: (id: string) => { id: string; timezone: string };
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const { requireUser, clock, transaction } = options;
  function detail(userId: string, id: string) {
    requireUser(userId);
    const r = db
      .prepare("SELECT * FROM growth_reports WHERE user_id=? AND id=?")
      .get(userId, id);
    if (!r) throw new DomainError("报告不存在", 404);
    return {
      id: String(r.id),
      requestKey: String(r.request_key),
      snapshot: JSON.parse(String(r.snapshot_json)),
      result: JSON.parse(String(r.result_json)),
      createdAt: String(r.created_at),
    };
  }
  return {
    detail,
    count(userId: string) {
      requireUser(userId);
      return Number(
        db
          .prepare(
            "SELECT COUNT(*) n FROM growth_reports WHERE user_id=? AND substr(created_at,1,10)=?",
          )
          .get(userId, clock().toISOString().slice(0, 10))?.n,
      );
    },
    list(userId: string) {
      requireUser(userId);
      return db
        .prepare(
          "SELECT id,days,created_at FROM growth_reports WHERE user_id=? ORDER BY rowid DESC LIMIT 100",
        )
        .all(userId);
    },
    find(userId: string, key: string) {
      requireUser(userId);
      const r = db
        .prepare(
          "SELECT id FROM growth_reports WHERE user_id=? AND request_key=?",
        )
        .get(userId, key);
      return r ? detail(userId, String(r.id)) : null;
    },
    capture(userId: string, days: number) {
      const user = requireUser(userId),
        now = clock();
      db.exec("SAVEPOINT growth_report_snapshot");
      try {
        const base = captureSnapshot(db, user, now, days, false, []);
        const ledger = db
          .prepare(
            "SELECT id,exp,coins,attribute,practice,local_date,created_at,rule_version FROM ledger WHERE user_id=? AND local_date BETWEEN ? AND ? AND created_at<=? ORDER BY rowid LIMIT 2001",
          )
          .all(userId, base.start, base.end, base.cutoff) as any[];
        if (ledger.length > 2000)
          throw new DomainError("窗口记录过多，请缩短报告范围", 413);
        const result = {
          ...base,
          ruleVersion: 1,
          facts: {
            ...base.facts,
            netExp: ledger.reduce((s, r) => s + r.exp, 0),
            netCoins: ledger.reduce((s, r) => s + r.coins, 0),
            practiceByAttribute: Object.fromEntries(
              [...new Set(ledger.map((r) => r.attribute).filter(Boolean))].map(
                (a) => [
                  a,
                  ledger
                    .filter((r) => r.attribute === a)
                    .reduce((s, r) => s + r.practice, 0),
                ],
              ),
            ),
          },
          evidence: [
            ...base.evidence,
            ...ledger.map((r) => ({
              id: `ledger:${r.id}`,
              kind: "ledger",
              date: r.local_date,
              description: "奖励/兑换/撤销净值流水",
              data: {
                exp: r.exp,
                coins: r.coins,
                practice: r.practice,
                attribute: r.attribute,
                ruleVersion: r.rule_version,
              },
            })),
          ],
        };
        db.exec("RELEASE growth_report_snapshot");
        return result;
      } catch (e) {
        db.exec(
          "ROLLBACK TO growth_report_snapshot; RELEASE growth_report_snapshot",
        );
        throw e;
      }
    },
    save(
      userId: string,
      key: string,
      snapshot: unknown,
      result: unknown,
      days: number,
    ) {
      return transaction(() => {
        requireUser(userId);
        const existing = db
          .prepare(
            "SELECT id FROM growth_reports WHERE user_id=? AND request_key=?",
          )
          .get(userId, key);
        if (existing) return detail(userId, String(existing.id));
        const count = Number(
          db
            .prepare(
              "SELECT COUNT(*) n FROM growth_reports WHERE user_id=? AND substr(created_at,1,10)=?",
            )
            .get(userId, clock().toISOString().slice(0, 10))?.n,
        );
        if (count >= 5)
          throw new DomainError("每日最多保存5份AI报告（UTC日）", 429);
        const id = randomUUID();
        db.prepare(
          "INSERT INTO growth_reports(id,user_id,request_key,days,snapshot_json,result_json,created_at) VALUES(?,?,?,?,?,?,?)",
        ).run(
          id,
          userId,
          key,
          days,
          JSON.stringify(snapshot),
          JSON.stringify(result),
          clock().toISOString(),
        );
        return detail(userId, id);
      });
    },
  };
}
