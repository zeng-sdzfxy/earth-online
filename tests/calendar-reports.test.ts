import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { resolveCalendarWindow } from "../server/calendar-reports/window.ts";
function fixture(timezone = "Asia/Shanghai") {
  mkdirSync("artifacts/calendar-reports", { recursive: true });
  let now = new Date("2026-11-04T04:00:00Z");
  const path = `artifacts/calendar-reports/${randomUUID()}.sqlite`,
    store = createStore(path, () => now),
    user = store.createUser({
      nickname: "Calendar test",
      password: "Calendar-test-2026",
      timezone,
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  db.prepare(
    "INSERT INTO ledger(id,user_id,source,exp,local_date,created_at) VALUES(?,?,?,300,'2020-01-01','2020-01-01T00:00:00Z')",
  ).run(randomUUID(), user.id, randomUUID());
  const window = { kind: "week" as const, anchor: "2026-11-04" };
  const preview = (w: unknown = window) =>
    store.calendarReports.preview(user.id, w);
  const save = (
    w: unknown = window,
    key = randomUUID(),
    fingerprint = preview(w).fingerprint,
  ) =>
    store.calendarReports.save(user.id, {
      window: w,
      requestKey: key,
      expectedFingerprint: fingerprint,
      consent: true,
    });
  return {
    store,
    user,
    path,
    db,
    window,
    preview,
    save,
    advance: (s: string) => {
      now = new Date(s);
    },
    close() {
      db.close();
      store.close();
    },
  };
}
test("calendar windows distinguish Monday weeks, leap months, cross-year and current partial periods", () => {
  const now = new Date("2026-11-04T04:00:00Z");
  const week = resolveCalendarWindow(
    { kind: "week", anchor: "2026-01-01" },
    "Asia/Shanghai",
    now,
  );
  assert.equal(week.start, "2025-12-29");
  assert.equal(week.requestedEnd, "2026-01-04");
  assert.equal(week.days, 7);
  assert.equal(week.partial, false);
  const month = resolveCalendarWindow(
    { kind: "month", anchor: "2024-02-29" },
    "Asia/Shanghai",
    now,
  );
  assert.equal(month.start, "2024-02-01");
  assert.equal(month.end, "2024-02-29");
  assert.equal(month.days, 29);
  const current = resolveCalendarWindow(
    { kind: "month", anchor: "2026-11-01" },
    "Asia/Shanghai",
    now,
  );
  assert.equal(current.end, "2026-11-04");
  assert.equal(current.requestedEnd, "2026-11-30");
  assert.equal(current.partial, true);
  assert.equal(current.days, 4);
  assert.equal(
    resolveCalendarWindow(
      { kind: "week", anchor: "2026-11-04" },
      "Asia/Shanghai",
      now,
    ).start,
    "2026-11-02",
  );
});
test("strict dates, future anchors, backwards custom ranges and over-366 days are rejected", () => {
  const f = fixture();
  try {
    for (const w of [
      { kind: "month", anchor: "2025-02-29" },
      { kind: "week", anchor: "2026-11-05" },
      { kind: "custom", start: "2026-11-03", end: "2026-11-02" },
      { kind: "custom", start: "2025-01-01", end: "2026-11-04" },
      { kind: "custom", start: "2026-11-04", end: "2026-11-05" },
      { kind: "week", anchor: "2026-11-04", extra: true },
    ])
      assert.throws(() => f.preview(w));
    const w = f.preview({
      kind: "custom",
      start: "2024-01-01",
      end: "2024-12-31",
    });
    assert.equal(w.window.days, 366);
  } finally {
    f.close();
  }
});
test("preview is read only, zero scores stay zero and unrelated private archives are not read", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "INSERT INTO system_profiles(user_id,assessment_json,answers_json,updated_at) VALUES(?,'broken private assessment','broken private answers','now')",
      )
      .run(f.user.id);
    const before = f.store.exportData(f.user.id).tables,
      report = f.preview();
    assert.equal(report.ruleVersion, "calendar_facts_v1");
    assert.equal(report.facts.validCompletions, 0);
    assert.equal(report.facts.netExp, 0);
    assert.equal(report.facts.netCoins, 0);
    assert.equal(
      report.evidence.observations.find((r) => r.attribute === "learning")!
        .score,
      0,
    );
    assert.equal(report.activity.length, 3);
    assert.equal(report.facts.activeDays, 0);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("window completions and ledger net use local dates, archived completions and undo/redo revision", () => {
  const f = fixture();
  try {
    const t = f.store.createTask(f.user.id, {
      title: "合成学习",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, t.id);
    const first = f.preview();
    assert.equal(first.facts.validCompletions, 1);
    assert.equal(first.facts.netExp, 15);
    assert.equal(first.facts.practiceByAttribute.learning, 15);
    const saved = f.save();
    f.store.undoTask(f.user.id, t.id);
    assert.equal(f.preview().facts.validCompletions, 0);
    assert.equal(f.preview().facts.netExp, 0);
    assert.equal(
      f.store.calendarReports.detail(f.user.id, saved.id).snapshot.facts.netExp,
      15,
    );
    f.store.completeTask(f.user.id, t.id);
    f.store.archiveTask(f.user.id, t.id);
    const next = f.preview();
    assert.equal(next.facts.validCompletions, 1);
    assert.equal(next.evidence.completions[0].revision, 2);
    assert.equal(next.facts.netExp, 15);
    assert.deepEqual(
      f.store.calendarReports.detail(f.user.id, saved.id),
      saved,
    );
  } finally {
    f.close();
  }
});
test("saved-time observations respect offset instants and user timezone without mixing sources", () => {
  const f = fixture("America/New_York");
  try {
    for (const [stamp, score, source] of [
      ["2026-11-02T04:30:00Z", 13, "self_report"],
      ["2026-11-02T05:30:00Z", 0, "self_report"],
      ["2026-11-02T08:00:00+02:00", 25, "ai_initial_v1"],
      ["unknown", 40, "legacy"],
    ] as const)
      f.db
        .prepare("INSERT INTO observations VALUES(?,?,?,?,?,?)")
        .run(randomUUID(), f.user.id, "learning", score, source, stamp);
    const r = f.preview({
      kind: "custom",
      start: "2026-11-02",
      end: "2026-11-02",
    });
    assert.deepEqual(
      r.evidence.observations.map((o) => o.score),
      [0, 25],
    );
    assert.equal(r.evidence.observations[0].localDate, "2026-11-02");
    assert.notEqual(
      r.evidence.observations[0].source,
      r.evidence.observations[1].source,
    );
    assert.equal(r.omittedUnknownTimes.observations, 1);
    assert.equal(r.facts.netExp, 0);
  } finally {
    f.close();
  }
});
test("fingerprint save detects source/day change, replay freezes original and UUID cannot change window", () => {
  const f = fixture();
  try {
    const p = f.preview(),
      key = randomUUID(),
      saved = f.save(f.window, key, p.fingerprint);
    assert.deepEqual(f.save(f.window, key, p.fingerprint), saved);
    const t = f.store.createTask(f.user.id, {
      title: "变化",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, t.id);
    assert.throws(
      () => f.save(f.window, randomUUID(), p.fingerprint),
      /重新预览/,
    );
    assert.deepEqual(f.save(f.window, key, p.fingerprint), saved);
    assert.throws(
      () => f.save({ kind: "month", anchor: "2026-11-04" }, key),
      /请求标识/,
    );
    const fresh = f.preview();
    f.advance("2026-11-05T04:00:00Z");
    assert.throws(
      () => f.save(f.window, randomUUID(), fresh.fingerprint),
      /重新预览/,
    );
  } finally {
    f.close();
  }
});
test("save requires consent, never accepts client snapshots and fault rollback preserves business data", () => {
  const f = fixture();
  try {
    const p = f.preview(),
      input = {
        window: f.window,
        requestKey: randomUUID(),
        expectedFingerprint: p.fingerprint,
        consent: false,
      };
    assert.throws(() => f.store.calendarReports.save(f.user.id, input));
    assert.throws(() =>
      f.store.calendarReports.save(f.user.id, {
        ...input,
        consent: true,
        snapshot: p,
      }),
    );
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER report_fault BEFORE INSERT ON calendar_reports BEGIN SELECT RAISE(ABORT,'fault'); END",
    );
    assert.throws(() => f.save());
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("record limit refuses rather than truncating a successful report", () => {
  const f = fixture();
  try {
    f.db.exec("BEGIN");
    for (let i = 0; i < 2001; i++)
      f.db
        .prepare(
          "INSERT INTO ledger(id,user_id,source,exp,local_date,created_at) VALUES(?,?,?,0,'2026-11-04','2026-11-04T03:00:00Z')",
        )
        .run(randomUUID(), f.user.id, randomUUID());
    f.db.exec("COMMIT");
    assert.throws(() => f.preview(), /记录过多/);
    assert.equal(f.store.calendarReports.list(f.user.id).reports.length, 0);
  } finally {
    f.close();
  }
});
test("LV3 applies to preview save history detail, missing owner cannot access any report", () => {
  const f = fixture();
  try {
    const saved = f.save();
    f.db.prepare("DELETE FROM ledger WHERE user_id=?").run(f.user.id);
    for (const action of [
      () => f.preview(),
      () => f.save(),
      () => f.store.calendarReports.list(f.user.id),
      () => f.store.calendarReports.detail(f.user.id, saved.id),
    ])
      assert.throws(action, /LV.3/);
    assert.throws(() => f.store.calendarReports.detail("missing", saved.id));
  } finally {
    f.close();
  }
});

test("saving unchanged facts advances cutoff but never writes other business tables", () => {
  const f = fixture();
  try {
    const p = f.preview(),
      before = f.store.exportData(f.user.id).tables;
    f.advance("2026-11-04T05:00:00Z");
    const saved = f.save(f.window, randomUUID(), p.fingerprint);
    assert.equal(saved.snapshot.cutoff, "2026-11-04T05:00:00.000Z");
    assert.equal(saved.snapshot.fingerprint, p.fingerprint);
    const after = f.store.exportData(f.user.id).tables;
    for (const key of Object.keys(before))
      if (key !== "calendar_reports")
        assert.deepEqual(after[key], before[key], key);
  } finally {
    f.close();
  }
});
test("100 saved reports stops new saves but preserves preview detail and history", () => {
  const f = fixture();
  try {
    const first = f.save(),
      row = f.db.prepare("SELECT * FROM calendar_reports").get()!;
    for (let i = 1; i < 100; i++)
      f.db
        .prepare("INSERT INTO calendar_reports VALUES(?,?,?,?,?,?)")
        .run(
          randomUUID(),
          f.user.id,
          randomUUID(),
          row.request_json as string,
          row.snapshot_json as string,
          row.created_at as string,
        );
    assert.throws(() => f.save(), /100份/);
    assert.equal(f.store.calendarReports.list(f.user.id).reports.length, 100);
    assert.ok(f.preview().fingerprint);
    assert.deepEqual(
      f.store.calendarReports.detail(f.user.id, first.id),
      first,
    );
  } finally {
    f.close();
  }
});
test("v20 upgrade, restart, complete export and encrypted restore keep frozen reports and original password", async () => {
  const { runMigrations, migrations } =
      await import("../server/db/migrations.ts"),
    { createBackup, restoreBackup } =
      await import("../server/recovery/service.ts");
  const path = `artifacts/calendar-reports/v20-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(
    db,
    migrations.filter((m) => m.version <= 20),
  );
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','UTC','2020-01-01')",
  );
  db.close();
  const old = createStore(path);
  try {
    assert.equal(old.readiness().schemaVersion, 28);
    const c = new DatabaseSync(path);
    assert.equal(
      c.prepare("SELECT password_hash FROM users").get()!.password_hash,
      "unchanged",
    );
    assert.equal(
      c.prepare("SELECT COUNT(*) n FROM calendar_reports").get()!.n,
      0,
    );
    assert.equal(
      c.prepare("PRAGMA integrity_check").get()!.integrity_check,
      "ok",
    );
    c.close();
  } finally {
    old.close();
  }
  const f = fixture();
  try {
    const saved = f.save(),
      before = f.store.exportData(f.user.id).tables,
      bundle = `artifacts/calendar-reports/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Calendar-backup-2026");
    const restored = await restoreBackup(
        bundle,
        `artifacts/calendar-reports/restored-${randomUUID()}`,
        "Calendar-backup-2026",
      ),
      store = createStore(restored.databasePath);
    try {
      assert.equal(store.authenticate("Calendar-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, before);
      assert.deepEqual(
        store.calendarReports.detail(f.user.id, saved.id),
        saved,
      );
    } finally {
      store.close();
    }
    const reopened = createStore(f.path);
    try {
      assert.deepEqual(
        reopened.calendarReports.detail(f.user.id, saved.id),
        saved,
      );
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("calendar HTTP is private, LV3, same origin, no-store, strict and never calls models", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture();
  let calls = 0;
  const app = createApp(f.store, {
    aiProvider: {
      status: () => ({
        configured: true,
        model: "test",
        region: "test",
        source: "test",
      }),
      chat: async () => {
        calls++;
        throw Error("no AI");
      },
      json: async () => {
        calls++;
        throw Error("no AI");
      },
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address() as { port: number },
    base = `http://127.0.0.1:${address.port}`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  try {
    assert.equal((await fetch(base + "/api/calendar-reports")).status, 401);
    const p = await fetch(
      base + "/api/calendar-reports/preview?kind=week&anchor=2026-11-04",
      { headers: { cookie } },
    );
    assert.equal(p.status, 200);
    assert.equal(p.headers.get("cache-control"), "no-store");
    const snapshot = await p.json();
    const body = {
      window: f.window,
      requestKey: randomUUID(),
      expectedFingerprint: snapshot.fingerprint,
      consent: true,
    };
    const post = (data: unknown, origin = base) =>
      fetch(base + "/api/calendar-reports", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    assert.equal((await post(body, "https://foreign.example")).status, 403);
    assert.equal((await post({ ...body, reward: 999 })).status, 400);
    const response = await post(body);
    assert.equal(response.status, 200);
    const saved = await response.json();
    assert.equal(
      (
        await fetch(base + "/api/calendar-reports/" + saved.id, {
          headers: { cookie },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await fetch(
          base +
            "/api/calendar-reports/preview?kind=week&anchor=2026-11-04&extra=1",
          { headers: { cookie } },
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(base + "/api/calendar-reports/" + randomUUID(), {
          headers: { cookie },
        })
      ).status,
      404,
    );
    f.db.prepare("UPDATE ledger SET exp=0 WHERE user_id=?").run(f.user.id);
    assert.equal(
      (await fetch(base + "/api/calendar-reports", { headers: { cookie } }))
        .status,
      403,
    );
    assert.equal(calls, 0);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("future instants and unknown timestamps never masquerade as records before cutoff", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "INSERT INTO ledger(id,user_id,source,exp,local_date,created_at) VALUES(?,?,?,999,'2026-11-04','2026-11-04T05:00:00Z')",
      )
      .run(randomUUID(), f.user.id, randomUUID());
    f.db
      .prepare("INSERT INTO observations VALUES(?,?,?,?,?,?)")
      .run(
        randomUUID(),
        f.user.id,
        "learning",
        99,
        "self_report",
        "2026-11-04T05:00:00Z",
      );
    f.db
      .prepare("INSERT INTO observations VALUES(?,?,?,?,?,?)")
      .run(
        randomUUID(),
        f.user.id,
        "learning",
        80,
        "self_report",
        "2026-11-04",
      );
    const p = f.preview();
    assert.equal(p.facts.netExp, 0);
    assert.equal(p.evidence.observations.length, 1);
    assert.equal(p.evidence.observations[0].score, 0);
    assert.equal(p.omittedUnknownTimes.observations, 1);
  } finally {
    f.close();
  }
});

test("a concurrent completion between aggregate reads cannot produce a mixed fact snapshot", async () => {
  const { createCalendarReports } =
      await import("../server/calendar-reports/service.ts"),
    f = fixture();
  const task = f.store.createTask(f.user.id, {
      title: "并发行动",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    }),
    writer = createStore(f.path, () => new Date("2026-11-04T04:00:00Z"));
  let changed = false;
  try {
    const repo = createCalendarReports(f.db, {
      requireUser: () => f.user,
      transaction: (fn) => fn(),
      clock: () => {
        if (!changed) {
          changed = true;
          writer.completeTask(f.user.id, task.id);
        }
        return new Date("2026-11-04T04:00:00Z");
      },
    });
    const before = repo.preview(f.user.id, f.window);
    assert.equal(before.facts.validCompletions, 0);
    assert.equal(before.facts.netExp, 0);
    const after = f.preview();
    assert.equal(after.facts.validCompletions, 1);
    assert.equal(after.facts.netExp, 15);
  } finally {
    writer.close();
    f.close();
  }
});

test("legacy records with explicit local dates remain counted when exact saved instants are unknown", () => {
  const f = fixture();
  try {
    const task = f.store.createTask(f.user.id, {
      title: "旧记录保留当地日",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, task.id);
    f.db
      .prepare(
        "UPDATE tasks SET scheduled_date='2026-11-04',minutes=5,created_at='unknown' WHERE id=?",
      )
      .run(task.id);
    f.db
      .prepare("UPDATE completions SET completed_at='unknown' WHERE task_id=?")
      .run(task.id);
    f.db
      .prepare(
        "UPDATE ledger SET created_at='2026-11-04' WHERE user_id=? AND local_date='2026-11-04'",
      )
      .run(f.user.id);
    const r = f.preview();
    assert.equal(r.facts.validCompletions, 1);
    assert.equal(r.facts.activeDays, 1);
    assert.equal(r.facts.netExp, 15);
    assert.equal(r.facts.scheduledTasks, 1);
    assert.equal(r.facts.plannedMinutes, 5);
    assert.equal(r.evidence.completions[0].completedAt, "unknown");
  } finally {
    f.close();
  }
});
