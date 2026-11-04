import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { analyzeInterests } from "../src/interests/catalog.ts";
import type { InterestAnswers } from "../src/interests/contracts.ts";
const sample = (): InterestAnswers => ({
  domains: {
    technology: { preference: 4, horizon: "try" as const },
    arts: { preference: 3, horizon: "sustain" as const },
  },
  activities: ["make"],
  weeklyMinutes: 25.5,
  sessionMinutes: 20,
});
function fixture() {
  mkdirSync("artifacts/interests", { recursive: true });
  const path = `artifacts/interests/${randomUUID()}.sqlite`,
    store = createStore(path),
    user = store.createUser({
      nickname: "Interest test",
      password: "Interests-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  const read = () => store.interests.read(user.id);
  const save = (
    answers = sample(),
    id: string = randomUUID(),
    revision = read().revision,
    key = randomUUID(),
  ) =>
    store.interests.write(user.id, {
      revision,
      requestKey: key,
      operation: {
        kind: "save",
        id,
        consent: true,
        catalogVersion: 1,
        answers,
      },
    });
  const act = (kind: "confirm" | "withdraw", id: string) =>
    store.interests.write(user.id, {
      revision: read().revision,
      requestKey: randomUUID(),
      operation: { kind, id },
    });
  return {
    path,
    store,
    user,
    db,
    read,
    save,
    act,
    close() {
      db.close();
      store.close();
    },
  };
}
test("candidate budget is shared, fractional and traceable; current preference differs from horizon", () => {
  const r = analyzeInterests(sample(), "2026-11-03T00:00:00Z");
  assert.deepEqual(
    r.candidates.map((c) => c.minutes),
    [20, 5.5],
  );
  assert.equal(r.remainingMinutes, 0);
  assert.equal(r.generatedAt, "2026-11-03T00:00:00Z");
  assert.equal(r.candidates[0].domain, "technology");
  assert.match(r.candidates[0].basis, /4/);
  assert.match(r.candidates[0].route, /尝试/);
});
test("zero, unknown, missing selection and declined horizon never fabricate candidates", () => {
  for (const patch of [
    { weeklyMinutes: 0 },
    { weeklyMinutes: null },
    { sessionMinutes: 0 },
    { sessionMinutes: null },
    { activities: [] },
    { domains: {} },
    { domains: { technology: { preference: 0, horizon: "sustain" } } },
    { domains: { technology: { preference: null, horizon: null } } },
    { domains: { technology: { preference: 4, horizon: "decline" } } },
  ]) {
    const r = analyzeInterests(
      { ...sample(), ...patch } as Parameters<typeof analyzeInterests>[0],
      "2026-11-03T00:00:00Z",
    );
    assert.equal(r.candidates.length, 0);
    assert.ok(r.explanation.length);
  }
});
test("consent, strict boundaries, idempotency, frozen snapshots and all unrelated tables remain intact", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables,
      id = randomUUID(),
      key = randomUUID();
    for (const answers of [
      { ...sample(), weeklyMinutes: -1 },
      { ...sample(), sessionMinutes: 1441 },
      { ...sample(), activities: ["unknown"] },
      { ...sample(), activities: ["make", "make"] },
      { ...sample(), domains: { unknown: { preference: 4, horizon: "try" } } },
    ])
      assert.throws(() => f.save(answers as ReturnType<typeof sample>));
    assert.throws(() =>
      f.store.interests.write(f.user.id, {
        revision: 0,
        requestKey: randomUUID(),
        operation: {
          kind: "save",
          id,
          consent: false,
          catalogVersion: 1,
          answers: sample(),
        },
      }),
    );
    f.save(sample(), id, 0, key);
    f.save(sample(), id, 0, key);
    assert.equal(f.read().revision, 1);
    assert.equal(f.read().currentId, null);
    assert.throws(() => f.save(sample(), id, 0));
    const original = f.store.interests.detail(f.user.id, id).versions[0];
    f.act("confirm", id);
    assert.equal(f.read().currentId, id);
    f.save({ ...sample(), weeklyMinutes: 0 }, id);
    assert.equal(f.read().currentId, null);
    assert.deepEqual(
      f.store.interests.detail(f.user.id, id).versions[0],
      original,
    );
    const after = f.store.exportData(f.user.id).tables;
    for (const name in before)
      if (!name.startsWith("interests_"))
        assert.deepEqual(after[name], before[name], name);
  } finally {
    f.close();
  }
});
test("clear confirmation, replacement and withdrawal never reactivate old preferences", () => {
  const f = fixture();
  try {
    const a = f.save().id;
    f.act("confirm", a);
    const b = f.save().id;
    f.act("confirm", b);
    f.act("withdraw", b);
    assert.equal(f.read().currentId, null);
    f.save(
      {
        domains: {},
        activities: [],
        weeklyMinutes: null,
        sessionMinutes: null,
      },
      b,
    );
    f.act("confirm", b);
    assert.equal(f.read().currentId, b);
    assert.equal(
      f.store.interests.detail(f.user.id, b).versions.at(-1)!.result.candidates
        .length,
      0,
    );
    assert.equal(
      f.store.interests.detail(f.user.id, a).record.status,
      "superseded",
    );
  } finally {
    f.close();
  }
});
test("failed writes roll back versions and status together and read only access is side effect free", () => {
  const f = fixture();
  try {
    const id = f.save().id;
    f.act("confirm", id);
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER interests_fault BEFORE INSERT ON interests_operations BEGIN SELECT RAISE(ABORT,'interest fault'); END",
    );
    assert.throws(() => f.save(sample(), id), /interest fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("PRAGMA query_only=ON");
    f.read();
    f.store.interests.detail(f.user.id, id);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("v17 upgrade preserves existing rows; restart and encrypted restore retain interests and original password", async () => {
  const { runMigrations, migrations } =
    await import("../server/db/migrations.ts");
  const { createBackup, restoreBackup } =
    await import("../server/recovery/service.ts");
  const path = `artifacts/interests/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(
    db,
    migrations.filter((m) => m.version <= 17),
  );
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','UTC','2026-11-01')",
  );
  db.close();
  const old = createStore(path);
  try {
    assert.equal(old.readiness().schemaVersion, 20);
    assert.equal(old.interests.read("old").records.length, 0);
    const check = new DatabaseSync(path);
    assert.equal(
      check.prepare("SELECT password_hash FROM users WHERE id='old'").get()!
        .password_hash,
      "unchanged",
    );
    check.close();
  } finally {
    old.close();
  }
  const f = fixture();
  try {
    const id = f.save().id;
    f.act("confirm", id);
    f.save({ ...sample(), weeklyMinutes: 0 });
    const tables = f.store.exportData(f.user.id).tables;
    const reopen = createStore(f.path);
    try {
      assert.deepEqual(reopen.exportData(f.user.id).tables, tables);
    } finally {
      reopen.close();
    }
    const bundle = `artifacts/interests/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Interests-backup-2026");
    const restored = await restoreBackup(
        bundle,
        `artifacts/interests/restored-${randomUUID()}`,
        "Interests-backup-2026",
      ),
      store = createStore(restored.databasePath);
    try {
      assert.equal(store.authenticate("Interests-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, tables);
      assert.equal(store.interests.read(f.user.id).currentId, id);
    } finally {
      store.close();
    }
  } finally {
    f.close();
  }
});
test("HTTP interest access is private, same origin, strict, LV1 and never calls model", async () => {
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
  const base = `http://127.0.0.1:${addr.port}/api/interests`,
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
    const input = {
      revision: 0,
      requestKey: randomUUID(),
      operation: {
        kind: "save",
        id: randomUUID(),
        consent: true,
        catalogVersion: 1,
        answers: sample(),
      },
    };
    assert.equal(
      (await post(input, { Origin: "https://invalid.example" })).status,
      403,
    );
    assert.equal(
      (
        await post({
          ...input,
          operation: { ...input.operation, source: "ai" },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await post({
          ...input,
          operation: { ...input.operation, catalogVersion: 2 },
        })
      ).status,
      400,
    );
    assert.deepEqual(
      await Promise.all([post(input), post(input)]).then((rs) =>
        rs.map((r) => r.status),
      ),
      [200, 200],
    );
    assert.equal(f.read().revision, 1);
    assert.equal(
      (await fetch(base + "/invalid", { headers: { Cookie } })).status,
      400,
    );
    assert.equal(
      (await fetch(base + "/" + randomUUID(), { headers: { Cookie } })).status,
      404,
    );
    assert.equal(calls, 0);
    assert.throws(() =>
      f.store.interests.detail("missing", input.operation.id),
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("budget boundary and stable tie order never overbook or mutate supplied preferences", () => {
  for (const budget of [4.99, 5, 5.5, 20, 24.99, 25, 10080]) {
    const a: InterestAnswers = {
      ...sample(),
      weeklyMinutes: budget,
      sessionMinutes: 20,
      domains: {
        arts: { preference: 4, horizon: null },
        technology: { preference: 4, horizon: "try" },
      },
    };
    const before = structuredClone(a),
      r = analyzeInterests(a, "2026-11-03T00:00:00Z");
    assert.deepEqual(a, before);
    assert.ok(r.candidates.reduce((n, c) => n + c.minutes, 0) <= budget);
    assert.ok(r.candidates.every((c) => c.minutes >= 5 && c.minutes <= 20));
    if (budget >= 5) assert.equal(r.candidates[0].domain, "technology");
  }
});
