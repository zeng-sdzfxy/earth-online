import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
const answers = {
  scales: Object.fromEntries(ATTRIBUTES.map((a) => [a.key, 2])),
  direction: "学习编程",
  background: "初学者",
  interests: "软件",
  constraints: "",
  availableMinutes: 30,
  sleepHours: 7,
};
const assessment = {
  summary: "测试评估",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "测试" }]),
  ),
  talent: {
    name: "探索者",
    description: "稳步学习",
    attribute: "professional",
    strength: 80,
  },
  route: {
    title: "完成小项目",
    description: "建立作品",
    horizon: "三个月",
    steps: ["学习基础", "完成作品"],
  },
};
async function fixture() {
  let now = new Date("2026-10-14T00:01:00Z"),
    calls = 0;
  const store = createStore(":memory:", () => now);
  const user = store.createUser({
    nickname: "宿主",
    password: "test-password-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const provider = {
    status: () => ({
      configured: true,
      region: "beijing",
      model: "test",
      source: "test",
    }),
    json: async (instruction: string) => {
      if (instruction.includes("初始画像")) return assessment;
      calls++;
      return {
        tasks: [
          {
            title: calls === 1 ? "学习变量" : "练习函数",
            attribute: "professional",
            difficulty: "normal",
            minutes: 15,
            rationale: "匹配主线",
          },
        ],
      };
    },
    chat: async () => "测试系统回复",
  };
  const service = new SystemService(
    store,
    provider,
    () => 20,
    () => now,
  );
  await service.assess(user.id, answers);
  service.awaken(user.id);
  service.approveRoute(user.id);
  return {
    store,
    user,
    service,
    calls: () => calls,
    advance: (date: string) => {
      now = new Date(date);
    },
  };
}
test("system daily publish deduplicates and applies fixed talent bonus", async () => {
  const f = await fixture();
  await f.service.publish(f.user.id);
  await f.service.publish(f.user.id);
  assert.equal(f.calls(), 1);
  const task = f.store.dashboard(f.user.id).tasks[0];
  assert.equal(task.exp, 31);
  assert.equal(task.coins, 10);
  f.store.completeTask(f.user.id, task.id);
  f.store.completeTask(f.user.id, task.id);
  assert.equal(f.store.dashboard(f.user.id).stats.exp, 31);
  f.store.close();
});
test("adjustment retains completed quests; previous day cannot earn rewards", async () => {
  const f = await fixture();
  await f.service.publish(f.user.id);
  const task = f.store.dashboard(f.user.id).tasks[0];
  f.store.completeTask(f.user.id, task.id);
  await f.service.publish(f.user.id, "任务太难，调整");
  assert.equal(f.store.dashboard(f.user.id).tasks.length, 2);
  assert.equal(
    f.store.dashboard(f.user.id).tasks.find((t) => t.id === task.id)?.completed,
    true,
  );
  const pending = f.store.dashboard(f.user.id).tasks.find((t) => !t.completed)!;
  f.advance("2026-10-14T16:01:00Z");
  assert.throws(() => f.store.completeTask(f.user.id, pending.id), /日期/);
  assert.equal(f.store.dashboard(f.user.id).stats.exp, 31);
  f.store.close();
});
test("08:00 scheduler creates one batch and does not create before local morning", async () => {
  const f = await fixture();
  f.advance("2026-10-13T23:59:00Z");
  await f.service.runDaily();
  assert.equal(f.calls(), 0);
  f.advance("2026-10-14T00:00:00Z");
  await f.service.runDaily();
  await f.service.runDaily();
  assert.equal(f.calls(), 1);
  f.store.close();
});
