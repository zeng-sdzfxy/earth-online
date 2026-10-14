import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
test("route review needs explicit approval, rejects stale consent and retains original goal", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "宿主",
    password: "test-password-2026",
    timezone: "UTC",
    attributes: {},
  });
  const route = {
    title: "原始主线",
    description: "建立基础",
    horizon: "三个月",
    steps: ["基础", "实践"],
  };
  store.system.saveAnswers(user.id, {
    scales: {},
    direction: "软件",
    background: "初学",
    interests: "",
    constraints: "",
    availableMinutes: 30,
    sleepHours: 7,
  });
  store.system.saveAssessment(user.id, {
    summary: "测试",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "测试" }]),
    ),
    talent: {
      name: "探索者",
      description: "测试",
      attribute: "learning",
      strength: 80,
    },
    route,
  });
  const provider = {
    status: () => ({
      configured: true,
      region: "beijing",
      model: "test",
      source: "test",
    }),
    json: async () => ({ route: { ...route, title: "调整后的主线" } }),
    chat: async () => "",
  };
  const service = new SystemService(store, provider);
  service.awaken(user.id);
  service.approveRoute(user.id);
  const original = store.dashboard(user.id).goals[0].id;
  await service.reviewRoute(user.id, "根据表现调整");
  assert.equal(store.dashboard(user.id).goals.length, 1);
  assert.equal(store.dashboard(user.id).goals[0].status, "active");
  assert.throws(() => service.approveRoute(user.id, "initial"), /最新/);
  const proposal = service.state(user.id).profile.routeProposalId;
  service.approveRoute(user.id, proposal);
  assert.equal(store.dashboard(user.id).goals.length, 2);
  assert.equal(
    store.dashboard(user.id).goals.find((g) => g.id === original)?.status,
    "paused",
  );
  store.close();
});
