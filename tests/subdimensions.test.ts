import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { migrations, runMigrations } from "../server/db/migrations.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
import { createSubdimensions } from "../server/metrics/service.ts";
test("multi-table reads use one snapshot when another connection writes a newer definition and record", () => {
  const f = fixture();
  try {
    f.write({ kind: "definition", definition: f.definition });
    f.write({ kind: "entry", entry: f.entry(5.2) });
    const before = f.read(),
      prepare = f.db.prepare.bind(f.db);
    let injected = false;
    f.db.prepare = (sql) => {
      const statement = prepare(sql);
      if (sql.startsWith("SELECT * FROM metric_definition_versions")) {
        const all = statement.all.bind(statement);
        statement.all = ((...args: unknown[]) => {
          const rows = Reflect.apply(all, statement, args) as ReturnType<
            typeof statement.all
          >;
          if (!injected) {
            injected = true;
            f.write({
              kind: "definition",
              definition: { ...f.definition, unit: "分钟", max: 1440 },
            });
            f.write({
              kind: "entry",
              entry: f.entry(312, { definitionVersion: 2 }),
            });
          }
          return rows;
        }) as typeof statement.all;
      }
      return statement;
    };
    const view = createSubdimensions(f.db, {
      requireUser: f.store.getUser,
      clock: f.clock,
      transaction: (fn) => fn(),
    }).read(f.user.id);
    assert.deepEqual(view, before);
    assert.equal(f.read().definitions[0].latest!.value, 312);
  } finally {
    f.close();
  }
});
function fixture() {
  mkdirSync("artifacts/subdimensions", { recursive: true });
  const path = `artifacts/subdimensions/${randomUUID()}.sqlite`,
    clock = () => new Date("2026-11-02T04:00:00Z"),
    store = createStore(path, clock),
    user = store.createUser({
      nickname: "Metric isolated",
      password: "Metric-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { fitness: 42, professional: 50 },
    }),
    db = new DatabaseSync(path);
  const read = () => store.subdimensions.read(user.id),
    definition = {
      key: randomUUID(),
      parent: "fitness",
      name: "睡眠记录",
      unit: "小时",
      method: "本人手工记录",
      description: "仅作原始记录",
      min: 0,
      max: 24,
      active: true,
    };
  const write = (
    operation: unknown,
    revision = read().revision,
    requestKey = randomUUID(),
  ) =>
    store.subdimensions.write(user.id, {
      revision,
      requestKey,
      operation,
    } as never);
  const entry = (
    value: number | null = 5.2,
    patch: Record<string, unknown> = {},
  ) => ({
    id: randomUUID(),
    metricKey: definition.key,
    definitionVersion: 1,
    observedOn: "2026-11-01",
    value,
    note: value === null ? "未测量" : "本人记录",
    ...patch,
  });
  return {
    path,
    clock,
    store,
    user,
    db,
    read,
    definition,
    write,
    entry,
    close() {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
test("subdimensions start empty with nine optional templates and never alter original attributes rewards skills or AI history", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.read().definitions.length, 0);
    assert.equal(f.read().templates.length, 9);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.write({ kind: "definition", definition: f.definition });
    f.write({ kind: "entry", entry: f.entry() });
    const after = f.store.exportData(f.user.id).tables;
    for (const name of Object.keys(before))
      if (!name.startsWith("metric_"))
        assert.deepEqual(after[name], before[name], name);
    assert.equal(f.read().definitions[0].latest!.value, 5.2);
    assert.throws(() => f.store.subdimensions.read("foreign"), status(401));
  } finally {
    f.close();
  }
});
test("raw units fractional zero negative and unknown values remain distinct and invalid dates/ranges/fields reject without writes", () => {
  const f = fixture();
  try {
    f.write({ kind: "definition", definition: f.definition });
    for (const value of [5.2, 0, null])
      f.write({ kind: "entry", entry: f.entry(value) });
    const history = f.store.subdimensions.history(
      f.user.id,
      f.definition.key,
      0,
    );
    assert.deepEqual(
      history.entries.map((e) => e.value),
      [null, 0, 5.2],
    );
    assert.equal(f.read().definitions[0].latest!.value, null);
    for (const patch of [
      { value: 25 },
      { value: NaN },
      { value: Infinity },
      { value: null, note: "" },
      { observedOn: "2026-02-30" },
      { observedOn: "2026-11-03" },
      { source: "ai" },
    ])
      assert.throws(
        () => f.write({ kind: "entry", entry: f.entry(1, patch) }),
        status(400),
      );
    assert.throws(
      () =>
        f.write({
          kind: "definition",
          definition: { ...f.definition, parent: "missing" },
        }),
      status(400),
    );
    assert.throws(
      () =>
        f.write({
          kind: "definition",
          definition: { ...f.definition, min: 25, max: 24 },
        }),
      status(400),
    );
    const d = {
      ...f.definition,
      name: "独立原始指标",
      key: randomUUID(),
      unit: "自定单位",
      min: null,
      max: null,
    };
    f.write({ kind: "definition", definition: d });
    f.write({ kind: "entry", entry: f.entry(-2.75, { metricKey: d.key }) });
    assert.equal(
      f.read().definitions.find((m) => m.key === d.key)!.latest!.value,
      -2.75,
    );
  } finally {
    f.close();
  }
});
test("definition snapshots preserve units and methods; incompatible records never become current, renaming remains comparable", () => {
  const f = fixture();
  try {
    f.write({ kind: "definition", definition: f.definition });
    f.write({ kind: "entry", entry: f.entry() });
    f.write({
      kind: "definition",
      definition: { ...f.definition, name: "更名睡眠" },
    });
    assert.equal(f.read().definitions[0].latest!.value, 5.2);
    f.write({
      kind: "definition",
      definition: { ...f.definition, unit: "分钟", max: 1440 },
    });
    assert.equal(f.read().definitions[0].latest, null);
    const h = f.store.subdimensions.history(f.user.id, f.definition.key, 0);
    assert.equal(h.entries[0].definition.unit, "小时");
    assert.equal(h.entries[0].comparable, false);
    f.write({ kind: "entry", entry: f.entry(312, { definitionVersion: 3 }) });
    assert.equal(f.read().definitions[0].latest!.value, 312);
    assert.equal(
      f.store.subdimensions.history(f.user.id, f.definition.key, 0).definitions
        .length,
      3,
    );
    assert.throws(
      () => f.write({ kind: "entry", entry: f.entry(5.2) }),
      status(409),
    );
  } finally {
    f.close();
  }
});
test("correction appends immutable versions, history window uses observed date and disabled definitions keep all data", () => {
  const f = fixture();
  try {
    f.write({ kind: "definition", definition: f.definition });
    const entry = f.entry(5.2, { observedOn: "2026-10-01" });
    f.write({ kind: "entry", entry });
    f.write({
      kind: "entry",
      entry: { ...entry, value: 6.25, note: "纠正输入" },
    });
    let h = f.store.subdimensions.history(f.user.id, f.definition.key, 0);
    assert.equal(h.entries.length, 1);
    assert.equal(h.entries[0].versions.length, 2);
    assert.equal(h.entries[0].versions[1].value, 5.2);
    assert.equal(
      f.store.subdimensions.history(f.user.id, f.definition.key, 7).entries
        .length,
      0,
    );
    f.write({
      kind: "definition",
      definition: { ...f.definition, active: false },
    });
    assert.throws(
      () =>
        f.write({ kind: "entry", entry: f.entry(2, { definitionVersion: 2 }) }),
      status(400),
    );
    f.write({
      kind: "entry",
      entry: { ...entry, value: 6.5, note: "再次纠正" },
    });
    assert.equal(
      f.store.subdimensions.history(f.user.id, f.definition.key, 0).entries[0]
        .value,
      6.5,
    );
    f.write({ kind: "definition", definition: f.definition });
    assert.equal(f.read().definitions[0].latest!.value, 6.5);
    assert.throws(
      () => f.store.subdimensions.history(f.user.id, "foreign", 0),
      status(404),
    );
  } finally {
    f.close();
  }
});
test("idempotency conflicts stale revisions and injected storage faults never leave partial definitions or entries", () => {
  const f = fixture();
  try {
    const op = { kind: "definition", definition: f.definition },
      key = randomUUID();
    f.write(op, 0, key);
    f.write({ kind: "entry", entry: f.entry() });
    const before = f.store.exportData(f.user.id).tables;
    assert.deepEqual(f.write(op, 0, key), { revision: 1 });
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(
      () =>
        f.write(
          { ...op, definition: { ...f.definition, name: "不同" } },
          0,
          key,
        ),
      status(409),
    );
    assert.throws(() => f.write(op, 0), status(409));
    f.db.exec(
      "CREATE TRIGGER metric_fault BEFORE INSERT ON metric_operations BEGIN SELECT RAISE(ABORT,'metric fault'); END;",
    );
    assert.throws(
      () => f.write({ kind: "entry", entry: f.entry(8) }),
      /metric fault/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("v14 migration and encrypted restart restore retain original account and all metric versions", async () => {
  mkdirSync("artifacts/subdimensions", { recursive: true });
  const path = `artifacts/subdimensions/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(db, migrations.slice(0, 14));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','original','Asia/Shanghai','2026-11-01');",
  );
  db.close();
  const upgraded = createStore(path);
  try {
    assert.equal(upgraded.readiness().schemaVersion, 27);
    assert.equal(upgraded.getUser("old").nickname, "Old");
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    f.write({ kind: "definition", definition: f.definition });
    f.write({ kind: "entry", entry: f.entry(0) });
    f.write({ kind: "entry", entry: f.entry(null) });
    const state = f.read(),
      history = f.store.subdimensions.history(f.user.id, f.definition.key, 0),
      exported = f.store.exportData(f.user.id).tables,
      reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.subdimensions.read(f.user.id), state);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/subdimensions/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Metric-backup-2026");
    const result = await restoreBackup(
        bundle,
        `artifacts/subdimensions/restore-${randomUUID()}`,
        "Metric-backup-2026",
      ),
      restored = createStore(result.databasePath, f.clock);
    try {
      assert.equal(restored.authenticate("Metric-test-2026")?.id, f.user.id);
      assert.deepEqual(restored.subdimensions.read(f.user.id), state);
      assert.deepEqual(
        restored.subdimensions.history(f.user.id, f.definition.key, 0),
        history,
      );
      assert.deepEqual(restored.exportData(f.user.id).tables, exported);
    } finally {
      restored.close();
    }
  } finally {
    f.close();
  }
});
test("HTTP authenticates scopes same origin and strict input; concurrent identical writes append once", async () => {
  const f = fixture(),
    server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/subdimensions`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`,
    body = {
      revision: 0,
      requestKey: randomUUID(),
      operation: { kind: "definition", definition: f.definition },
    };
  const post = (
    data: unknown = body,
    headers: Record<string, string> = { Cookie: cookie },
  ) =>
    fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(data),
    });
  try {
    assert.equal((await fetch(base)).status, 401);
    assert.equal(
      (await post(body, { Cookie: cookie, Origin: "https://foreign.invalid" }))
        .status,
      403,
    );
    assert.equal((await post({ ...body, userId: "foreign" })).status, 400);
    const responses = await Promise.all([post(), post()]);
    assert.deepEqual(
      responses.map((r) => r.status),
      [200, 200],
    );
    assert.equal(f.read().revision, 1);
    assert.equal(
      (
        await fetch(base + "/" + f.definition.key + "/history?days=90", {
          headers: { Cookie: cookie },
        })
      ).status,
      200,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
