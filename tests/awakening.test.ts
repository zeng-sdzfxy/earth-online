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
  constraints: "每天只能学习半小时",
  availableMinutes: 30,
  sleepHours: 7,
};
const assessment = {
  summary: "从稳定行动开始",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "以回答为初始参考" }]),
  ),
  talent: {
    name: "循序探索者",
    description: "适合通过小项目积累专业能力",
    attribute: "professional",
    strength: 80,
  },
  route: {
    title: "完成第一个小项目",
    description: "按照每天半小时安排",
    horizon: "三个月",
    steps: ["掌握基础", "练习一个功能", "完成一个项目"],
  },
};

test("assessment validates all eleven dimensions; awakening records analysis and draws once with no-talent probability", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "宿主",
    password: "test-password-2026",
    timezone: "Asia/Shanghai",
    attributes: { language: 40 },
  });
  let draws = 0;
  const provider = {
    status: () => ({
      configured: true,
      region: "beijing",
      model: "test",
      source: "test",
    }),
    json: async () => assessment,
    chat: async () => "测试回复",
  };
  const service = new SystemService(store, provider, () => {
    draws++;
    return 20;
  });
  await service.assess(user.id, answers);
  const first = service.awaken(user.id);
  assert.equal(first.quality, 71);
  assert.equal(service.awaken(user.id).quality, 71);
  assert.equal(draws, 1);
  assert.equal(
    store.dashboard(user.id).attributes.find((a) => a.key === "language")
      ?.previous,
    40,
  );
  assert.equal(
    store.dashboard(user.id).goals.length,
    0,
    "AI proposal is not an approved goal",
  );
  service.approveRoute(user.id);
  service.approveRoute(user.id);
  assert.equal(store.dashboard(user.id).goals.length, 1);
  store.close();
});

test("model failure preserves interview without fabricating scores or talent", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "宿主",
    password: "test-password-2026",
    timezone: "UTC",
    attributes: {},
  });
  const provider = {
    status: () => ({
      configured: false,
      region: "beijing",
      model: "test",
      source: "none",
    }),
    json: async () => {
      throw new Error("未连接模型");
    },
    chat: async () => "",
  };
  const service = new SystemService(store, provider);
  await assert.rejects(service.assess(user.id, answers), /未连接模型/);
  assert.equal(service.state(user.id).profile.answers?.availableMinutes, 30);
  assert.equal(service.state(user.id).profile.assessment, null);
  assert.throws(() => service.awaken(user.id), /先完成/);
  store.close();
});
