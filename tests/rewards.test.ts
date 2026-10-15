import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
function fixture(path = ":memory:") {
  const store = createStore(path);
  const user = store.createUser({
    nickname: "兑换测试",
    password: "reward-test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const task = store.createTask(user.id, {
    title: "隔离行动",
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  return { store, user, task };
}
const businessError = (status: number) => (e: unknown) =>
  e instanceof DomainError && e.status === status;
test("reward domain rejects invalid prices, names and identities without changing records", () => {
  const { store, user } = fixture();
  try {
    const before = store.exportData(user.id).tables;
    for (const cost of [0, -1, 1.5, NaN, Infinity, 100001])
      assert.throws(
        () => store.createReward(user.id, { title: "饮品", cost }),
        businessError(400),
      );
    for (const title of [" ", "x".repeat(161)])
      assert.throws(
        () => store.createReward(user.id, { title, cost: 1 }),
        businessError(400),
      );
    assert.throws(
      () => store.createReward("missing-user", { title: "饮品", cost: 1 }),
      businessError(401),
    );
    assert.deepEqual(store.exportData(user.id).tables, before);
  } finally {
    store.close();
  }
});
test("redemption retries are idempotent, request collisions reject and failed attempts do not debit", () => {
  const { store, user } = fixture();
  try {
    const a = store.createReward(user.id, { title: "饮品", cost: 15 }),
      b = store.createReward(user.id, { title: "休息", cost: 1 }),
      key = randomUUID();
    assert.throws(() => store.redeem(user.id, a.id, ""), businessError(400));
    assert.throws(
      () => store.redeem("missing-user", a.id, key),
      businessError(401),
    );
    store.redeem(user.id, a.id, key);
    const after = store.exportData(user.id).tables;
    store.redeem(user.id, a.id, key);
    assert.deepEqual(store.exportData(user.id).tables, after);
    assert.throws(() => store.redeem(user.id, b.id, key), businessError(409));
    assert.throws(
      () => store.redeem(user.id, a.id, randomUUID()),
      /系统币不足/,
    );
    assert.throws(
      () => store.redeem(user.id, "foreign-item", randomUUID()),
      businessError(404),
    );
    assert.deepEqual(store.exportData(user.id).tables, after);
    assert.equal(store.dashboard(user.id).stats.coins, 5);
  } finally {
    store.close();
  }
});
function diskFixture() {
  mkdirSync("artifacts/reward-tests", { recursive: true });
  const path = `artifacts/reward-tests/${randomUUID()}.sqlite`;
  return { path, ...fixture(path) };
}
test("redemption history and balance survive restart; price snapshots do not change", () => {
  const { store, user, path } = diskFixture();
  const item = store.createReward(user.id, { title: "原奖励", cost: 10 }),
    key = randomUUID();
  store.redeem(user.id, item.id, key);
  store.close();
  const db = new DatabaseSync(path);
  db.prepare("UPDATE reward_items SET title=?,cost=? WHERE id=?").run(
    "更新标题",
    18,
    item.id,
  );
  db.close();
  const reopened = createStore(path);
  try {
    assert.equal(reopened.authenticate("reward-test-password")?.id, user.id);
    reopened.redeem(user.id, item.id, key);
    const state = reopened.dashboard(user.id);
    assert.equal(state.stats.coins, 10);
    assert.equal(state.redemptions.length, 1);
    assert.equal(state.redemptions[0].title, "原奖励");
    assert.equal(state.redemptions[0].cost, 10);
  } finally {
    reopened.close();
  }
});
test("a debit failure rolls back redemption history and preserves all balances", () => {
  const { store, user, path } = diskFixture();
  const item = store.createReward(user.id, { title: "事务验证", cost: 10 });
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TRIGGER fail_redemption_debit BEFORE INSERT ON ledger WHEN NEW.source LIKE 'redeem:%' BEGIN SELECT RAISE(ABORT,'injected debit failure'); END;",
  );
  db.close();
  try {
    const before = store.exportData(user.id).tables;
    assert.throws(
      () => store.redeem(user.id, item.id, randomUUID()),
      /injected debit failure/,
    );
    assert.deepEqual(store.exportData(user.id).tables, before);
  } finally {
    store.close();
  }
});

import { createApp } from "../server/app.ts";
test("reward HTTP preserves LV5 gating, validation and idempotency after competing requests", async () => {
  const { store, user } = fixture();
  const app = createApp(store);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const cookie = `earth_session=${store.createSession(user.id)}`;
  const post = (path: string, body: unknown, origin?: string) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        ...(origin ? { Origin: origin } : {}),
      },
      body: JSON.stringify(body),
    });
  try {
    assert.equal(
      (await post("/rewards", { title: "测试", cost: 1 })).status,
      403,
    );
    for (let i = 0; i < 16; i++) {
      const t = store.createTask(user.id, {
        title: `隔离任务${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      store.completeTask(user.id, t.id);
    }
    assert.equal(store.dashboard(user.id).stats.level, 5);
    assert.equal(
      (await post("/rewards", { title: "测试", cost: 1.5 })).status,
      400,
    );
    assert.equal(
      (
        await post(
          "/rewards",
          { title: "越权", cost: 1 },
          "https://other.invalid",
        )
      ).status,
      403,
    );
    const item = await (
      await post("/rewards", { title: "并发兑换", cost: 10 })
    ).json();
    const key = randomUUID();
    const results = await Promise.all([
      post(`/rewards/${item.id}/redeem`, { requestKey: key }),
      post(`/rewards/${item.id}/redeem`, { requestKey: key }),
    ]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200],
    );
    assert.equal(store.dashboard(user.id).redemptions.length, 1);
    const other = store.createReward(user.id, { title: "另一个奖励", cost: 5 });
    assert.equal(
      (await post(`/rewards/${other.id}/redeem`, { requestKey: key })).status,
      409,
    );
    const expensive = store.createReward(user.id, {
      title: "昂贵奖励",
      cost: 100000,
    });
    assert.equal(
      (
        await post(`/rewards/${expensive.id}/redeem`, {
          requestKey: randomUUID(),
        })
      ).status,
      400,
    );
    assert.equal(store.dashboard(user.id).stats.coins, 330);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});
