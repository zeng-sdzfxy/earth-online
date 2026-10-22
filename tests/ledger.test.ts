import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createLedger } from "../server/ledger/service.ts";
function fixture() {
  mkdirSync("artifacts/ledger-tests", { recursive: true });
  const path = `artifacts/ledger-tests/${randomUUID()}.sqlite`;
  const clock = () => new Date("2026-10-22T15:59:00Z");
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Ledger test",
    password: "ledger-test-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 42 },
  });
  const task = store.createTask(user.id, {
    title: "Action",
    type: "side",
    difficulty: "normal",
    attribute: "learning",
  });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  const ledger = createLedger(db, {
    requireUser: store.getUser,
    clock,
    today: () => "2026-10-22",
  });
  const close = () => {
    db.close();
    store.close();
  };
  return { path, store, user, task, db, ledger, close };
}
test("ledger posting retries preserve original rows and reject mismatched or foreign sources", () => {
  const f = fixture();
  try {
    f.store.completeTask(f.user.id, f.task.id);
    const completion = f.store.exportData(f.user.id).tables.completions[0] as {
      id: string;
    };
    const before = f.store.exportData(f.user.id).tables;
    f.ledger.awardCompletion(f.user.id, completion.id, 1);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(
      () => f.ledger.awardCompletion("foreign", completion.id, 1),
      DomainError,
    );
    assert.throws(
      () => f.ledger.awardCompletion(f.user.id, completion.id, 2),
      DomainError,
    );
    f.db.prepare("UPDATE tasks SET exp=99 WHERE id=?").run(f.task.id);
    assert.throws(
      () => f.ledger.awardCompletion(f.user.id, completion.id, 1),
      (e: unknown) => e instanceof DomainError && e.status === 409,
    );
    assert.deepEqual(
      f.store.exportData(f.user.id).tables.ledger,
      before.ledger,
    );
  } finally {
    f.close();
  }
});
test("reversal negates original award snapshot even after task definition changes", () => {
  const f = fixture();
  try {
    f.store.completeTask(f.user.id, f.task.id);
    const original = f.store.exportData(f.user.id).tables.ledger;
    f.db
      .prepare(
        "UPDATE tasks SET exp=90,coins=99,attribute='fitness' WHERE id=?",
      )
      .run(f.task.id);
    f.store.undoTask(f.user.id, f.task.id);
    const completion = f.store.exportData(f.user.id).tables.completions[0] as {
      id: string;
    };
    f.ledger.reverseCompletion(f.user.id, completion.id, 1);
    f.store.undoTask(f.user.id, f.task.id);
    const rows = f.store.exportData(f.user.id).tables.ledger as {
      exp: number;
      coins: number;
      practice: number;
      attribute: string;
      local_date: string;
    }[];
    assert.deepEqual(rows.slice(0, 1), original);
    assert.equal(rows.length, 2);
    assert.deepEqual(
      [
        rows[1].exp,
        rows[1].coins,
        rows[1].practice,
        rows[1].attribute,
        rows[1].local_date,
      ],
      [-30, -10, -30, "learning", "2026-10-22"],
    );
    const dashboard = f.store.dashboard(f.user.id);
    assert.equal(dashboard.stats.exp, 0);
    assert.equal(dashboard.stats.coins, 0);
    assert.equal(
      dashboard.attributes.find((a) => a.key === "learning")?.practice,
      0,
    );
    assert.equal(
      dashboard.attributes.find((a) => a.key === "learning")?.score,
      42,
    );
  } finally {
    f.close();
  }
});
test("central ledger prevents overdraft and missing original reversal without partial state", () => {
  const f = fixture();
  try {
    f.store.completeTask(f.user.id, f.task.id);
    const reward = f.store.createReward(f.user.id, { title: "Break", cost: 8 });
    f.store.redeem(f.user.id, reward.id, "stable-key");
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.store.undoTask(f.user.id, f.task.id), /余额不足/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    const completion = before.completions[0] as { id: string };
    assert.throws(
      () => f.ledger.reverseCompletion(f.user.id, completion.id, 2),
      DomainError,
    );
    assert.equal(f.store.dashboard(f.user.id).stats.coins, 2);
  } finally {
    f.close();
  }
});
test("invalid reward snapshots fail atomically in ledger rather than leaking SQLite errors", () => {
  const f = fixture();
  try {
    for (const [column, value] of [
      ["exp", -1],
      ["coins", 1.5],
      ["exp", 1e100],
      ["attribute", "unknown"],
    ] as const) {
      f.db
        .prepare(
          "UPDATE tasks SET exp=30,coins=10,attribute='learning' WHERE id=?",
        )
        .run(f.task.id);
      f.db
        .prepare(`UPDATE tasks SET ${column}=? WHERE id=?`)
        .run(value, f.task.id);
      const before = f.store.exportData(f.user.id).tables;
      assert.throws(
        () => f.store.completeTask(f.user.id, f.task.id),
        DomainError,
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    }
  } finally {
    f.close();
  }
});
test("mixed postings retain history, aggregate dates and deduplicate after restart", () => {
  const f = fixture();
  f.store.completeTask(f.user.id, f.task.id);
  f.store.undoTask(f.user.id, f.task.id);
  f.store.completeTask(f.user.id, f.task.id);
  const reward = f.store.createReward(f.user.id, { title: "Break", cost: 4 });
  f.store.redeem(f.user.id, reward.id, "restart-key");
  const before = f.store.exportData(f.user.id).tables;
  const totals = f.ledger.balance(f.user.id);
  assert.deepEqual({ ...totals }, { exp: 30, coins: 6 });
  assert.equal(f.ledger.practice(f.user.id, "learning"), 30);
  assert.equal(f.ledger.dailyExp(f.user.id, "2026-10-22"), 30);
  f.close();
  const reopened = createStore(f.path);
  try {
    assert.deepEqual(reopened.exportData(f.user.id).tables, before);
    assert.equal(reopened.authenticate("ledger-test-password")?.id, f.user.id);
    reopened.completeTask(f.user.id, f.task.id);
    reopened.redeem(f.user.id, reward.id, "restart-key");
    assert.deepEqual(reopened.exportData(f.user.id).tables, before);
    assert.equal(reopened.dashboard(f.user.id).stats.coins, 6);
  } finally {
    reopened.close();
  }
});

test("reversal rejects a missing original award and rolls back if completion update fails", () => {
  const f = fixture();
  try {
    const id = randomUUID();
    f.db
      .prepare(
        "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
      )
      .run(
        id,
        f.user.id,
        f.task.id,
        "once",
        "2026-10-22",
        "2026-10-22T00:00:00Z",
      );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.undoTask(f.user.id, f.task.id),
      /原奖励流水不存在/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.ledger.awardCompletion(f.user.id, id, 1);
    f.db.exec(
      "CREATE TRIGGER fail_reverse_update BEFORE UPDATE ON completions WHEN NEW.reversed=1 BEGIN SELECT RAISE(ABORT,'injected completion failure'); END;",
    );
    const awarded = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.undoTask(f.user.id, f.task.id),
      /injected completion failure/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, awarded);
  } finally {
    f.close();
  }
});
test("redemption posting retries across dates retain the original debit and enforce ownership", () => {
  const f = fixture();
  try {
    f.store.completeTask(f.user.id, f.task.id);
    const reward = f.store.createReward(f.user.id, {
      title: "Break",
      cost: 10,
    });
    f.store.redeem(f.user.id, reward.id, "stable-key");
    const before = f.store.exportData(f.user.id).tables;
    const redemption = before.redemptions[0] as { id: string };
    const nextDay = createLedger(f.db, {
      requireUser: f.store.getUser,
      clock: () => new Date("2026-10-23T12:00:00Z"),
      today: () => "2026-10-23",
    });
    nextDay.debitRedemption(f.user.id, redemption.id);
    assert.throws(
      () => nextDay.debitRedemption("foreign", redemption.id),
      DomainError,
    );
    assert.throws(
      () => nextDay.debitRedemption(f.user.id, "missing"),
      DomainError,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(f.ledger.balance(f.user.id).coins, 0);
  } finally {
    f.close();
  }
});
