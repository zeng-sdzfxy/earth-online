import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { ATTRIBUTES } from "../src/shared.ts";
function fixture() {
  let now = new Date("2026-10-26T04:00:00Z");
  const store = createStore(":memory:", () => now);
  const user = store.createUser({
    nickname: "local",
    password: "local-test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  store.system.saveAnswers(user.id, {
    scales: {},
    background: "Student",
    direction: "Learn",
    interests: "",
    constraints: "",
    availableMinutes: 45,
    sleepHours: 7,
  });
  store.system.saveAssessment(user.id, {
    summary: "test",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, { score: 60, reason: "test" }]),
    ),
    talent: {
      name: "test",
      description: "test",
      attribute: "learning",
      strength: 60,
    },
    route: {
      title: "Learn",
      description: "test",
      horizon: "month",
      steps: ["read"],
    },
  });
  const goal = store.createGoal(user.id, {
    title: "Learn",
    description: "",
    targetDate: "",
  });
  store.system.approve(user.id, goal.id);
  return {
    store,
    user,
    advance: () => {
      now = new Date(now.getTime() + 86400000);
    },
  };
}
test("one daily random encounter persists its offer, rejection and acceptance across repeated requests", () => {
  const { store, user } = fixture();
  try {
    const p = store.companionLocal.event(user.id, "view");
    assert.equal(p.status, "pending");
    assert.equal(store.dashboard(user.id).tasks.length, 0);
    assert.deepEqual(store.companionLocal.event(user.id, "view"), p);
    const a = store.companionLocal.event(user.id, "accept");
    assert.equal(a.status, "accepted");
    store.companionLocal.event(user.id, "accept");
    assert.equal(store.dashboard(user.id).tasks.length, 1);
    store.completeTask(user.id, a.id);
    store.completeTask(user.id, a.id);
    assert.equal(store.dashboard(user.id).stats.coins, 5);
    assert.throws(() => store.companionLocal.event(user.id, "reject"));
  } finally {
    store.close();
  }
});

test("next-day publication reserves rescheduled commitments and adjustment preserves them", () => {
  const { store, user, advance } = fixture();
  try {
    const draft = {
      title: "Reserved lesson",
      attribute: "learning",
      difficulty: "easy" as const,
      minutes: 10,
      rationale: "test",
    };
    store.issueQuests(
      user.id,
      [draft],
      "2026-10-26",
      "",
      store.system.profile(user.id).goalId!,
    );
    const prior = store.dashboard(user.id).tasks[0];
    const reserved = store.companionLocal.reschedule(user.id, {
      taskId: prior.id,
      date: "2026-10-27",
      reason: "Move lesson",
    });
    advance();
    assert.throws(
      () =>
        store.issueQuests(
          user.id,
          [{ ...draft, title: "Too much", minutes: 40 }],
          "2026-10-27",
          "",
          store.system.profile(user.id).goalId!,
        ),
      /预算/,
    );
    store.issueQuests(
      user.id,
      [{ ...draft, title: "New lesson", minutes: 15 }],
      "2026-10-27",
      "",
      store.system.profile(user.id).goalId!,
    );
    store.issueQuests(
      user.id,
      [{ ...draft, title: "Adjusted lesson", minutes: 15 }],
      "2026-10-27",
      "Adjust",
      store.system.profile(user.id).goalId!,
    );
    assert.ok(store.dashboard(user.id).tasks.some((t) => t.id === reserved.id));
  } finally {
    store.close();
  }
});
test("declining an encounter cannot reroll or accept it later", () => {
  const { store, user } = fixture();
  try {
    store.companionLocal.event(user.id, "reject");
    assert.equal(
      store.companionLocal.event(user.id, "view").status,
      "rejected",
    );
    assert.throws(() => store.companionLocal.event(user.id, "accept"));
    assert.equal(store.dashboard(user.id).stats.exp, 0);
  } finally {
    store.close();
  }
});
test("reschedule clones only untouched system task, preserves reward, and future task cannot be completed early", () => {
  const { store, user } = fixture();
  try {
    store.issueQuests(
      user.id,
      [
        {
          title: "Original study",
          attribute: "learning",
          difficulty: "easy",
          minutes: 10,
          rationale: "test",
        },
      ],
      "2026-10-26",
      "",
      store.system.profile(user.id).goalId!,
    );
    const t = store.dashboard(user.id).tasks[0];
    const r = store.companionLocal.reschedule(user.id, {
      taskId: t.id,
      date: "2026-10-27",
      reason: "Tomorrow is better",
    });
    assert.equal(store.dashboard(user.id).tasks.length, 0);
    assert.equal(store.companionLocal.scheduled(user.id)[0].id, r.id);
    assert.throws(() => store.completeTask(user.id, r.id), /日期/);
    assert.throws(
      () =>
        store.companionLocal.reschedule(user.id, {
          taskId: t.id,
          date: "2026-10-28",
          reason: "repeat",
        }),
      /归档/,
    );
    assert.equal(store.dashboard(user.id).stats.coins, 0);
    assert.throws(() =>
      store.companionLocal.reschedule(user.id, {
        taskId: r.id,
        date: "2026-02-30",
        reason: "bad",
      }),
    );
  } finally {
    store.close();
  }
});
