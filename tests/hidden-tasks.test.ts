import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
function fixture() {
  mkdirSync("artifacts/hidden-tasks", { recursive: true });
  let now = new Date("2026-11-04T04:00:00Z");
  const path = `artifacts/hidden-tasks/${randomUUID()}.sqlite`,
    store = createStore(path, () => now),
    user = store.createUser({
      nickname: "Hidden tasks test",
      password: "HiddenTasks-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  db.prepare(
    "INSERT INTO system_profiles(user_id,answers_json,updated_at) VALUES(?,?,?)",
  ).run(user.id, JSON.stringify({ availableMinutes: 30 }), now.toISOString());
  const read = () => store.hiddenTasks.read(user.id);
  const write = (
    operation: unknown,
    revision = read().revision,
    key: string = randomUUID(),
  ) =>
    store.hiddenTasks.write(user.id, { revision, requestKey: key, operation });
  const configure = (
    enabled = true,
    rules = ["learning_reflection"],
    days = 30,
  ) =>
    write({
      kind: "configure",
      enabled,
      ruleKeys: rules,
      days,
      consent: enabled,
    });
  const check = () => write({ kind: "check" });
  const source = (attribute = "learning") => {
    const task = store.createTask(user.id, {
      title: "合成完成行动",
      type: "side",
      difficulty: "easy",
      attribute,
    });
    store.completeTask(user.id, task.id);
    return task.id;
  };
  return {
    path,
    store,
    user,
    db,
    read,
    write,
    configure,
    check,
    source,
    advance: (s: string) => {
      now = new Date(s);
    },
    close() {
      db.close();
      store.close();
    },
  };
}
test("hidden discovery is off by default, GET is read only and explicit records consent is required", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.read().settings.enabled, false);
    assert.deepEqual(f.read().records, []);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(() => f.check());
    assert.throws(() =>
      f.write({
        kind: "configure",
        enabled: true,
        ruleKeys: ["learning_reflection"],
        days: 30,
        consent: false,
      }),
    );
    assert.throws(() => f.configure(true, ["unknown"]));
  } finally {
    f.close();
  }
});
test("completion evidence and rule snapshots deduplicate discovery and rejected rules never reappear", () => {
  const f = fixture();
  try {
    const id = f.source();
    f.configure();
    const before = f.store.exportData(f.user.id).tables;
    f.check();
    assert.equal(f.read().records.length, 1);
    const r = f.read().records[0];
    assert.equal(r.evidence.taskId, id);
    assert.equal(r.rule.version, 1);
    assert.equal(r.status, "pending");
    f.check();
    assert.equal(f.read().records.length, 1);
    f.write({ kind: "reject", id: r.id, reason: "暂不需要" });
    f.check();
    assert.equal(f.read().records.length, 1);
    assert.equal(f.read().records[0].status, "rejected");
    const after = f.store.exportData(f.user.id).tables;
    for (const k in before)
      if (!k.startsWith("hidden_task_"))
        assert.deepEqual(after[k], before[k], k);
    f.source();
    f.check();
    assert.equal(f.read().records.length, 1);
  } finally {
    f.close();
  }
});
test("accept is one task without rewards, completion/undo/recompletion use the original ledger and reschedule keeps task id", () => {
  const f = fixture();
  try {
    f.source();
    f.configure();
    f.check();
    const r = f.read().records[0],
      stats = f.store.dashboard(f.user.id).stats;
    f.write({ kind: "accept", id: r.id, day: f.read().today });
    const accepted = f.read().records[0];
    assert.equal(accepted.status, "accepted");
    assert.ok(accepted.taskId);
    assert.deepEqual(f.store.dashboard(f.user.id).stats, stats);
    const task = f.store
      .dashboard(f.user.id)
      .tasks.find((t) => t.id === accepted.taskId)!;
    assert.equal(task.type, "side");
    assert.equal(task.origin, "event");
    assert.equal(task.minutes, 5);
    assert.equal(task.exp, 15);
    assert.equal(task.coins, 5);
    f.advance("2026-11-05T04:00:00Z");
    assert.throws(() => f.store.completeTask(f.user.id, task.id));
    f.write({ kind: "reschedule", id: r.id, day: f.read().today });
    assert.equal(f.read().records[0].taskId, task.id);
    f.store.completeTask(f.user.id, task.id);
    f.store.completeTask(f.user.id, task.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, stats.exp + 15);
    f.store.undoTask(f.user.id, task.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, stats.exp);
    f.store.completeTask(f.user.id, task.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, stats.exp + 15);
    f.check();
    assert.equal(f.read().records.length, 1);
  } finally {
    f.close();
  }
});
test("revocation, changed source revision, stale day, old module revision and budget changes block acceptance", () => {
  const f = fixture();
  try {
    const source = f.source();
    f.configure();
    f.check();
    const id = f.read().records[0].id;
    f.configure(false);
    assert.throws(() => f.write({ kind: "accept", id, day: f.read().today }));
    f.configure();
    assert.throws(() => f.write({ kind: "accept", id, day: f.read().today }));
    f.check();
    f.db
      .prepare("UPDATE system_profiles SET answers_json=? WHERE user_id=?")
      .run(JSON.stringify({ availableMinutes: 0 }), f.user.id);
    assert.throws(() => f.write({ kind: "accept", id, day: f.read().today }));
    f.db
      .prepare("UPDATE system_profiles SET answers_json=? WHERE user_id=?")
      .run(JSON.stringify({ availableMinutes: 30 }), f.user.id);
    assert.throws(() => f.write({ kind: "accept", id, day: "2026-11-03" }));
    f.store.undoTask(f.user.id, source);
    f.store.completeTask(f.user.id, source);
    assert.throws(() => f.write({ kind: "accept", id, day: f.read().today }));
    assert.equal(f.read().records[0].status, "pending");
  } finally {
    f.close();
  }
});
test("UUID retries and task creation faults roll back proposal status, task and audit together", () => {
  const f = fixture();
  try {
    f.source();
    f.configure();
    f.check();
    const id = f.read().records[0].id,
      rev = f.read().revision,
      key = randomUUID(),
      op = { kind: "accept", id, day: f.read().today };
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER hidden_fault BEFORE INSERT ON hidden_task_operations BEGIN SELECT RAISE(ABORT,'hidden task fault'); END",
    );
    assert.throws(() => f.write(op, rev, key), /hidden task fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("DROP TRIGGER hidden_fault");
    f.write(op, rev, key);
    f.write(op, rev, key);
    assert.equal(f.read().revision, rev + 1);
    assert.throws(() => f.write({ ...op, day: "2026-11-05" }, rev, key));
    assert.throws(() => f.write(op, rev));
  } finally {
    f.close();
  }
});
test("hidden budget reads only planned minutes, not unrelated assessment or talent JSON", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "UPDATE system_profiles SET assessment_json='not-json',talent_json='not-json' WHERE user_id=?",
      )
      .run(f.user.id);
    assert.equal(f.read().budget.available, 30);
  } finally {
    f.close();
  }
});
test("local window, future completions and revoked revisions do not fabricate evidence", () => {
  const f = fixture();
  try {
    f.advance("2026-10-28T04:00:00Z");
    f.source("professional");
    f.advance("2026-10-29T04:00:00Z");
    f.source("learning");
    f.advance("2026-11-05T04:00:00Z");
    f.source("fitness");
    f.advance("2026-11-04T04:00:00Z");
    f.configure(
      true,
      ["learning_reflection", "professional_notes", "fitness_reflection"],
      7,
    );
    f.check();
    assert.equal(f.read().records.length, 1);
    assert.equal(f.read().records[0].evidence.localDate, "2026-10-29");
    assert.equal(f.read().records[0].evidence.window!.start, "2026-10-29");
  } finally {
    f.close();
  }
});
test("read stays lock free and budget includes archived completion time and existing task reservations", () => {
  const f = fixture();
  try {
    f.source();
    f.configure();
    f.check();
    f.db.exec("BEGIN IMMEDIATE");
    try {
      assert.equal(f.read().records.length, 1);
    } finally {
      f.db.exec("ROLLBACK");
    }
    const t = f.store.createTask(f.user.id, {
      title: "占用当天预算",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.db
      .prepare(
        "UPDATE tasks SET origin='event',scheduled_date=?,minutes=30 WHERE id=?",
      )
      .run(f.read().today, t.id);
    f.store.completeTask(f.user.id, t.id);
    f.store.archiveTask(f.user.id, t.id);
    assert.equal(f.read().budget.remaining, 0);
    assert.throws(
      () =>
        f.write({
          kind: "accept",
          id: f.read().records[0].id,
          day: f.read().today,
        }),
      /时间/,
    );
  } finally {
    f.close();
  }
});
test("accepted task survives opt out, cannot be rescheduled after completion or archiving, and source snapshots stay frozen", () => {
  const f = fixture();
  try {
    f.source();
    f.configure();
    f.check();
    const r = f.read().records[0];
    f.write({ kind: "accept", id: r.id, day: f.read().today });
    const taskId = f.read().records[0].taskId!;
    f.configure(false);
    f.advance("2026-11-05T04:00:00Z");
    f.write({ kind: "reschedule", id: r.id, day: f.read().today });
    assert.equal(f.read().records[0].taskId, taskId);
    assert.deepEqual(f.read().records[0].evidence, r.evidence);
    f.store.completeTask(f.user.id, taskId);
    assert.throws(() =>
      f.write({ kind: "reschedule", id: r.id, day: f.read().today }),
    );
    f.store.undoTask(f.user.id, taskId);
    f.store.archiveTask(f.user.id, taskId);
    f.advance("2026-11-06T04:00:00Z");
    assert.throws(() =>
      f.write({ kind: "reschedule", id: r.id, day: f.read().today }),
    );
  } finally {
    f.close();
  }
});
test("hidden reservations participate in the existing system publisher budget without replacing prior tasks", () => {
  const f = fixture();
  try {
    f.source();
    f.configure();
    f.check();
    f.db
      .prepare("UPDATE system_profiles SET answers_json=? WHERE user_id=?")
      .run(JSON.stringify({ availableMinutes: 10 }), f.user.id);
    f.write({
      kind: "accept",
      id: f.read().records[0].id,
      day: f.read().today,
    });
    const goal = randomUUID();
    f.db
      .prepare(
        "INSERT INTO goals(id,user_id,title,description,target_date,created_at) VALUES(?,?,?,'','','2026-11-04')",
      )
      .run(goal, f.user.id, "合成主线");
    f.db
      .prepare(
        "UPDATE system_profiles SET route_status='approved',goal_id=?,assessment_json='{}' WHERE user_id=?",
      )
      .run(goal, f.user.id);
    const draft = {
      title: "新的系统练习",
      attribute: "learning",
      difficulty: "easy" as const,
      minutes: 6,
      rationale: "预算测试",
    };
    assert.throws(
      () => f.store.issueQuests(f.user.id, [draft], f.read().today, ""),
      /时间/,
    );
    f.store.issueQuests(
      f.user.id,
      [{ ...draft, minutes: 5 }],
      f.read().today,
      "",
    );
    const visible = f.store.dashboard(f.user.id).tasks;
    assert.equal(visible.filter((t) => t.origin === "event").length, 1);
    assert.equal(visible.filter((t) => t.origin === "system").length, 1);
    assert.equal(
      visible.reduce((n, t) => n + (t.minutes ?? 0), 0),
      10,
    );
  } finally {
    f.close();
  }
});
test("schema18 upgrade and encrypted restart restore preserve original password and all hidden decisions", async () => {
  const { runMigrations, migrations } =
      await import("../server/db/migrations.ts"),
    { createBackup, restoreBackup } =
      await import("../server/recovery/service.ts");
  const oldpath = `artifacts/hidden-tasks/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(oldpath);
  runMigrations(
    db,
    migrations.filter((m) => m.version <= 18),
  );
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','UTC','2026-11-01')",
  );
  db.close();
  const upgraded = createStore(oldpath);
  try {
    assert.equal(upgraded.readiness().schemaVersion, 24);
    assert.deepEqual(upgraded.hiddenTasks.read("old").records, []);
    const check = new DatabaseSync(oldpath);
    assert.equal(
      check.prepare("SELECT password_hash FROM users WHERE id='old'").get()!
        .password_hash,
      "unchanged",
    );
    check.close();
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    f.source();
    f.source("professional");
    f.configure(true, ["learning_reflection", "professional_notes"]);
    f.check();
    const learning = f
        .read()
        .records.find((r) => r.rule.attribute === "learning")!,
      professional = f
        .read()
        .records.find((r) => r.rule.attribute === "professional")!;
    f.write({ kind: "accept", id: learning.id, day: f.read().today });
    f.write({ kind: "reject", id: professional.id, reason: "保留拒绝" });
    const before = f.store.exportData(f.user.id).tables,
      reopened = createStore(f.path);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, before);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/hidden-tasks/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "HiddenTasks-backup-2026");
    const restored = await restoreBackup(
        bundle,
        `artifacts/hidden-tasks/restored-${randomUUID()}`,
        "HiddenTasks-backup-2026",
      ),
      store = createStore(restored.databasePath);
    try {
      assert.equal(store.authenticate("HiddenTasks-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, before);
      assert.ok(
        store.hiddenTasks
          .read(f.user.id)
          .records.some((r) => r.status === "accepted"),
      );
    } finally {
      store.close();
    }
  } finally {
    f.close();
  }
});
test("hidden HTTP is private at LV1, same origin, strict and cannot call models or accept client rewards", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture();
  let calls = 0;
  const server = createApp(f.store, {
    aiProvider: {
      status: () => ({
        configured: true,
        model: "test",
        region: "test",
        source: "test",
      }),
      chat: async () => {
        calls++;
        return "";
      },
      json: async () => {
        calls++;
        return {};
      },
    },
  }).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const addr = server.address();
  assert.ok(addr && typeof addr !== "string");
  const base = `http://127.0.0.1:${addr.port}/api/hidden-tasks`,
    Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (body: unknown, extra: Record<string, string> = {}) =>
    fetch(base, {
      method: "POST",
      headers: { Cookie, "Content-Type": "application/json", ...extra },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base)).status, 401);
    const r = await fetch(base, { headers: { Cookie } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const body = {
      revision: 0,
      requestKey: randomUUID(),
      operation: {
        kind: "configure",
        enabled: true,
        ruleKeys: ["learning_reflection"],
        days: 30,
        consent: true,
      },
    };
    assert.equal(
      (await post(body, { Origin: "https://invalid.example" })).status,
      403,
    );
    assert.equal(
      (await post({ ...body, operation: { ...body.operation, reward: 999 } }))
        .status,
      400,
    );
    assert.equal(
      (
        await post({
          ...body,
          operation: { ...body.operation, ruleKeys: ["unknown"] },
        })
      ).status,
      400,
    );
    assert.deepEqual(
      await Promise.all([post(body), post(body)]).then((rs) =>
        rs.map((r) => r.status),
      ),
      [200, 200],
    );
    assert.equal(f.read().revision, 1);
    assert.equal(
      (
        await post({
          revision: 1,
          requestKey: randomUUID(),
          operation: { kind: "accept", id: randomUUID(), day: f.read().today },
        })
      ).status,
      404,
    );
    assert.equal(calls, 0);
    assert.throws(() => f.store.hiddenTasks.read("missing"));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("discovery refuses more than 500 authorized events without partial records", () => {
  const f = fixture();
  try {
    f.configure();
    f.db.exec("BEGIN IMMEDIATE");
    for (let i = 0; i < 501; i++) {
      const t = randomUUID();
      f.db
        .prepare(
          "INSERT INTO tasks(id,user_id,title,type,difficulty,attribute,exp,coins,created_at) VALUES(?,?,'合成来源','side','easy','learning',15,5,'2026-11-04T00:00:00Z')",
        )
        .run(t, f.user.id);
      f.db
        .prepare(
          "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,'once','2026-11-04','2026-11-04T00:00:00Z')",
        )
        .run(randomUUID(), f.user.id, t);
    }
    f.db.exec("COMMIT");
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.check(), /500/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(f.read().records.length, 0);
  } finally {
    f.close();
  }
});
test("operation limit never prevents permission revocation or managing existing accepted work", () => {
  const f = fixture();
  try {
    f.source();
    f.configure();
    f.check();
    const id = f.read().records[0].id;
    f.write({ kind: "accept", id, day: f.read().today });
    f.db.exec("BEGIN IMMEDIATE");
    for (let i = 4; i <= 1000; i++)
      f.db
        .prepare("INSERT INTO hidden_task_operations VALUES(?,?,?,?,?,?)")
        .run(
          f.user.id,
          i,
          randomUUID(),
          JSON.stringify({ revision: i - 1, operation: { kind: "check" } }),
          JSON.stringify({ revision: i, created: [] }),
          "2026-11-04T04:00:00Z",
        );
    f.db.exec("COMMIT");
    assert.throws(() => f.check(), /1000/);
    f.configure(false);
    assert.equal(f.read().settings.enabled, false);
    const rev = f.read().revision;
    f.configure(false);
    assert.equal(f.read().revision, rev);
    f.advance("2026-11-05T04:00:00Z");
    f.write({ kind: "reschedule", id, day: f.read().today });
    assert.equal(f.read().records[0].task!.scheduledDate, f.read().today);
  } finally {
    f.close();
  }
});
