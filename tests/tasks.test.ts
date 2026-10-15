import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import type { Difficulty, TaskType } from "../src/shared.ts";
function fixture(path = ":memory:", clock = () => new Date()) {
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "任务测试",
    password: "task-test-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 42 },
  });
  const input = {
    title: "阅读十分钟",
    type: "side" as TaskType,
    difficulty: "normal" as Difficulty,
    attribute: "learning",
  };
  return { store, user, input };
}
test("task creation rejects invalid domain inputs before any data is written", () => {
  const { store, user, input } = fixture();
  try {
    const before = store.exportData(user.id).tables;
    for (const override of [
      { title: " " },
      { title: "x".repeat(161) },
      { type: "unknown" },
      { difficulty: "unknown" },
      { attribute: "unknown" },
    ])
      assert.throws(
        () =>
          store.createTask(user.id, { ...input, ...override } as typeof input),
        (e: unknown) => e instanceof DomainError && e.status === 400,
      );
    assert.throws(
      () => store.createTask("missing-user", input),
      (e: unknown) => e instanceof DomainError && e.status === 401,
    );
    assert.deepEqual(store.exportData(user.id).tables, before);
  } finally {
    store.close();
  }
});
test("archiving hides future actions but preserves completed history and rewards", () => {
  const { store, user, input } = fixture();
  try {
    const task = store.createTask(user.id, input);
    store.completeTask(user.id, task.id);
    const before = store.exportData(user.id).tables;
    assert.throws(
      () => store.archiveTask("foreign-user", task.id),
      /任务不存在/,
    );
    store.archiveTask(user.id, task.id);
    store.archiveTask(user.id, task.id);
    assert.equal(store.dashboard(user.id).tasks.length, 0);
    assert.throws(() => store.completeTask(user.id, task.id), /已归档/);
    const after = store.exportData(user.id).tables;
    assert.deepEqual(after.ledger, before.ledger);
    assert.deepEqual(after.completions, before.completions);
    assert.equal(store.dashboard(user.id).stats.exp, 30);
    assert.equal(
      store.dashboard(user.id).attributes.find((a) => a.key === "learning")
        ?.score,
      42,
    );
  } finally {
    store.close();
  }
});
test("completion and reversal both roll back when ledger append fails", () => {
  mkdirSync("artifacts/task-tests", { recursive: true });
  for (const operation of ["complete", "undo"]) {
    const path = `artifacts/task-tests/${randomUUID()}.sqlite`;
    const { store, user, input } = fixture(path);
    const task = store.createTask(user.id, input);
    if (operation === "undo") store.completeTask(user.id, task.id);
    const before = store.exportData(user.id).tables;
    const db = new DatabaseSync(path);
    db.exec(
      `CREATE TRIGGER fail_task_ledger BEFORE INSERT ON ledger WHEN NEW.source LIKE '${operation}:%' BEGIN SELECT RAISE(ABORT,'injected ledger failure'); END;`,
    );
    db.close();
    try {
      assert.throws(
        () =>
          operation === "complete"
            ? store.completeTask(user.id, task.id)
            : store.undoTask(user.id, task.id),
        /injected ledger failure/,
      );
      assert.deepEqual(store.exportData(user.id).tables, before);
    } finally {
      store.close();
    }
  }
});
test("restart retains revisions and local date boundaries without duplicate rewards", () => {
  mkdirSync("artifacts/task-tests", { recursive: true });
  const path = `artifacts/task-tests/${randomUUID()}.sqlite`;
  let now = new Date("2026-10-15T15:59:00Z");
  const { store, user, input } = fixture(path, () => now);
  const daily = store.createTask(user.id, { ...input, type: "daily" });
  const once = store.createTask(user.id, input);
  store.completeTask(user.id, daily.id);
  store.completeTask(user.id, once.id);
  store.undoTask(user.id, once.id);
  store.undoTask(user.id, once.id);
  store.completeTask(user.id, once.id);
  const before = store.exportData(user.id).tables;
  store.close();
  const reopened = createStore(path, () => now);
  try {
    assert.deepEqual(reopened.exportData(user.id).tables, before);
    reopened.completeTask(user.id, once.id);
    reopened.completeTask(user.id, daily.id);
    assert.equal(reopened.dashboard(user.id).stats.exp, 60);
    now = new Date("2026-10-15T16:01:00Z");
    reopened.completeTask(user.id, daily.id);
    reopened.completeTask(user.id, daily.id);
    const state = reopened.dashboard(user.id);
    assert.equal(state.stats.exp, 90);
    assert.equal(state.stats.coins, 30);
    assert.equal(state.stats.todayCompleted, 1);
    assert.equal(reopened.exportData(user.id).tables.completions.length, 3);
  } finally {
    reopened.close();
  }
});

import { createApp } from "../server/app.ts";
test("task HTTP retries grant once, reverse once and keep archived history", async () => {
  const { store, user, input } = fixture();
  const task = store.createTask(user.id, input);
  const server = createApp(store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    cookie = `earth_session=${store.createSession(user.id)}`;
  const request = (path: string, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        ...headers,
      },
      body: "{}",
    });
  try {
    assert.equal(
      (
        await fetch(base + `/tasks/${task.id}/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request(`/tasks/${task.id}/complete`, {
          Origin: "https://other.invalid",
        })
      ).status,
      403,
    );
    const completed = await Promise.all([
      request(`/tasks/${task.id}/complete`),
      request(`/tasks/${task.id}/complete`),
    ]);
    assert.deepEqual(
      completed.map((r) => r.status),
      [200, 200],
    );
    assert.equal(store.dashboard(user.id).stats.exp, 30);
    const undone = await Promise.all([
      request(`/tasks/${task.id}/undo`),
      request(`/tasks/${task.id}/undo`),
    ]);
    assert.deepEqual(
      undone.map((r) => r.status),
      [200, 200],
    );
    assert.equal(store.dashboard(user.id).stats.exp, 0);
    assert.equal((await request(`/tasks/${task.id}/complete`)).status, 200);
    assert.equal((await request(`/tasks/${task.id}/archive`)).status, 200);
    assert.equal((await request(`/tasks/${task.id}/archive`)).status, 200);
    assert.equal((await request(`/tasks/${task.id}/complete`)).status, 400);
    assert.equal((await request("/tasks/missing-task/complete")).status, 404);
    assert.equal(store.exportData(user.id).tables.ledger.length, 3);
    assert.equal(store.dashboard(user.id).stats.exp, 30);
    assert.equal(store.dashboard(user.id).tasks.length, 0);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});
