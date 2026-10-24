import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
import { GrowthReportService } from "../server/growth-report/service.ts";
function fixture() {
  const store = createStore(":memory:", () => new Date("2026-10-24T01:00:00Z"));
  const user = store.createUser({
    nickname: "report",
    password: "test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  for (let i = 0; i < 10; i++) {
    const t = store.createTask(user.id, {
      title: `task ${i}`,
      type: "side",
      attribute: "learning",
      difficulty: "normal",
    });
    store.completeTask(user.id, t.id);
  }
  return { store, user };
}
function provider(handler?: (c: any) => void) {
  return {
    status: () => ({
      configured: true,
      model: "mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "",
    json: async (_i: string, c: any) => {
      handler?.(c);
      return {
        summary: "仅为待核实解读",
        observations: [
          { text: "记录反映完成了行动", refs: [c.snapshot.evidence[0].id] },
        ],
        nextSteps: ["下次继续核对记录"],
        limitations: ["计划时长不是实际耗时"],
      };
    },
  };
}
test("growth report separates frozen facts and model interpretation, retains versions without reading conversations or memory", async () => {
  const { store, user } = fixture();
  try {
    store.system.message(user.id, "user", "never send this chat");
    store.memories.add(user.id, {
      content: "never send this memory",
      kind: "manual",
      sensitive: false,
    });
    let seen: any;
    const service = new GrowthReportService(
      store,
      provider((c) => (seen = c)),
    );
    const request = { days: 7, consent: true, requestKey: randomUUID() };
    const before = store.dashboard(user.id);
    const r = await service.generate(user.id, request);
    assert.equal(r.snapshot.facts.validCompletions, 10);
    assert.equal(r.snapshot.facts.netExp, 300);
    assert.equal(r.snapshot.facts.netCoins, 100);
    assert.ok(!JSON.stringify(seen).includes("never send"));
    assert.deepEqual(await service.generate(user.id, request), r);
    assert.equal(store.growthReports.list(user.id).length, 1);
    assert.deepEqual(store.dashboard(user.id), before);
    assert.equal(store.exportData(user.id).tables.growth_reports.length, 1);
  } finally {
    store.close();
  }
});
test("growth report consent LV3 unknown evidence and conflicting keys rejected without partial records", async () => {
  const { store, user } = fixture();
  try {
    const service = new GrowthReportService(store, provider());
    await assert.rejects(
      service.generate(user.id, {
        days: 7,
        consent: false,
        requestKey: randomUUID(),
      }),
    );
    const request = { days: 7, consent: true, requestKey: randomUUID() };
    await service.generate(user.id, request);
    await assert.rejects(
      service.generate(user.id, { ...request, days: 30 }),
      /标识/,
    );
    const bad = new GrowthReportService(store, {
      ...provider(),
      json: async () => ({
        summary: "x",
        observations: [{ text: "x", refs: ["forged"] }],
        nextSteps: ["x"],
        limitations: ["x"],
      }),
    });
    await assert.rejects(
      bad.generate(user.id, { ...request, requestKey: randomUUID() }),
      /证据|分析/,
    );
    assert.equal(store.growthReports.list(user.id).length, 1);
    const lowStore = createStore(":memory:");
    try {
      const u = lowStore.createUser({
        nickname: "low",
        password: "test-password",
        timezone: "UTC",
        attributes: {},
      });
      const lowService = new GrowthReportService(lowStore, provider());
      await assert.rejects(
        lowService.generate(u.id, { ...request, requestKey: randomUUID() }),
        /LV.3/,
      );
    } finally {
      lowStore.close();
    }
  } finally {
    store.close();
  }
});
