import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import { CompanionTaskService } from "../server/companion/tasks.ts";
function fixture() {
  let now = new Date("2026-10-25T04:00:00Z");
  const store = createStore(":memory:", () => now);
  const user = store.createUser({
    nickname: "Companion test",
    password: "companion-test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  store.system.saveAnswers(user.id, {
    scales: {},
    direction: "Programming",
    background: "Student",
    interests: "",
    constraints: "",
    availableMinutes: 45,
    sleepHours: 7,
  });
  store.system.saveAssessment(user.id, {
    summary: "Synthetic test",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, { score: 60, reason: "test" }]),
    ),
    talent: {
      name: "Test",
      description: "test",
      attribute: "learning",
      strength: 60,
    },
    route: {
      title: "Learn",
      description: "test",
      horizon: "one month",
      steps: ["A", "B"],
    },
  });
  const goal = store.createGoal(user.id, {
    title: "Learn",
    description: "",
    targetDate: "",
  });
  store.system.approve(user.id, goal.id);
  let calls = 0,
    context: any;
  const provider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    chat: async () => "",
    json: async (_i: string, c: unknown) => {
      calls++;
      context = c;
      return {
        tasks: [
          {
            title: "Read one lesson",
            attribute: "learning",
            difficulty: "easy",
            minutes: 10,
            rationale: "Small step",
          },
        ],
      };
    },
  };
  const service = new CompanionTaskService(store, provider, () => now);
  return {
    store,
    user,
    service,
    provider,
    calls: () => calls,
    context: () => context,
    setNow: (n: Date) => (now = n),
  };
}
test("companion draft previews exact rewards without publishing or sending chat/memories", async () => {
  const f = fixture();
  try {
    f.store.system.message(f.user.id, "user", "PRIVATE CHAT MUST NOT BE SENT");
    const p = await f.service.draft(f.user.id, {
      mode: "publish",
      reason: "",
      requestKey: randomUUID(),
    });
    assert.equal(p.status, "pending");
    assert.equal(p.tasks[0].exp, 15);
    assert.equal(p.tasks[0].coins, 5);
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
    assert.equal(f.store.dashboard(f.user.id).stats.coins, 0);
    assert.ok(!JSON.stringify(f.context()).includes("PRIVATE CHAT"));
    assert.ok(!("memories" in f.context()));
  } finally {
    f.store.close();
  }
});
test("approve twice publishes once, completing twice pays once, adjustment preserves completed", async () => {
  const f = fixture();
  try {
    const p = await f.service.draft(f.user.id, {
      mode: "publish",
      reason: "",
      requestKey: randomUUID(),
    });
    const result = f.service.decide(f.user.id, p.id, "approve");
    assert.equal(result.status, "approved");
    assert.equal(
      f.service.decide(f.user.id, p.id, "approve").status,
      "approved",
    );
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 1);
    const task = f.store.dashboard(f.user.id).tasks[0];
    f.store.completeTask(f.user.id, task.id);
    f.store.completeTask(f.user.id, task.id);
    assert.equal(f.store.dashboard(f.user.id).stats.coins, 5);
    f.provider.json = async () => ({
      tasks: [
        {
          title: "Practice one exercise",
          attribute: "learning",
          difficulty: "normal",
          minutes: 15,
          rationale: "Changed time",
        },
      ],
    });
    const adjustment = await f.service.draft(f.user.id, {
      mode: "adjust",
      reason: "今天时间减少",
      requestKey: randomUUID(),
    });
    f.service.decide(f.user.id, adjustment.id, "approve");
    const tasks = f.store.dashboard(f.user.id).tasks;
    assert.equal(tasks.filter((t) => t.completed).length, 1);
    assert.equal(tasks.length, 2);
    assert.equal(f.store.dashboard(f.user.id).stats.coins, 5);
  } finally {
    f.store.close();
  }
});
test("stale task snapshot, rejected draft, expiry and unknown ownership cannot publish", async () => {
  const f = fixture();
  try {
    const p = await f.service.draft(f.user.id, {
      mode: "publish",
      reason: "",
      requestKey: randomUUID(),
    });
    f.store.createTask(f.user.id, {
      title: "Concurrent task",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    assert.throws(() => f.service.decide(f.user.id, p.id, "approve"), /变化/);
    const q = await f.service.draft(f.user.id, {
      mode: "publish",
      reason: "",
      requestKey: randomUUID(),
    });
    assert.equal(
      f.service.decide(f.user.id, q.id, "reject").status,
      "rejected",
    );
    assert.throws(() => f.service.decide(f.user.id, q.id, "approve"), /驳回/);
    const r = await f.service.draft(f.user.id, {
      mode: "publish",
      reason: "",
      requestKey: randomUUID(),
    });
    f.setNow(new Date("2026-10-25T04:11:00Z"));
    assert.throws(() => f.service.decide(f.user.id, r.id, "approve"), /过期/);
    assert.throws(() => f.service.decide(randomUUID(), r.id, "approve"));
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 1);
  } finally {
    f.store.close();
  }
});
test("draft errors and invalid model data leave existing tasks untouched; single-flight and idempotent draft", async () => {
  const f = fixture();
  try {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r)),
      original = f.provider.json;
    f.provider.json = async (i, c) => {
      await gate;
      return original(i, c);
    };
    const input = {
      mode: "publish" as const,
      reason: "",
      requestKey: randomUUID(),
    };
    const running = f.service.draft(f.user.id, input);
    await assert.rejects(
      f.service.draft(f.user.id, { ...input, requestKey: randomUUID() }),
      /生成/,
    );
    release();
    const p = await running;
    assert.equal((await f.service.draft(f.user.id, input)).id, p.id);
    assert.equal(f.calls(), 1);
    f.provider.json = async () => {
      throw Error("provider offline");
    };
    await assert.rejects(
      f.service.draft(f.user.id, { ...input, requestKey: randomUUID() }),
      /offline/,
    );
    f.provider.json = async () => ({
      tasks: [
        {
          title: "Invalid",
          attribute: "learning",
          difficulty: "easy",
          minutes: 100,
          rationale: "too long",
        },
      ],
    });
    await assert.rejects(
      f.service.draft(f.user.id, { ...input, requestKey: randomUUID() }),
      /预算/,
    );
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
  } finally {
    f.store.close();
  }
});
