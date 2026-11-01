import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createReports } from "../server/reports/service.ts";
import { createLedger } from "../server/ledger/service.ts";
import { dateInZone } from "../server/domain/rules.ts";

function fixture(timezone = "Asia/Shanghai", instant = "2026-01-01T16:30:00Z") {
  mkdirSync("artifacts/report-tests", { recursive: true });
  const path = `artifacts/report-tests/${randomUUID()}.sqlite`;
  let now = new Date(instant);
  const clock = () => now;
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Report test",
    password: "report-test-password",
    timezone,
    attributes: { learning: 42 },
  });
  const db = new DatabaseSync(path);
  const ledger = createLedger(db, {
    requireUser: store.getUser,
    clock,
    today: (id) => dateInZone(clock(), store.getUser(id).timezone),
  });
  const reports = createReports(db, {
    requireUser: store.getUser,
    clock,
    ledger,
  });
  const task = (type: "daily" | "side" = "daily", goalId?: string) =>
    store.createTask(user.id, {
      title: randomUUID(),
      type,
      difficulty: "easy",
      attribute: "learning",
      goalId,
    });
  return {
    path,
    store,
    user,
    db,
    clock,
    reports,
    task,
    set: (value: string) => {
      now = new Date(value);
    },
    close: () => {
      db.close();
      store.close();
    },
  };
}

test("empty reports use local date, 30 inclusive dates and null unknown assessments without writes", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id);
    const r = f.reports.read(f.user.id);
    assert.equal(r.today, "2026-01-02");
    assert.equal(r.activity.length, 30);
    assert.deepEqual(r.activity[0], { date: "2025-12-04", count: 0, exp: 0 });
    assert.deepEqual(r.activity[29], { date: "2026-01-02", count: 0, exp: 0 });
    assert.deepEqual(r.stats, {
      exp: 0,
      coins: 0,
      level: 1,
      levelExp: 0,
      nextLevelExp: 100,
      totalCompleted: 0,
      todayCompleted: 0,
      streak: 0,
      longestStreak: 0,
      lastActionDate: null,
    });
    assert.equal(r.attributes.find((a) => a.key === "learning")?.score, 42);
    const unknown = r.attributes.find((a) => a.key === "fitness")!;
    assert.deepEqual(
      [unknown.score, unknown.previous, unknown.assessedAt, unknown.practice],
      [null, null, null, 0],
    );
    assert.deepEqual(f.reports.read(f.user.id), r);
    assert.deepEqual(f.store.exportData(f.user.id), before);
    assert.throws(
      () => f.reports.read("missing"),
      (e: unknown) => e instanceof DomainError && e.status === 401,
    );
  } finally {
    f.close();
  }
});

test("reports keep daily/once visibility and current goal counts while retaining archived action history", () => {
  const f = fixture();
  try {
    const goal = f.store.createGoal(f.user.id, {
      title: "Goal",
      description: "",
      targetDate: "",
    });
    const daily = f.task("daily", goal.id),
      once = f.task("side", goal.id),
      archived = f.task("side", goal.id);
    for (const t of [daily, once, archived])
      f.store.completeTask(f.user.id, t.id);
    f.store.archiveTask(f.user.id, archived.id);
    f.set("2026-01-02T16:30:00Z");
    const yesterday = f.task("side", goal.id),
      today = f.task("side", goal.id);
    f.db
      .prepare("UPDATE tasks SET origin='system', scheduled_date=? WHERE id=?")
      .run("2026-01-02", yesterday.id);
    f.db
      .prepare("UPDATE tasks SET origin='system', scheduled_date=? WHERE id=?")
      .run("2026-01-03", today.id);
    let r = f.reports.read(f.user.id);
    assert.deepEqual(
      r.tasks.map((t) => t.id),
      [today.id, once.id, daily.id],
    );
    assert.equal(r.tasks.find((t) => t.id === daily.id)?.completed, false);
    assert.equal(r.tasks.find((t) => t.id === once.id)?.completed, true);
    assert.deepEqual([r.goals[0].total, r.goals[0].done], [3, 1]);
    assert.deepEqual(
      [
        r.stats.totalCompleted,
        r.stats.todayCompleted,
        r.stats.streak,
        r.stats.exp,
      ],
      [3, 0, 1, 45],
    );
    assert.equal(r.activity[28].count, 3);
    f.store.completeTask(f.user.id, daily.id);
    f.store.undoTask(f.user.id, once.id);
    r = f.reports.read(f.user.id);
    assert.deepEqual(
      [
        r.stats.totalCompleted,
        r.stats.todayCompleted,
        r.stats.streak,
        r.stats.exp,
      ],
      [3, 1, 2, 45],
    );
    assert.deepEqual(
      [r.activity[28].count, r.activity[28].exp, r.activity[29].exp],
      [2, 30, 15],
    );
    assert.deepEqual([r.goals[0].total, r.goals[0].done], [3, 1]);
  } finally {
    f.close();
  }
});

test("streak starts today or yesterday, breaks on gaps and is not limited by the activity window", () => {
  const f = fixture();
  try {
    const daily = f.task();
    for (let i = 1; i <= 35; i++) {
      f.set(new Date(Date.UTC(2025, 11, i, 4)).toISOString());
      f.store.completeTask(f.user.id, daily.id);
    }
    let r = f.reports.read(f.user.id);
    assert.equal(r.stats.streak, 35);
    assert.equal(
      r.activity.reduce((n, d) => n + d.count, 0),
      30,
    );
    f.set("2026-01-05T04:00:00Z");
    assert.equal(f.reports.read(f.user.id).stats.streak, 35);
    f.set("2026-01-06T04:00:00Z");
    assert.equal(f.reports.read(f.user.id).stats.streak, 0);
    f.store.completeTask(f.user.id, daily.id);
    assert.equal(f.reports.read(f.user.id).stats.streak, 1);
  } finally {
    f.close();
  }
});

test("same-timestamp observations preserve insertion order and separate assessments from net practice", () => {
  const f = fixture();
  try {
    const t = f.task();
    f.store.completeTask(f.user.id, t.id);
    f.store.assess(f.user.id, { learning: 55 });
    f.store.assess(f.user.id, { learning: 65 });
    let a = f.reports
      .read(f.user.id)
      .attributes.find((a) => a.key === "learning")!;
    assert.deepEqual([a.score, a.previous, a.practice], [65, 55, 15]);
    f.store.undoTask(f.user.id, t.id);
    a = f.reports.read(f.user.id).attributes.find((a) => a.key === "learning")!;
    assert.deepEqual([a.score, a.previous, a.practice], [65, 55, 0]);
    assert.equal(f.store.exportData(f.user.id).tables.observations.length, 3);
  } finally {
    f.close();
  }
});

test("local calendar windows cross leap day and DST without dropping or repeating dates", () => {
  for (const [zone, instant, day, first] of [
    ["Asia/Shanghai", "2024-02-29T16:01:00Z", "2024-03-01", "2024-02-01"],
    ["America/New_York", "2026-03-08T07:01:00Z", "2026-03-08", "2026-02-07"],
    ["America/New_York", "2026-11-01T06:01:00Z", "2026-11-01", "2026-10-03"],
  ]) {
    const f = fixture(zone, instant);
    try {
      const t = f.task();
      f.store.completeTask(f.user.id, t.id);
      const r = f.reports.read(f.user.id);
      assert.equal(r.today, day);
      assert.equal(r.activity[0].date, first);
      assert.equal(new Set(r.activity.map((d) => d.date)).size, 30);
      assert.deepEqual(r.activity[29], { date: day, count: 1, exp: 15 });
    } finally {
      f.close();
    }
  }
});

test("report reads exclude foreign historical rows and work on a query-only connection", () => {
  const f = fixture();
  try {
    const t = f.task();
    f.store.completeTask(f.user.id, t.id);
    f.store.feedback(f.user.id, "bug", "Own feedback");
    const expected = f.reports.read(f.user.id);
    // Single-user schema forbids a second account. Seed foreign/orphan history
    // only in this isolated fixture, without relaxing any production constraint.
    const foreign = randomUUID();
    f.db.exec("PRAGMA foreign_keys=OFF");
    for (const table of [
      "tasks",
      "completions",
      "ledger",
      "observations",
      "feedback",
    ]) {
      const columns = (
        f.db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
      ).map((c) => c.name);
      const values = columns.map((c) =>
        ["id", "user_id", "source", "task_id"].includes(c) ? "?" : c,
      );
      const params = columns
        .filter((c) => ["id", "user_id", "source", "task_id"].includes(c))
        .map((c) => (c === "user_id" ? foreign : randomUUID()));
      f.db
        .prepare(
          `INSERT INTO ${table} (${columns.join(",")}) SELECT ${values.join(",")} FROM ${table} WHERE user_id=?`,
        )
        .run(...params, f.user.id);
    }
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec("PRAGMA query_only=ON");
    assert.deepEqual(f.reports.read(f.user.id), expected);
    assert.throws(
      () => f.reports.read(foreign),
      (e: unknown) => e instanceof DomainError && e.status === 401,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});

test("reopening and redemption preserve complete dashboard, export and independent action/ledger meanings", () => {
  const f = fixture();
  try {
    const t = f.task("side");
    f.store.completeTask(f.user.id, t.id);
    const reward = f.store.createReward(f.user.id, { title: "Rest", cost: 2 });
    f.store.redeem(f.user.id, reward.id, "report-retry");
    f.store.archiveTask(f.user.id, t.id);
    f.store.feedback(f.user.id, "suggestion", "Keep history");
    const expected = f.store.dashboard(f.user.id),
      exported = f.store.exportData(f.user.id);
    assert.deepEqual(
      [expected.stats.exp, expected.stats.coins, expected.stats.totalCompleted],
      [15, 3, 1],
    );
    assert.equal(expected.tasks.length, 0);
    assert.equal(expected.activity[29].count, 1);
    for (let i = 0; i < 2; i++) {
      const reopened = createStore(f.path, f.clock);
      try {
        assert.deepEqual(reopened.dashboard(f.user.id), expected);
        assert.deepEqual(reopened.exportData(f.user.id), exported);
      } finally {
        reopened.close();
      }
    }
  } finally {
    f.close();
  }
});

test("HTTP reports retain authentication, LV3 seal and net activity after concurrent completion/undo", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const get = () => fetch(base + "/dashboard", { headers: { Cookie } });
  try {
    assert.equal((await fetch(base + "/dashboard")).status, 401);
    for (let i = 0; i < 5; i++) {
      const t = f.store.createTask(f.user.id, {
        title: `Past ${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, t.id);
    }
    const boundary = f.task("side");
    let r = await (await get()).json();
    assert.equal(r.stats.level, 3);
    assert.equal(r.activity.length, 30);
    const snapshots = f.store.exportData(f.user.id).tables;
    await get();
    await get();
    assert.deepEqual(f.store.exportData(f.user.id).tables, snapshots);
    const post = (action: string, extra: Record<string, string> = {}) =>
      fetch(`${base}/tasks/${boundary.id}/${action}`, {
        method: "POST",
        headers: { Cookie, "Content-Type": "application/json", ...extra },
        body: "{}",
      });
    assert.equal(
      (await post("complete", { Origin: "https://foreign.invalid" })).status,
      403,
    );
    assert.deepEqual(
      (await Promise.all([post("complete"), post("complete")])).map(
        (r) => r.status,
      ),
      [200, 200],
    );
    r = await (await get()).json();
    assert.deepEqual(r.activity[29], {
      date: "2026-01-02",
      count: 6,
      exp: 315,
    });
    assert.equal((await post("undo")).status, 200);
    r = await (await get()).json();
    assert.deepEqual(r.activity[29], {
      date: "2026-01-02",
      count: 5,
      exp: 300,
    });
    const all = f.store.dashboard(f.user.id).tasks;
    f.store.undoTask(f.user.id, all.find((t) => t.title === "Past 0")!.id);
    r = await (await get()).json();
    assert.equal(r.stats.level, 2);
    assert.deepEqual(r.activity, []);
    assert.equal(f.store.dashboard(f.user.id).activity[29].exp, 240);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    f.close();
  }
});

test("legacy empty-string goal identifiers retain exact task association semantics", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "INSERT INTO goals(id,user_id,title,description,target_date,status,created_at) VALUES('',?,'Legacy goal','','','active',?)",
      )
      .run(f.user.id, f.clock().toISOString());
    const t = f.task("side");
    f.db.prepare("UPDATE tasks SET goal_id='' WHERE id=?").run(t.id);
    f.store.completeTask(f.user.id, t.id);
    const g = f.reports.read(f.user.id).goals.find((g) => g.id === "")!;
    assert.deepEqual([g.total, g.done], [1, 1]);
  } finally {
    f.close();
  }
});
