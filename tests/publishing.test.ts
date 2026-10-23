import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
import type { QuestDraft } from "../src/system/contracts.ts";
function fixture() {
  mkdirSync("artifacts/publishing-tests", { recursive: true });
  const path = `artifacts/publishing-tests/${randomUUID()}.sqlite`;
  let now = new Date("2026-10-23T04:00:00Z");
  const clock = () => now;
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Publishing test",
    password: "publishing-test-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 42 },
  });
  const goal = store.createGoal(user.id, {
    title: "Learn programming",
    description: "A small project",
    targetDate: "",
  });
  const db = new DatabaseSync(path);
  const answers = {
    scales: {},
    direction: "Learn",
    background: "Beginner",
    interests: "",
    constraints: "",
    availableMinutes: 30,
    sleepHours: 7,
  };
  db.prepare(
    "INSERT INTO system_profiles(user_id,answers_json,assessment_json,talent_json,route_status,goal_id,updated_at) VALUES(?,?,?,?,?,?,?)",
  ).run(
    user.id,
    JSON.stringify(answers),
    JSON.stringify({
      route: { title: "Project", description: "", horizon: "", steps: [] },
    }),
    JSON.stringify({
      ruleVersion: 2,
      rank: "D",
      attribute: "professional",
      bonusPercent: 2,
    }),
    "approved",
    goal.id,
    clock().toISOString(),
  );
  const draft: QuestDraft = {
    title: "Learn variables",
    attribute: "professional",
    difficulty: "normal",
    minutes: 10,
    rationale: "Small concrete step",
  };
  return {
    path,
    clock,
    store,
    user,
    goal,
    db,
    draft,
    advance: () => {
      now = new Date("2026-10-24T04:00:00Z");
    },
    close: () => {
      db.close();
      store.close();
    },
  };
}
const errorStatus = (status: number) => (e: unknown) =>
  e instanceof DomainError && e.status === status;
const day = "2026-10-23";
test("invalid and duplicate draft batches reject without tasks, batches or messages", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    const invalid = [
      [],
      Array.from({ length: 6 }, () => f.draft),
      [{ ...f.draft, title: " " }],
      [{ ...f.draft, attribute: "unknown" }],
      [{ ...f.draft, difficulty: "unknown" }],
      [{ ...f.draft, minutes: 1.5 }],
      [{ ...f.draft, rationale: "" }],
      [f.draft, { ...f.draft, title: ` ${f.draft.title} ` }],
    ];
    for (const drafts of invalid) {
      assert.throws(
        () => f.store.issueQuests(f.user.id, drafts as QuestDraft[], day, ""),
        errorStatus(502),
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    }
  } finally {
    f.close();
  }
});
test("model duplicate response fails before saving or issuing a success notice", async () => {
  const f = fixture();
  const provider = {
    status: () => ({
      configured: true,
      region: "beijing",
      model: "isolated",
      source: "test",
    }),
    json: async () => ({ tasks: [f.draft, f.draft] }),
    chat: async () => "test",
  };
  try {
    const before = f.store.exportData(f.user.id).tables;
    const service = new SystemService(f.store, provider, () => 80, f.clock);
    await assert.rejects(() => service.publish(f.user.id), errorStatus(502));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("daily retries across reopened stores keep original snapshots and only one success notice", () => {
  const f = fixture();
  try {
    f.store.issueQuests(f.user.id, [f.draft], day, "");
    const before = f.store.exportData(f.user.id).tables;
    const task = f.store.dashboard(f.user.id).tasks[0];
    assert.equal(task.exp, 31);
    assert.equal(task.coins, 10);
    const second = createStore(f.path, f.clock);
    try {
      second.issueQuests(
        f.user.id,
        [{ ...f.draft, title: "Different result" }],
        day,
        "",
      );
      assert.deepEqual(second.exportData(f.user.id).tables, before);
    } finally {
      second.close();
    }
    assert.equal(before.quest_batches.length, 1);
    assert.equal(before.system_messages.length, 1);
    assert.equal(before.ledger.length, 0);
  } finally {
    f.close();
  }
});
test("adjustment preserves completed rewards and archives only pending current system tasks", () => {
  const f = fixture();
  try {
    const legacy = f.store.createTask(f.user.id, {
      title: "Legacy action",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.store.issueQuests(
      f.user.id,
      [f.draft, { ...f.draft, title: "Pending action" }],
      day,
      "",
    );
    const completed = f.store
      .dashboard(f.user.id)
      .tasks.find((t) => t.title === f.draft.title)!;
    f.store.completeTask(f.user.id, completed.id);
    const before = f.store.exportData(f.user.id).tables;
    f.store.issueQuests(
      f.user.id,
      [{ ...f.draft, title: "Replacement", minutes: 20 }],
      day,
      "Less time",
    );
    const after = f.store.exportData(f.user.id).tables;
    assert.deepEqual(after.ledger, before.ledger);
    assert.deepEqual(after.completions, before.completions);
    const tasks = f.store.dashboard(f.user.id).tasks;
    assert.equal(tasks.length, 3);
    assert.equal(tasks.find((t) => t.id === completed.id)?.completed, true);
    assert.ok(tasks.find((t) => t.id === legacy.id));
    assert.equal(tasks.find((t) => t.id === completed.id)?.exp, 31);
    assert.equal(
      (after.tasks as { title: string; archived: number }[]).find(
        (t) => t.title === "Pending action",
      )?.archived,
      1,
    );
  } finally {
    f.close();
  }
});
test("publication rechecks budget, completed titles, batch cap and dates in its transaction", () => {
  const f = fixture();
  try {
    f.store.issueQuests(f.user.id, [f.draft], day, "");
    f.store.completeTask(f.user.id, f.store.dashboard(f.user.id).tasks[0].id);
    let before = f.store.exportData(f.user.id).tables;
    for (const drafts of [
      [f.draft],
      [{ ...f.draft, title: "Too long", minutes: 25 }],
    ]) {
      assert.throws(
        () => f.store.issueQuests(f.user.id, drafts, day, "Adjust"),
        errorStatus(502),
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    }
    for (let i = 0; i < 4; i++)
      f.store.issueQuests(
        f.user.id,
        [{ ...f.draft, title: `Adjust ${i}` }],
        day,
        "Adjust",
      );
    before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.issueQuests(f.user.id, [f.draft], day, "Adjust"),
      errorStatus(429),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.advance();
    assert.throws(
      () => f.store.issueQuests(f.user.id, [f.draft], day, ""),
      /新的任务日期/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("closed or foreign main goals cannot receive new system quests", () => {
  const f = fixture();
  try {
    f.store.finishGoal(f.user.id, f.goal.id);
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.issueQuests(f.user.id, [f.draft], day, ""),
      errorStatus(404),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(
      () => f.store.issueQuests("foreign", [f.draft], day, ""),
      errorStatus(401),
    );
  } finally {
    f.close();
  }
});
test("task and success-message failures roll back archiving, batch and snapshots", () => {
  for (const failure of ["task", "message"]) {
    const f = fixture();
    try {
      f.store.issueQuests(f.user.id, [f.draft], day, "");
      const before = f.store.exportData(f.user.id).tables;
      f.db.exec(
        failure === "task"
          ? "CREATE TRIGGER fail_publish BEFORE INSERT ON tasks WHEN NEW.title='Fail action' BEGIN SELECT RAISE(ABORT,'injected publication failure'); END;"
          : "CREATE TRIGGER fail_publish BEFORE INSERT ON system_messages BEGIN SELECT RAISE(ABORT,'injected publication failure'); END;",
      );
      assert.throws(
        () =>
          f.store.issueQuests(
            f.user.id,
            [
              { ...f.draft, title: "First new" },
              { ...f.draft, title: "Fail action" },
            ],
            day,
            "Adjust",
          ),
        /injected publication failure/,
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    } finally {
      f.close();
    }
  }
});
test("completion or main-goal changes during model generation reject stale publication", async () => {
  for (const change of ["completion", "goal"]) {
    const f = fixture();
    let release!: (value: unknown) => void;
    const raw = new Promise<unknown>((resolve) => {
      release = resolve;
    });
    const provider = {
      status: () => ({
        configured: true,
        region: "beijing",
        model: "isolated",
        source: "test",
      }),
      json: () => raw,
      chat: async () => "test",
    };
    try {
      f.store.issueQuests(f.user.id, [f.draft], day, "");
      const service = new SystemService(f.store, provider, () => 80, f.clock);
      const pending = service.publish(f.user.id, "Adjust after generation");
      if (change === "completion")
        f.store.completeTask(
          f.user.id,
          f.store.dashboard(f.user.id).tasks[0].id,
        );
      else {
        const goal = f.store.createGoal(f.user.id, {
          title: "New route",
          description: "",
          targetDate: "",
        });
        f.db
          .prepare("UPDATE system_profiles SET goal_id=? WHERE user_id=?")
          .run(goal.id, f.user.id);
      }
      const before = f.store.exportData(f.user.id).tables;
      release({ tasks: [f.draft] });
      await assert.rejects(
        () => pending,
        errorStatus(change === "completion" ? 502 : 409),
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    } finally {
      f.close();
    }
  }
});

import { createApp } from "../server/app.ts";
test("quest HTTP rejects duplicate model output atomically and preserves auth, CSRF and competing publish contracts", async () => {
  const f = fixture();
  let mode = "duplicate",
    calls = 0;
  let release!: (value: unknown) => void, started!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const waiting = new Promise<unknown>((resolve) => {
    release = resolve;
  });
  const provider = {
    status: () => ({
      configured: true,
      region: "beijing",
      model: "isolated",
      source: "test",
    }),
    json: async () => {
      calls++;
      if (mode === "duplicate") return { tasks: [f.draft, f.draft] };
      started();
      return waiting;
    },
    chat: async () => "test",
  };
  const server = createApp(f.store, {
    aiProvider: provider,
    systemOptions: { clock: f.clock },
  }).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/system/quests`;
  const cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (headers: Record<string, string> = {}) =>
    fetch(base, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        ...headers,
      },
      body: "{}",
    });
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.equal((await post({ Cookie: "" })).status, 401);
    assert.equal(
      (await post({ Origin: "https://foreign.invalid" })).status,
      403,
    );
    assert.equal(calls, 0);
    assert.equal((await post()).status, 502);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    mode = "pending";
    const first = post();
    await ready;
    assert.equal((await post()).status, 409);
    release({ tasks: [f.draft] });
    assert.equal((await first).status, 200);
    const after = f.store.exportData(f.user.id).tables;
    assert.equal(after.quest_batches.length, 1);
    assert.equal(after.system_messages.length, 1);
    assert.equal((await post()).status, 200);
    assert.equal(calls, 2);
    assert.deepEqual(f.store.exportData(f.user.id).tables, after);
  } finally {
    release?.({ tasks: [f.draft] });
    await new Promise<void>((resolve) => server.close(() => resolve()));
    f.close();
  }
});
