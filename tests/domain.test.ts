import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";

function fixture() {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "测试宿主",
    password: "a-secure-passphrase",
    timezone: "Asia/Shanghai",
    attributes: { learning: 40 },
  });
  return { store, user };
}

test("duplicate task completion grants EXP and coins only once", () => {
  const { store, user } = fixture();
  const task = store.createTask(user.id, {
    title: "学习",
    type: "daily",
    difficulty: "normal",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  store.completeTask(user.id, task.id);
  const state = store.dashboard(user.id);
  assert.equal(state.stats.exp, 30);
  assert.equal(state.stats.coins, 10);
  assert.equal(state.tasks[0].completed, true);
  assert.equal(
    state.attributes.find((a) => a.key === "learning")?.score,
    40,
    "game experience must not inflate assessed ability",
  );
  store.close();
});

test("redemption is idempotent and cannot overspend", () => {
  const { store, user } = fixture();
  const task = store.createTask(user.id, {
    title: "项目",
    type: "main",
    difficulty: "hard",
    attribute: "professional",
  });
  store.completeTask(user.id, task.id);
  const item = store.createReward(user.id, { title: "饮品", cost: 15 });
  store.redeem(user.id, item.id, "redemption-test-0001");
  store.redeem(user.id, item.id, "redemption-test-0001");
  assert.equal(store.dashboard(user.id).stats.coins, 5);
  assert.throws(
    () => store.redeem(user.id, item.id, "redemption-test-0002"),
    /系统币不足/,
  );
  assert.equal(store.dashboard(user.id).redemptions.length, 1);
  store.close();
});

test("undo reverses rewards and recompletion does not accumulate bonuses", () => {
  const { store, user } = fixture();
  const task = store.createTask(user.id, {
    title: "阅读",
    type: "side",
    difficulty: "normal",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  store.undoTask(user.id, task.id);
  assert.equal(store.dashboard(user.id).stats.exp, 0);
  assert.equal(store.dashboard(user.id).stats.coins, 0);
  store.completeTask(user.id, task.id);
  assert.equal(store.dashboard(user.id).stats.exp, 30);
  assert.equal(
    store.dashboard(user.id).achievements.filter((a) => a.unlocked).length,
    1,
  );
  store.close();
});

test("spent rewards prevent undo and leave completion intact", () => {
  const { store, user } = fixture();
  const task = store.createTask(user.id, {
    title: "阅读",
    type: "side",
    difficulty: "normal",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  const item = store.createReward(user.id, { title: "休息", cost: 10 });
  store.redeem(user.id, item.id, "redemption-test-0001");
  assert.throws(() => store.undoTask(user.id, task.id), /系统币已使用/);
  assert.equal(store.dashboard(user.id).tasks[0].completed, true);
  store.close();
});

test("ownership rejects foreign goals and tasks", () => {
  const { store, user } = fixture();
  const goal = store.createGoal(user.id, {
    title: "研究方向",
    description: "",
    targetDate: "",
  });
  assert.throws(
    () =>
      store.createTask("other-user", {
        title: "非法关联",
        type: "main",
        difficulty: "normal",
        attribute: "learning",
        goalId: goal.id,
      }),
    /目标不存在/,
  );
  const task = store.createTask(user.id, {
    title: "学习",
    type: "daily",
    difficulty: "normal",
    attribute: "learning",
  });
  assert.throws(() => store.completeTask("other-user", task.id), /任务不存在/);
  store.close();
});

test("daily completion follows user timezone, one-shot tasks stay done", () => {
  let now = new Date("2026-10-14T15:59:00Z");
  const store = createStore(":memory:", () => now);
  const user = store.createUser({
    nickname: "宿主",
    password: "a-secure-passphrase",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const daily = store.createTask(user.id, {
    title: "日常",
    type: "daily",
    difficulty: "easy",
    attribute: "learning",
  });
  const once = store.createTask(user.id, {
    title: "主线",
    type: "main",
    difficulty: "easy",
    attribute: "learning",
  });
  store.completeTask(user.id, daily.id);
  store.completeTask(user.id, once.id);
  now = new Date("2026-10-14T16:01:00Z");
  const state = store.dashboard(user.id);
  assert.equal(state.tasks.find((t) => t.id === daily.id)?.completed, false);
  assert.equal(state.tasks.find((t) => t.id === once.id)?.completed, true);
  store.completeTask(user.id, daily.id);
  assert.equal(store.dashboard(user.id).stats.exp, 45);
  store.close();
});

test("single-user setup and password verification", () => {
  const { store, user } = fixture();
  assert.equal(store.authenticate("wrong-password"), null);
  assert.equal(store.authenticate("a-secure-passphrase")?.id, user.id);
  assert.throws(
    () =>
      store.createUser({
        nickname: "第二人",
        password: "a-secure-passphrase",
        timezone: "UTC",
        attributes: {},
      }),
    /已经初始化/,
  );
  store.close();
});
