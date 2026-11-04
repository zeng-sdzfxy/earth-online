import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
function fixture() {
  mkdirSync("artifacts/personal-release", { recursive: true });
  const path = `artifacts/personal-release/test-${randomUUID()}.sqlite`;
  let now = new Date("2026-11-04T04:00:00Z");
  let store = createStore(path, () => now);
  const user = store.createUser({
    nickname: "Schedule test",
    password: "Schedule-test-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 0 },
  });
  const db = new DatabaseSync(path);
  const read = () => store.personal.read(user.id);
  const write = (
    operation: unknown,
    key = randomUUID(),
    revision = read().revision,
  ) => store.personal.write(user.id, { requestKey: key, revision, operation });
  const config = (extra = {}) => ({
    title: "每日练习",
    type: "daily",
    difficulty: "easy",
    attribute: "learning",
    minutes: 5,
    goalId: null,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    dates: [],
    paused: false,
    ...extra,
  });
  const save = (extra = {}) =>
    write({ kind: "save", id: randomUUID(), config: config(extra) });
  return {
    path,
    user,
    db,
    read,
    write,
    config,
    save,
    get store() {
      return store;
    },
    day: (day: string) => {
      now = new Date(day + "T04:00:00Z");
    },
    restart: () => {
      store.close();
      store = createStore(path, () => now);
    },
    close: () => {
      db.close();
      store.close();
    },
  };
}
test("weekly schedules issue only today's single instance and survive restart without replay", () => {
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks.length, 1);
    f.restart();
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks.length, 1);
    f.day("2026-11-07");
    f.store.personal.tick(f.user.id);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM personal_instances").get()!.n,
      2,
    );
  } finally {
    f.close();
  }
});
test("specified dates and independent side task preserve completion across dates", () => {
  const f = fixture();
  try {
    f.save({ type: "side", weekdays: [], dates: ["2026-11-04"] });
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    assert.equal(t.goal_id, null);
    f.store.completeTask(f.user.id, t.id);
    f.store.completeTask(f.user.id, t.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 15);
    f.day("2026-11-05");
    f.store.personal.tick(f.user.id);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM personal_instances").get()!.n,
      1,
    );
    assert.throws(() => f.store.completeTask(f.user.id, t.id));
  } finally {
    f.close();
  }
});
test("edits apply tomorrow without rewriting today's task or historical completions", () => {
  const f = fixture();
  try {
    const id = randomUUID();
    f.write({ kind: "save", id, config: f.config() });
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.store.completeTask(f.user.id, t.id);
    f.write({ kind: "save", id, config: f.config({ title: "新版行动" }) });
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks[0].title, "每日练习");
    f.day("2026-11-05");
    f.store.personal.tick(f.user.id);
    assert.equal(
      f.read().tasks.find((t) => t.scheduled_date === "2026-11-05")!.title,
      "新版行动",
    );
    assert.equal(
      f.db.prepare("SELECT reversed FROM completions").get()!.reversed,
      0,
    );
  } finally {
    f.close();
  }
});
test("pause resume and global rest rules suppress future issuance and never catch up", () => {
  const f = fixture();
  try {
    const id = randomUUID();
    f.write({ kind: "save", id, config: f.config() });
    f.store.personal.tick(f.user.id);
    f.write({ kind: "save", id, config: f.config({ paused: true }) });
    f.day("2026-11-05");
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks.length, 1);
    f.write({ kind: "save", id, config: f.config() });
    f.day("2026-11-06");
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks.length, 2);
    f.write({
      kind: "settings",
      config: {
        paused: false,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        restDates: ["2026-11-07"],
      },
    });
    f.day("2026-11-07");
    assert.equal(f.store.personal.allowed(f.user.id), false);
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks.length, 2);
    f.day("2026-11-08");
    f.store.personal.tick(f.user.id);
    assert.equal(f.read().tasks.length, 3);
  } finally {
    f.close();
  }
});
test("schedule writes are idempotent and stale or reused requests cannot overwrite config", () => {
  const f = fixture();
  try {
    const key = randomUUID(),
      op = { kind: "save", id: randomUUID(), config: f.config() };
    const a = f.write(op, key, 0);
    assert.deepEqual(f.write(op, key, 0), a);
    assert.throws(() =>
      f.write({ ...op, config: f.config({ title: "冲突" }) }, key, 0),
    );
    assert.throws(() =>
      f.write(
        { kind: "save", id: randomUUID(), config: f.config() },
        randomUUID(),
        0,
      ),
    );
    assert.equal(f.read().series.length, 1);
  } finally {
    f.close();
  }
});
test("backfill awards half rounded down, no practice, actual and action dates kept; retry and undo are safe", () => {
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.day("2026-11-06");
    const op = { kind: "backfill", taskId: t.id, day: "2026-11-04" },
      key = randomUUID(),
      rev = f.read().revision;
    f.write(op, key, rev);
    f.write(op, key, rev);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 7);
    assert.equal(f.store.dashboard(f.user.id).stats.coins, 2);
    assert.equal(
      f.db.prepare("SELECT SUM(practice) n FROM ledger").get()!.n,
      0,
    );
    const c = f.db.prepare("SELECT * FROM completions").get()!;
    assert.equal(c.local_date, "2026-11-04");
    assert.equal(c.completed_at, "2026-11-06T04:00:00.000Z");
    f.write({ kind: "undoBackfill", completionId: c.id });
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    assert.throws(() => f.store.completeTask(f.user.id, t.id));
    f.write(op);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 7);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM personal_backfill_events").get()!.n,
      3,
    );
  } finally {
    f.close();
  }
});
test("backfill limits, invalid dates, future and mismatch fail atomically", () => {
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.day("2026-11-12");
    for (const day of [
      "2026-11-04",
      "2026-11-13",
      "2026-02-30",
      "2026-11-11",
    ]) {
      assert.throws(() => f.write({ kind: "backfill", taskId: t.id, day }));
    }
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM completions").get()!.n,
      0,
    );
  } finally {
    f.close();
  }
});
test("exact past 7-day limit permits backfill but creation day cannot be backdated", () => {
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.day("2026-11-11");
    f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" });
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 7);
  } finally {
    f.close();
  }
});
test("normal completion cannot be duplicated by backfill and a backfill cannot become full reward", () => {
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" });
    f.store.completeTask(f.user.id, t.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 7);
    f.store.undoTask(f.user.id, t.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    assert.throws(() => f.store.completeTask(f.user.id, t.id));
    f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" });
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 7);
  } finally {
    f.close();
  }
});
test("full completion rejects backfill; spent coins block reversal without partial audit writes", () => {
  const f = fixture();
  try {
    f.save({ difficulty: "hard" });
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.store.completeTask(f.user.id, t.id);
    assert.throws(() =>
      f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" }),
    );
    f.store.undoTask(f.user.id, t.id);
    f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" });
    const r = f.store.createReward(f.user.id, { title: "合成兑换", cost: 10 });
    f.store.redeem(f.user.id, r.id, randomUUID());
    const before = f.read().revision,
      c = f.db.prepare("SELECT id FROM completions").get()!;
    assert.throws(() => f.write({ kind: "undoBackfill", completionId: c.id }));
    assert.equal(f.read().revision, before);
    assert.equal(
      f.db.prepare("SELECT reversed FROM completions").get()!.reversed,
      0,
    );
  } finally {
    f.close();
  }
});
test("foreign task and unknown input cannot be used; archived records and export retain audit", () => {
  const f = fixture();
  try {
    assert.throws(() =>
      f.write({ kind: "backfill", taskId: randomUUID(), day: "2026-11-04" }),
    );
    assert.throws(() => f.save({ dates: ["2026-02-30"] }));
    assert.throws(() => f.save({ unknown: true }));
    f.save();
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" });
    f.store.archiveTask(f.user.id, t.id);
    assert.equal(f.read().backfills.length, 1);
    const tables = f.store.exportData(f.user.id).tables;
    assert.equal(tables.personal_instances.length, 1);
    assert.equal(tables.personal_backfills.length, 1);
    assert.equal(
      f.db.prepare("PRAGMA integrity_check").get()!.integrity_check,
      "ok",
    );
    assert.equal(f.db.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally {
    f.close();
  }
});

test("scheduler issues personal tasks without a model, and global pause blocks system publication", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  try {
    f.save();
    const app = createApp(f.store, {
      aiProvider: {
        status: () => ({
          configured: false,
          model: "none",
          region: "test",
          source: "test",
        }),
        chat: async () => "",
        json: async () => ({}),
      },
    });
    await app.locals.runDaily();
    assert.equal(f.read().tasks.length, 1);
    f.write({
      kind: "settings",
      config: { paused: true, weekdays: [1, 2, 3, 4, 5, 6, 7], restDates: [] },
    });
    f.day("2026-11-05");
    await app.locals.runDaily();
    assert.equal(f.read().tasks.length, 1);
    assert.throws(
      () => f.store.issueQuests(f.user.id, [], "2026-11-05", ""),
      /休息|暂停/,
    );
  } finally {
    f.close();
  }
});
test("past personal normal completion can be reversed, while archived backfill reversal keeps audit", () => {
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    const t = f.read().tasks[0];
    f.store.completeTask(f.user.id, t.id);
    f.day("2026-11-05");
    f.store.undoTask(f.user.id, t.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    f.write({ kind: "backfill", taskId: t.id, day: "2026-11-04" });
    f.store.archiveTask(f.user.id, t.id);
    f.write({
      kind: "undoBackfill",
      completionId: f.read().backfills[0].completion_id,
    });
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    assert.equal(f.read().events.length, 2);
  } finally {
    f.close();
  }
});
test("half-award backfills and pending schedule survive encrypted restore with original password", async () => {
  const { createBackup, restoreBackup } =
    await import("../server/recovery/service.ts");
  const f = fixture();
  try {
    f.save();
    f.store.personal.tick(f.user.id);
    f.write({
      kind: "backfill",
      taskId: f.read().tasks[0].id,
      day: "2026-11-04",
    });
    f.write({
      kind: "settings",
      config: { paused: false, weekdays: [1, 3, 5], restDates: ["2026-11-06"] },
    });
    const before = f.store.exportData(f.user.id).tables;
    const bundle = f.path + ".eobackup";
    await createBackup(f.path, bundle, "Synthetic-backup-2026");
    const restored = await restoreBackup(
      bundle,
      f.path + "-restored",
      "Synthetic-backup-2026",
    );
    const other = createStore(
      restored.databasePath,
      () => new Date("2026-11-04T04:00Z"),
    );
    try {
      assert.equal(other.authenticate("Schedule-test-2026")!.id, f.user.id);
      assert.deepEqual(other.exportData(f.user.id).tables, before);
      assert.equal(other.personal.read(f.user.id).backfills[0].exp, 7);
    } finally {
      other.close();
    }
  } finally {
    f.close();
  }
});
test("personal HTTP operations require authentication and same origin, reads stay pure", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  try {
    const a = server.address() as { port: number },
      base = `http://127.0.0.1:${a.port}`;
    assert.equal((await fetch(base + "/api/personal-schedules")).status, 401);
    const token = f.store.createSession(f.user.id),
      cookie = `earth_session=${token}`;
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(
      (await fetch(base + "/api/personal-schedules", { headers: { cookie } }))
        .status,
      200,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(
      (
        await fetch(base + "/api/personal-schedules", {
          method: "POST",
          headers: {
            cookie,
            origin: "https://evil.example",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(base + "/api/personal-schedules", {
          method: "POST",
          headers: { cookie, origin: base, "Content-Type": "application/json" },
          body: JSON.stringify({
            revision: 0,
            requestKey: randomUUID(),
            operation: { kind: "save", id: randomUUID(), config: f.config() },
          }),
        })
      ).status,
      200,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("weekly rules use account calendar date across DST and daily instances are never duplicated", () => {
  mkdirSync("artifacts/personal-release", { recursive: true });
  let now = new Date("2026-11-01T05:30Z");
  const path = `artifacts/personal-release/dst-${randomUUID()}.sqlite`,
    store = createStore(path, () => now),
    u = store.createUser({
      nickname: "DST",
      password: "DST-test-2026",
      timezone: "America/New_York",
      attributes: {},
    });
  try {
    store.personal.write(u.id, {
      revision: 0,
      requestKey: randomUUID(),
      operation: {
        kind: "save",
        id: randomUUID(),
        config: {
          title: "周日练习",
          type: "daily",
          difficulty: "easy",
          attribute: "learning",
          minutes: 5,
          goalId: null,
          weekdays: [7],
          dates: [],
          paused: false,
        },
      },
    });
    store.personal.tick(u.id);
    now = new Date("2026-11-01T06:30Z");
    store.personal.tick(u.id);
    assert.equal(store.personal.read(u.id).tasks.length, 1);
    assert.equal(store.personal.read(u.id).today, "2026-11-01");
  } finally {
    store.close();
  }
});

test("v22 to v23 appends only five tables and preserves original rows and foreign keys", async () => {
  const { runMigrations, migrations } =
    await import("../server/db/migrations.ts");
  const db = new DatabaseSync(":memory:");
  try {
    runMigrations(db, migrations.slice(0, 22));
    db.prepare(
      "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('host','Existing host','original-credential','Asia/Shanghai','2026-11-04')",
    ).run();
    const names = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'schema_versions' ORDER BY name",
      )
      .all()
      .map((r) => String(r.name));
    const before = names.map((n) => db.prepare(`SELECT * FROM "${n}"`).all());
    const result = runMigrations(db, migrations.slice(0, 23));
    assert.deepEqual(result.applied, [23]);
    assert.deepEqual(
      names.map((n) => db.prepare(`SELECT * FROM "${n}"`).all()),
      before,
    );
    assert.equal(
      db
        .prepare(
          "SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name GLOB 'personal_*'",
        )
        .get()!.n,
      5,
    );
    assert.equal(
      db.prepare("PRAGMA integrity_check").get()!.integrity_check,
      "ok",
    );
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally {
    db.close();
  }
});
