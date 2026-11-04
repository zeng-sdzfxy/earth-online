import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { runMigrations, migrations } from "../server/db/migrations.ts";
import { createApp } from "../server/app.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
function fixture() {
  mkdirSync("artifacts/hidden-careers", { recursive: true });
  const path = `artifacts/hidden-careers/${randomUUID()}.sqlite`,
    clock = () => new Date("2026-11-02T04:00:00Z"),
    store = createStore(path, clock),
    user = store.createUser({
      nickname: "Hidden isolated",
      password: "Hidden-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 42 },
    }),
    db = new DatabaseSync(path);
  const state = () => store.hiddenCareers.read(user.id);
  const check = (revision = state().revision, requestKey = randomUUID()) =>
    store.hiddenCareers.check(user.id, { revision, requestKey });
  const preferences = (
    patch: Partial<{
      bindings: Record<string, Record<string, string | null>>;
      rejectedKeys: string[];
      activeKey: string | null;
    }> = {},
    revision = state().revision,
    requestKey = randomUUID(),
  ) =>
    store.hiddenCareers.preferences(user.id, {
      bindings: state().bindings,
      rejectedKeys: state().rejectedKeys,
      activeKey: state().activeKey,
      ...patch,
      revision,
      requestKey,
    });
  const learn = () => {
    for (const [key, level] of [
      ["computer", 1],
      ["python", 2],
      ["algorithm", 1],
      ["ai", 1],
      ["research", 1],
    ] as const)
      store.updateSkill(user.id, key, level);
  };
  return {
    path,
    clock,
    store,
    user,
    db,
    state,
    check,
    preferences,
    learn,
    close: () => {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;

test("all hidden clues are visible before discovery and reading never writes or changes ordinary careers", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables,
      s = f.state();
    assert.equal(s.items.length, 3);
    assert.equal(s.revision, 0);
    assert.equal(s.activeKey, null);
    assert.ok(s.items.every((i) => !i.eligible && !i.discovery));
    assert.equal(
      s.items.find((i) => i.key === "entrepreneur")!.requirements[0].skillKey,
      null,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.deepEqual(f.store.careers.read(f.user.id).activeKeys, []);
  } finally {
    f.close();
  }
});

test("thresholds record immutable evidence exactly once and retry returns the original result", () => {
  const f = fixture();
  try {
    f.store.updateSkill(f.user.id, "computer", 1);
    f.store.updateSkill(f.user.id, "python", 1);
    f.store.updateSkill(f.user.id, "algorithm", 1);
    f.store.updateSkill(f.user.id, "ai", 1);
    assert.equal(
      f.state().items.find((i) => i.key === "ai_architect")!.eligible,
      false,
    );
    f.store.updateSkill(f.user.id, "python", 2);
    const key = randomUUID(),
      result = f.check(0, key);
    assert.deepEqual(result.discoveredKeys, ["ai_architect"]);
    const item = f.state().items.find((i) => i.key === "ai_architect")!,
      evidence = structuredClone(item.discovery);
    assert.equal(
      evidence!.evidence.requirements.find((r) => r.key === "programming")!
        .actualLevel,
      2,
    );
    assert.equal(evidence!.evidence.skillTreeRevision, 0);
    const before = f.store.exportData(f.user.id).tables;
    f.check(0, key);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.store.updateSkill(f.user.id, "ai", 0);
    const repeated = f.check();
    assert.deepEqual(repeated.discoveredKeys, []);
    assert.deepEqual(
      f.state().items.find((i) => i.key === "ai_architect")!.discovery,
      evidence,
    );
    assert.equal(
      f.state().items.find((i) => i.key === "ai_architect")!.eligible,
      false,
    );
    assert.equal(
      f.store.exportData(f.user.id).tables.hidden_career_records.length,
      1,
    );
  } finally {
    f.close();
  }
});

test("explicit mappings are validated and never modify skills or accept invented evidence", () => {
  const f = fixture();
  try {
    f.learn();
    const before = f.store.exportData(f.user.id).tables;
    const bindings = structuredClone(f.state().bindings);
    bindings.entrepreneur.observation = "computer";
    bindings.entrepreneur.validation = "python";
    f.preferences({ bindings });
    assert.equal(
      f.state().items.find((i) => i.key === "entrepreneur")!.eligible,
      true,
    );
    assert.ok(f.check().discoveredKeys.includes("entrepreneur"));
    const bad = structuredClone(bindings);
    bad.entrepreneur.validation = "missing";
    assert.throws(() => f.preferences({ bindings: bad }), status(400));
    assert.throws(() => f.preferences({ activeKey: "unknown" }), status(400));
    const incomplete = structuredClone(bindings);
    delete incomplete.ai_architect.ai;
    assert.throws(() => f.preferences({ bindings: incomplete }), status(400));
    assert.deepEqual(
      f.store.exportData(f.user.id).tables.skill_progress,
      before.skill_progress,
    );
    assert.deepEqual(
      f.store.exportData(f.user.id).tables.ledger,
      before.ledger,
    );
    assert.throws(() => f.store.hiddenCareers.read("foreign"), status(401));
    assert.throws(() => f.store.hiddenCareers.history("foreign"), status(401));
  } finally {
    f.close();
  }
});

test("reject, reopen and switch are explicit; decline and permanent evidence survive checks and level loss", () => {
  const f = fixture();
  try {
    f.learn();
    assert.throws(
      () => f.preferences({ activeKey: "ai_architect" }),
      status(400),
    );
    f.check();
    f.preferences({ activeKey: "ai_architect" });
    f.preferences({ activeKey: "research_explorer" });
    assert.equal(f.state().activeKey, "research_explorer");
    f.preferences({ rejectedKeys: ["research_explorer"] });
    assert.equal(f.state().activeKey, null);
    f.check();
    assert.deepEqual(f.state().rejectedKeys, ["research_explorer"]);
    assert.throws(
      () => f.preferences({ activeKey: "research_explorer" }),
      status(400),
    );
    f.preferences({ rejectedKeys: [] });
    f.preferences({ activeKey: "research_explorer" });
    f.store.updateSkill(f.user.id, "research", 0);
    assert.equal(f.state().activeKey, "research_explorer");
    assert.equal(
      f.state().items.find((i) => i.key === "research_explorer")!.eligible,
      false,
    );
    f.preferences({ activeKey: null });
    assert.throws(
      () => f.preferences({ activeKey: "research_explorer" }),
      status(400),
    );
    assert.equal(
      f.store.exportData(f.user.id).tables.hidden_career_records.length,
      2,
    );
    assert.deepEqual(f.store.careers.read(f.user.id).activeKeys, []);
  } finally {
    f.close();
  }
});

test("request conflicts and injected faults roll back discovery batch and preferences", () => {
  const f = fixture();
  try {
    f.learn();
    f.db.exec(
      "CREATE TABLE hidden_fault(enabled INTEGER); INSERT INTO hidden_fault VALUES(1); CREATE TRIGGER reject_hidden_version BEFORE INSERT ON hidden_career_versions WHEN (SELECT enabled FROM hidden_fault)=1 BEGIN SELECT RAISE(ABORT,'hidden fault'); END;",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.check(), /hidden fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("UPDATE hidden_fault SET enabled=0");
    const key = randomUUID();
    f.check(0, key);
    assert.throws(() => f.check(1, key), status(409));
    assert.throws(() => f.preferences({}, 0), status(409));
    const request = randomUUID(),
      revision = f.state().revision;
    f.preferences({ activeKey: "ai_architect" }, revision, request);
    f.preferences({ activeKey: "research_explorer" });
    const current = f.store.exportData(f.user.id).tables;
    f.preferences({ activeKey: "ai_architect" }, revision, request);
    assert.deepEqual(f.store.exportData(f.user.id).tables, current);
    assert.equal(f.state().activeKey, "research_explorer");
    assert.throws(
      () => f.preferences({ activeKey: null }, revision, request),
      status(409),
    );
    f.db.exec("UPDATE hidden_fault SET enabled=1");
    assert.throws(() => f.preferences({ activeKey: null }), /hidden fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, current);
  } finally {
    f.close();
  }
});

test("v11 migration and encrypted restart/restore preserve all old data, credentials, evidence and choices", async () => {
  mkdirSync("artifacts/hidden-careers", { recursive: true });
  const path = `artifacts/hidden-careers/v11-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(db, migrations.slice(0, 11));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','Asia/Shanghai','2026-11-01'); INSERT INTO skill_progress VALUES('old','computer',2,'2026-11-01');",
  );
  const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name<>'schema_versions'",
      )
      .all() as { name: string }[],
    before = Object.fromEntries(
      tables.map(({ name }) => [
        name,
        db.prepare(`SELECT * FROM ${name}`).all(),
      ]),
    );
  db.close();
  const old = createStore(path);
  try {
    const check = new DatabaseSync(path);
    for (const [name, rows] of Object.entries(before))
      assert.deepEqual(check.prepare(`SELECT * FROM ${name}`).all(), rows);
    check.close();
    assert.equal(old.readiness().schemaVersion, 22);
  } finally {
    old.close();
  }
  const f = fixture();
  try {
    f.learn();
    f.check();
    f.preferences({
      activeKey: "ai_architect",
      rejectedKeys: ["research_explorer"],
    });
    const expected = f.store.exportData(f.user.id).tables,
      state = f.state(),
      history = f.store.hiddenCareers.history(f.user.id);
    const reopened = createStore(f.path, f.clock);
    try {
      assert.equal(reopened.authenticate("Hidden-test-2026")?.id, f.user.id);
      assert.deepEqual(reopened.hiddenCareers.read(f.user.id), state);
      assert.deepEqual(reopened.exportData(f.user.id).tables, expected);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/hidden-careers/${randomUUID()}.eobak`,
      target = `artifacts/hidden-careers/restore-${randomUUID()}`;
    await createBackup(f.path, bundle, "Hidden-backup-2026");
    const result = await restoreBackup(bundle, target, "Hidden-backup-2026");
    const restored = createStore(result.databasePath, f.clock);
    try {
      assert.deepEqual(restored.hiddenCareers.read(f.user.id), state);
      assert.deepEqual(restored.hiddenCareers.history(f.user.id), history);
      assert.deepEqual(restored.exportData(f.user.id).tables, expected);
      assert.equal(restored.authenticate("Hidden-test-2026")?.id, f.user.id);
    } finally {
      restored.close();
    }
  } finally {
    f.close();
  }
});

test("HTTP authentication, LV10, same-origin, forged evidence rejection and concurrent check replay", async () => {
  const f = fixture();
  f.learn();
  const request = { revision: f.state().revision, requestKey: randomUUID() };
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/hidden-careers`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`,
    post = (
      body: unknown = request,
      headers: Record<string, string> = { Cookie: cookie },
    ) =>
      fetch(base + "/check", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
  try {
    assert.equal((await post(request, {})).status, 401);
    assert.equal((await post()).status, 403);
    for (let i = 0; i < 75; i++) {
      const t = f.store.createTask(f.user.id, {
        title: `Fixture ${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, t.id);
    }
    assert.equal(
      (
        await post(request, {
          Cookie: cookie,
          Origin: "https://foreign.invalid",
        })
      ).status,
      403,
    );
    assert.equal(
      (await post({ ...request, evidence: { qualified: true } })).status,
      400,
    );
    const results = await Promise.all([post(), post()]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200],
    );
    assert.deepEqual(await results[0].json(), await results[1].json());
    assert.equal(
      f.store.exportData(f.user.id).tables.hidden_career_records.length,
      2,
    );
    assert.equal(
      f.store.exportData(f.user.id).tables.hidden_career_versions.length,
      1,
    );
    assert.equal(
      (await fetch(base + "/history", { headers: { Cookie: cookie } })).status,
      200,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    f.close();
  }
});
