import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
function fixture() {
  mkdirSync("artifacts/random-events", { recursive: true });
  let now = new Date("2026-11-04T04:00:00Z");
  const path = `artifacts/random-events/${randomUUID()}.sqlite`;
  const store = createStore(path, () => now);
  const user = store.createUser({
    nickname: "Random test",
    password: "Random-test-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 0 },
  });
  const db = new DatabaseSync(path);
  db.prepare(
    "INSERT INTO system_profiles(user_id,answers_json,updated_at) VALUES(?,?,?)",
  ).run(user.id, JSON.stringify({ availableMinutes: 30 }), now.toISOString());
  const read = () => store.randomEvents.read(user.id);
  const write = (
    operation: unknown,
    revision = read().revision,
    requestKey = randomUUID(),
  ) => store.randomEvents.write(user.id, { revision, requestKey, operation });
  const configure = (enabled = true, intervalDays = 1) =>
    write({ kind: "configure", enabled, intervalDays, consent: enabled });
  const draw = () => write({ kind: "draw", day: read().today });
  return {
    path,
    store,
    user,
    db,
    read,
    write,
    configure,
    draw,
    advance: (s: string) => {
      now = new Date(s);
    },
    close() {
      db.close();
      store.close();
    },
  };
}
test("random events default off, GET read only, explicit consent and strict inputs", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.read().settings.enabled, false);
    assert.equal(f.read().records.length, 0);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(() => f.draw());
    assert.throws(() =>
      f.write({
        kind: "configure",
        enabled: true,
        intervalDays: 1,
        consent: false,
      }),
    );
    assert.throws(() => f.configure(true, 2));
    assert.throws(() =>
      f.write({ kind: "draw", day: f.read().today, reward: 999 }),
    );
  } finally {
    f.close();
  }
});
test("random result freezes catalog, source and timestamps; replay and refresh cannot reroll", () => {
  const f = fixture();
  try {
    f.configure();
    const rev = f.read().revision,
      key = randomUUID(),
      op = { kind: "draw", day: f.read().today };
    const result = f.write(op, rev, key),
      before = f.read();
    assert.deepEqual(f.write(op, rev, key), result);
    assert.equal(before.records.length, 1);
    const r = before.records[0];
    assert.equal(r.source.algorithm, "node:crypto.randomInt");
    assert.equal(r.source.catalog.length, 3);
    assert.deepEqual(r.offer, r.source.catalog[r.source.index]);
    assert.equal(Date.parse(r.expiresAt) - Date.parse(r.createdAt), 86400000);
    assert.equal(r.nextEligibleDay, "2026-11-05");
    assert.throws(() => f.draw());
    assert.deepEqual(f.read(), before);
    assert.throws(() => f.write({ kind: "draw", day: "2026-11-05" }, rev, key));
    const reopened = createStore(
      f.path,
      () => new Date("2026-11-04T04:00:00Z"),
    );
    try {
      assert.deepEqual(reopened.randomEvents.read(f.user.id), before);
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("rejection, closing and frequency changes retain frozen cooldown across local days", () => {
  const f = fixture();
  try {
    f.configure(true, 3);
    f.draw();
    const r = f.read().records[0];
    f.write({ kind: "reject", id: r.id, reason: "本次跳过" });
    f.configure(false);
    f.configure(true, 1);
    assert.throws(() => f.draw());
    f.advance("2026-11-06T15:59:59Z");
    assert.throws(() => f.draw());
    f.advance("2026-11-06T16:00:00Z");
    f.draw();
    assert.equal(f.read().records.length, 2);
    assert.equal(
      f.read().records.find((v) => v.id === r.id)!.reason,
      "本次跳过",
    );
    f.configure(true, 7);
    f.advance("2026-11-12T16:00:00Z");
    assert.throws(() => f.draw());
    f.advance("2026-11-13T16:00:00Z");
    f.draw();
    assert.equal(f.read().records.length, 3);
  } finally {
    f.close();
  }
});
test("expiry boundary and closed state block accept without changing frozen result", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.read().records[0];
    f.configure(false);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    f.configure();
    f.advance(r.expiresAt);
    assert.equal(f.read().records[0].expired, true);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    f.write({ kind: "reject", id: r.id, reason: "已过期" });
    assert.equal(f.read().records[0].status, "rejected");
    assert.deepEqual(f.read().records[0].source, r.source);
  } finally {
    f.close();
  }
});
test("accept respects budget and day; completion retry undo redo have one net reward", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.read().records[0],
      before = f.store.dashboard(f.user.id).stats;
    f.db
      .prepare("UPDATE system_profiles SET answers_json=? WHERE user_id=?")
      .run('{"availableMinutes":0}', f.user.id);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    f.db
      .prepare("UPDATE system_profiles SET answers_json=? WHERE user_id=?")
      .run('{"availableMinutes":5}', f.user.id);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: "2026-11-03" }),
    );
    f.write({ kind: "accept", id: r.id, day: f.read().today });
    const id = f.read().records[0].taskId!;
    assert.deepEqual(f.store.dashboard(f.user.id).stats, before);
    assert.equal(f.read().budget.remaining, 0);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    f.store.completeTask(f.user.id, id);
    f.store.completeTask(f.user.id, id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, before.exp + 15);
    assert.equal(f.store.dashboard(f.user.id).stats.coins, before.coins + 5);
    f.store.undoTask(f.user.id, id);
    assert.deepEqual(f.store.dashboard(f.user.id).stats, before);
    f.store.completeTask(f.user.id, id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, before.exp + 15);
    assert.throws(() =>
      f.write({ kind: "reschedule", id: r.id, day: f.read().today }),
    );
  } finally {
    f.close();
  }
});
test("unknown budget blocks accept; accepted tasks can be rescheduled while closed with same id", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.read().records[0];
    f.db
      .prepare("UPDATE system_profiles SET answers_json='{}' WHERE user_id=?")
      .run(f.user.id);
    assert.equal(f.read().budget.available, null);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    f.db
      .prepare("UPDATE system_profiles SET answers_json=? WHERE user_id=?")
      .run('{"availableMinutes":30}', f.user.id);
    f.write({ kind: "accept", id: r.id, day: f.read().today });
    const id = f.read().records[0].taskId;
    f.configure(false);
    f.advance("2026-11-05T04:00:00Z");
    f.write({ kind: "reschedule", id: r.id, day: f.read().today });
    assert.equal(f.read().records[0].taskId, id);
    assert.equal(f.read().records[0].task!.scheduledDate, f.read().today);
    f.store.archiveTask(f.user.id, id!);
    assert.throws(() =>
      f.write({ kind: "reschedule", id: r.id, day: f.read().today }),
    );
  } finally {
    f.close();
  }
});
test("stale requests, clock rollback and audit failure cannot create tasks or draws", () => {
  const f = fixture();
  try {
    f.configure();
    const rev = f.read().revision;
    f.draw();
    assert.throws(() => f.write({ kind: "draw", day: f.read().today }, rev));
    f.advance("2026-11-03T04:00:00Z");
    assert.throws(() => f.draw());
    assert.throws(() =>
      f.write({
        kind: "accept",
        id: f.read().records[0].id,
        day: f.read().today,
      }),
    );
    f.advance("2026-11-04T04:00:00Z");
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER random_fault BEFORE INSERT ON random_event_operations BEGIN SELECT RAISE(ABORT,'fault'); END",
    );
    assert.throws(() =>
      f.write({
        kind: "accept",
        id: f.read().records[0].id,
        day: f.read().today,
      }),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});

test("random draw audit failure rolls back sampled record and cooldown", () => {
  const f = fixture();
  try {
    f.configure();
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER draw_fault BEFORE INSERT ON random_event_operations BEGIN SELECT RAISE(ABORT,'fault'); END",
    );
    assert.throws(() => f.draw());
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(f.read().nextEligibleDay, null);
  } finally {
    f.close();
  }
});
test("caps still allow close, rejection and existing accepted-task management", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.read().records[0];
    for (let revision = f.read().revision + 1; revision <= 1000; revision++)
      f.db
        .prepare("INSERT INTO random_event_operations VALUES(?,?,?,?,?,?)")
        .run(
          f.user.id,
          revision,
          randomUUID(),
          JSON.stringify({ operation: { kind: "fixture" } }),
          "{}",
          "2026-11-04T04:00:00Z",
        );
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    assert.throws(() => f.draw());
    f.configure(false);
    const rev = f.read().revision;
    f.configure(false);
    assert.equal(f.read().revision, rev);
    f.write({ kind: "reject", id: r.id, reason: "上限后仍能拒绝" });
    assert.equal(f.read().records[0].status, "rejected");
    assert.throws(() => f.configure());
  } finally {
    f.close();
  }
});
test("365 draw cap does not trap existing pending record or settings", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.db.prepare("SELECT * FROM random_event_records").get()!;
    for (let i = 1; i < 365; i++)
      f.db
        .prepare(
          "INSERT INTO random_event_records(id,user_id,local_date,next_eligible_day,snapshot_json,status,created_at,expires_at) VALUES(?,?,?,?,?,'rejected',?,?)",
        )
        .run(
          randomUUID(),
          f.user.id,
          new Date(Date.UTC(2025, 0, i)).toISOString().slice(0, 10),
          "2026-01-01",
          r.snapshot_json as string,
          r.created_at as string,
          r.expires_at as string,
        );
    f.advance("2026-11-05T04:00:00Z");
    assert.throws(() => f.draw(), /365/);
    f.configure(false);
    f.write({ kind: "reject", id: r.id, reason: "保留拒绝能力" });
    assert.equal(f.read().settings.enabled, false);
  } finally {
    f.close();
  }
});
test("v19 upgrade preserves existing rows and export/restart/encrypted restore retain result and original password", async () => {
  const { runMigrations, migrations } =
    await import("../server/db/migrations.ts");
  const { createBackup, restoreBackup } =
    await import("../server/recovery/service.ts");
  const path = `artifacts/random-events/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(
    db,
    migrations.filter((m) => m.version <= 19),
  );
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','UTC','2026-11-01')",
  );
  db.close();
  const old = createStore(path);
  try {
    assert.equal(old.readiness().schemaVersion, 27);
    assert.equal(old.randomEvents.read("old").records.length, 0);
    const check = new DatabaseSync(path);
    assert.equal(
      check.prepare("SELECT password_hash FROM users").get()!.password_hash,
      "unchanged",
    );
    check.close();
  } finally {
    old.close();
  }
  const f = fixture();
  try {
    f.configure();
    f.draw();
    f.write({
      kind: "accept",
      id: f.read().records[0].id,
      day: f.read().today,
    });
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(before.random_event_records.length, 1);
    const bundle = `artifacts/random-events/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Random-backup-2026");
    const restored = await restoreBackup(
      bundle,
      `artifacts/random-events/restored-${randomUUID()}`,
      "Random-backup-2026",
    );
    const store = createStore(
      restored.databasePath,
      () => new Date("2026-11-04T04:00:00Z"),
    );
    try {
      assert.equal(store.authenticate("Random-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, before);
      assert.deepEqual(store.randomEvents.read(f.user.id), f.read());
    } finally {
      store.close();
    }
  } finally {
    f.close();
  }
});
test("random HTTP is private, same origin, no-store, strict at LV1 and uses no AI", async () => {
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
    assert.equal((await fetch(base + "/api/random-events")).status, 401);
    const get = await fetch(base + "/api/random-events", {
      headers: { cookie },
    });
    assert.equal(get.status, 200);
    assert.equal(get.headers.get("cache-control"), "no-store");
    const body = {
      revision: 0,
      requestKey: randomUUID(),
      operation: {
        kind: "configure",
        enabled: true,
        intervalDays: 1,
        consent: true,
      },
    };
    const post = (data: unknown, origin = base) =>
      fetch(base + "/api/random-events", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    assert.equal((await post(body, "https://foreign.example")).status, 403);
    assert.equal((await post(body)).status, 200);
    assert.equal(
      (
        await post({
          ...body,
          revision: 1,
          requestKey: randomUUID(),
          operation: { kind: "draw", day: f.read().today, exp: 999 },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await post({
          ...body,
          revision: 1,
          requestKey: randomUUID(),
          operation: { kind: "draw", day: f.read().today },
        })
      ).status,
      200,
    );
    assert.equal(calls, 0);
    assert.equal(
      (await fetch(base + "/api/fixture/advance", { headers: { cookie } }))
        .status,
      404,
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("budget shares hidden tasks and system work, including completed archived work", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.read().records[0];
    const existing = f.store.createTask(f.user.id, {
      title: "已有计划",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.db.prepare("UPDATE tasks SET minutes=30 WHERE id=?").run(existing.id);
    assert.equal(f.read().budget.remaining, 0);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
    f.store.completeTask(f.user.id, existing.id);
    f.store.archiveTask(f.user.id, existing.id);
    assert.equal(f.read().budget.used, 30);
    assert.throws(() =>
      f.write({ kind: "accept", id: r.id, day: f.read().today }),
    );
  } finally {
    f.close();
  }
});

test("operation cap retains rescheduling and completion of an already accepted task", () => {
  const f = fixture();
  try {
    f.configure();
    f.draw();
    const r = f.read().records[0];
    f.write({ kind: "accept", id: r.id, day: f.read().today });
    const task = f.read().records[0].taskId!;
    for (let rev = f.read().revision + 1; rev <= 1000; rev++)
      f.db
        .prepare("INSERT INTO random_event_operations VALUES(?,?,?,?,?,?)")
        .run(
          f.user.id,
          rev,
          randomUUID(),
          JSON.stringify({ operation: { kind: "fixture" } }),
          "{}",
          "2026-11-04T04:00:00Z",
        );
    f.configure(false);
    f.advance("2026-11-05T04:00:00Z");
    f.write({ kind: "reschedule", id: r.id, day: f.read().today });
    assert.equal(f.read().records[0].taskId, task);
    f.store.completeTask(f.user.id, task);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 15);
    assert.equal(f.store.dashboard(f.user.id).stats.coins, 5);
  } finally {
    f.close();
  }
});
