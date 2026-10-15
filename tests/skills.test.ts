import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createStore, DomainError } from "../server/store.ts";

function fixture(path = ":memory:") {
  const store = createStore(path);
  const user = store.createUser({
    nickname: "技能测试",
    password: "test-password-only",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  return { store, user };
}

test("skill levels reject invalid values without changing saved progress", () => {
  const { store, user } = fixture();
  try {
    store.updateSkill(user.id, "computer", 2);
    for (const level of [-1, 6, 1.5, NaN, Infinity]) {
      assert.throws(
        () => store.updateSkill(user.id, "computer", level),
        (error: unknown) =>
          error instanceof DomainError && error.status === 400,
      );
      assert.equal(
        store.dashboard(user.id).skills.find((s) => s.key === "computer")
          ?.level,
        2,
      );
    }
  } finally {
    store.close();
  }
});

test("skill prerequisites and reverse dependencies preserve progress and rewards", () => {
  const { store, user } = fixture();
  try {
    assert.throws(() => store.updateSkill(user.id, "python", 1), /前置技能/);
    assert.throws(
      () => store.updateSkill(user.id, "unknown", 1),
      (e: unknown) => e instanceof DomainError && e.status === 404,
    );
    assert.throws(
      () => store.updateSkill("missing-user", "computer", 1),
      (e: unknown) => e instanceof DomainError && e.status === 401,
    );
    store.updateSkill(user.id, "computer", 1);
    store.updateSkill(user.id, "python", 2);
    store.updateSkill(user.id, "python", 2);
    assert.throws(() => store.updateSkill(user.id, "computer", 0), /后续技能/);
    assert.equal(store.exportData(user.id).tables.skill_progress.length, 2);
    assert.equal(store.dashboard(user.id).stats.exp, 0);
    assert.equal(store.dashboard(user.id).stats.coins, 0);
    store.updateSkill(user.id, "python", 0);
    store.updateSkill(user.id, "computer", 0);
    assert.equal(
      store.dashboard(user.id).skills.find((s) => s.key === "python")
        ?.available,
      false,
    );
  } finally {
    store.close();
  }
});

test("skill progress and original account survive reopening an isolated database", () => {
  mkdirSync("artifacts/skill-tests", { recursive: true });
  const path = `artifacts/skill-tests/${randomUUID()}.sqlite`;
  const { store, user } = fixture(path);
  store.updateSkill(user.id, "computer", 5);
  store.updateSkill(user.id, "python", 3);
  const before = store.exportData(user.id).tables;
  store.close();
  const reopened = createStore(path);
  try {
    assert.equal(reopened.authenticate("test-password-only")?.id, user.id);
    assert.deepEqual(reopened.exportData(user.id).tables, before);
    assert.equal(
      reopened.dashboard(user.id).skills.find((s) => s.key === "algorithm")
        ?.available,
      true,
    );
  } finally {
    reopened.close();
  }
});

import { createApp } from "../server/app.ts";

test("skill HTTP contract preserves level gating, validation and saved progress", async () => {
  const { store, user } = fixture();
  const server = createApp(store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const cookie = `earth_session=${store.createSession(user.id)}`;
  const request = (key: string, level: number) =>
    fetch(`http://127.0.0.1:${address.port}/api/skills/${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ level }),
    });
  try {
    assert.equal((await request("computer", 1)).status, 403);
    // Earn LV10 only in the isolated fixture, never in the user's database.
    for (let i = 0; i < 75; i++) {
      const task = store.createTask(user.id, {
        title: `fixture-${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      store.completeTask(user.id, task.id);
    }
    assert.equal(store.dashboard(user.id).features.skills.unlocked, true);
    assert.equal((await request("python", 1)).status, 400);
    assert.equal((await request("computer", 1.5)).status, 400);
    assert.equal((await request("unknown", 1)).status, 404);
    assert.equal((await request("computer", 1)).status, 200);
    const before = store.exportData(user.id).tables;
    assert.equal((await request("computer", 1)).status, 200);
    assert.deepEqual(store.exportData(user.id).tables, before);
    assert.equal((await request("python", 2)).status, 200);
    assert.equal((await request("computer", 0)).status, 400);
    assert.equal(
      store.dashboard(user.id).skills.find((s) => s.key === "computer")?.level,
      1,
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    store.close();
  }
});
