import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createGoals } from "../server/goals/service.ts";
function fixture() {
  mkdirSync("artifacts/goal-tests", { recursive: true });
  const path = `artifacts/goal-tests/${randomUUID()}.sqlite`;
  const clock = () => new Date("2026-10-23T04:00:00Z");
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Goal test",
    password: "goal-test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const db = new DatabaseSync(path);
  // Import also verifies the new module is present before exercising store adapters.
  assert.equal(typeof createGoals, "function");
  const seedProfile = () =>
    db
      .prepare(
        "INSERT INTO system_profiles(user_id,assessment_json,talent_json,route_status,updated_at) VALUES(?,?,?,'pending',?)",
      )
      .run(
        user.id,
        JSON.stringify({
          route: {
            title: "Project",
            description: "Build something",
            horizon: "Three months",
            steps: ["Learn", "Build"],
          },
        }),
        JSON.stringify({
          ruleVersion: 2,
          rank: "D",
          attribute: "learning",
          bonusPercent: 2,
        }),
        clock().toISOString(),
      );
  return {
    store,
    user,
    db,
    path,
    clock,
    seedProfile,
    close: () => {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
const input = {
  title: " Goal ",
  description: "Original description",
  targetDate: "2024-02-29",
};
test("internal goal creation validates identity and dates without rewriting valid content", () => {
  const f = fixture();
  try {
    const g = f.store.createGoal(f.user.id, input);
    const goal = f.store.dashboard(f.user.id).goals.find((v) => v.id === g.id)!;
    assert.equal(goal.title, input.title);
    assert.equal(goal.target_date, "2024-02-29");
    f.store.createGoal(f.user.id, { ...input, targetDate: "" });
    const before = f.store.exportData(f.user.id).tables;
    for (const bad of [
      { ...input, title: " " },
      { ...input, title: "x".repeat(161) },
      { ...input, description: "x".repeat(2001) },
      ...[
        "2023-02-29",
        "2026-02-30",
        "2026-13-01",
        "2026-1-01",
        "nonsense",
      ].map((targetDate) => ({ ...input, targetDate })),
    ]) {
      assert.throws(() => f.store.createGoal(f.user.id, bad), status(400));
    }
    assert.throws(() => f.store.createGoal("missing", input), status(401));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("finishing a goal is idempotent and preserves tasks, history and awards without auto-completion", () => {
  const f = fixture();
  try {
    const g = f.store.createGoal(f.user.id, input);
    const t = f.store.createTask(f.user.id, {
      title: "Action",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
      goalId: g.id,
    });
    f.store.completeTask(f.user.id, t.id);
    assert.equal(f.store.dashboard(f.user.id).goals[0].status, "active");
    const before = f.store.exportData(f.user.id).tables;
    f.store.finishGoal(f.user.id, g.id);
    f.store.finishGoal(f.user.id, g.id);
    const after = f.store.exportData(f.user.id).tables;
    assert.deepEqual(
      after.goals.map((g) => ({ ...(g as Record<string, unknown>) })),
      before.goals.map((g) => ({
        ...(g as Record<string, unknown>),
        status: "completed",
      })),
    );
    for (const table of Object.keys(before).filter((t) => t !== "goals"))
      assert.deepEqual(after[table], before[table]);
    assert.throws(() => f.store.finishGoal("foreign", g.id), status(404));
    assert.throws(() => f.store.finishGoal(f.user.id, "missing"), status(404));
    assert.throws(
      () =>
        f.store.createTask(f.user.id, {
          title: "New",
          type: "side",
          difficulty: "easy",
          attribute: "learning",
          goalId: g.id,
        }),
      status(404),
    );
  } finally {
    f.close();
  }
});
test("route confirmation keeps consent, stale proposal rejection and restart idempotency", () => {
  const f = fixture();
  try {
    assert.throws(() => f.store.approveSystemRoute(f.user.id), status(400));
    f.seedProfile();
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.approveSystemRoute(f.user.id, "stale"),
      status(409),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    const g = f.store.approveSystemRoute(f.user.id, "initial");
    assert.deepEqual(f.store.approveSystemRoute(f.user.id, "initial"), g);
    const goal = f.store.dashboard(f.user.id).goals[0];
    assert.equal(
      goal.description,
      "Build something\n周期：Three months\n1. Learn\n2. Build",
    );
    const expected = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.approveSystemRoute(f.user.id, "initial"), g);
      assert.deepEqual(reopened.exportData(f.user.id).tables, expected);
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("switching route retains old goals and action history; failed profile approval rolls back all writes", () => {
  const f = fixture();
  try {
    f.seedProfile();
    const old = f.store.approveSystemRoute(f.user.id, "initial");
    const t = f.store.createTask(f.user.id, {
      title: "Old work",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
      goalId: old.id,
    });
    f.store.completeTask(f.user.id, t.id);
    f.store.system.proposeRoute(f.user.id, {
      title: "New route",
      description: "Next project",
      horizon: "Two months",
      steps: ["Review", "Build"],
    });
    const proposal = f.store.system.profile(f.user.id).routeProposalId;
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      `CREATE TRIGGER fail_goal_approval BEFORE UPDATE OF goal_id ON system_profiles WHEN NEW.goal_id<>OLD.goal_id AND (SELECT COUNT(*) FROM feedback)=0 BEGIN SELECT RAISE(ABORT,'approval fault'); END`,
    );
    assert.throws(
      () => f.store.approveSystemRoute(f.user.id, proposal),
      /approval fault/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.store.feedback(f.user.id, "bug", "Enable retry in isolated fixture");
    const result = f.store.approveSystemRoute(f.user.id, proposal);
    assert.notEqual(result.id, old.id);
    const after = f.store.exportData(f.user.id).tables;
    assert.equal(
      (after.goals as { id: string; status: string }[]).find(
        (g) => g.id === old.id,
      )!.status,
      "paused",
    );
    assert.deepEqual(after.tasks, before.tasks);
    assert.deepEqual(after.completions, before.completions);
    assert.deepEqual(after.ledger, before.ledger);
    const snapshot = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.approveSystemRoute(f.user.id, "initial"),
      status(409),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, snapshot);
    assert.deepEqual(f.store.approveSystemRoute(f.user.id, proposal), result);
  } finally {
    f.close();
  }
});
test("HTTP goal finish retains auth, CSRF, ownership errors and disabled manual creation", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (
    path: string,
    body: unknown = {},
    headers: Record<string, string> = { Cookie },
  ) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    const g = f.store.createGoal(f.user.id, input),
      before = f.store.exportData(f.user.id).tables;
    assert.equal((await post(`/goals/${g.id}/finish`, {}, {})).status, 401);
    assert.equal(
      (
        await post(
          `/goals/${g.id}/finish`,
          {},
          { Cookie, Origin: "https://foreign.invalid" },
        )
      ).status,
      403,
    );
    assert.equal((await post("/goals", input)).status, 403);
    assert.equal((await post("/goals/missing/finish")).status, 404);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.deepEqual(
      (
        await Promise.all([
          post(`/goals/${g.id}/finish`),
          post(`/goals/${g.id}/finish`),
        ])
      ).map((r) => r.status),
      [200, 200],
    );
    assert.equal(f.store.dashboard(f.user.id).goals[0].status, "completed");
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
