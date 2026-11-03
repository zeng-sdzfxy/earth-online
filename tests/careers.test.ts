import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { migrations, runMigrations } from "../server/db/migrations.ts";
import { createApp } from "../server/app.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";

function fixture() {
  mkdirSync("artifacts/careers", { recursive: true });
  const path = `artifacts/careers/${randomUUID()}.sqlite`,
    clock = () => new Date("2026-11-02T04:00:00Z");
  const store = createStore(path, clock),
    user = store.createUser({
      nickname: "Career isolated",
      password: "Career-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 42 },
    }),
    db = new DatabaseSync(path);
  const state = () => store.careers.read(user.id);
  const save = (
    routes = state().routes.map(({ definition }) => definition),
    activeKeys = state().activeKeys,
    revision = state().revision,
    requestKey = randomUUID(),
  ) =>
    store.careers.save(user.id, { routes, activeKeys, revision, requestKey });
  return {
    store,
    user,
    path,
    clock,
    db,
    state,
    save,
    close: () => {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
const custom = () => ({
  key: "custom_writing",
  origin: "custom" as const,
  templateVersion: 1 as const,
  name: "写作探索",
  description: "探索表达方向",
  conditions: "愿意练习表达",
  explorations: ["记录一次练习收获"],
  requirements: [
    {
      key: "foundation",
      name: "基础练习",
      level: 1,
      skillKey: "computer" as string | null,
    },
  ],
});

test("career templates and multi-route changes are optional, preserve all prior business and grant no rewards", () => {
  const f = fixture();
  try {
    const original = f.store.exportData(f.user.id).tables;
    assert.equal(f.state().revision, 0);
    assert.deepEqual(f.state().activeKeys, []);
    assert.equal(f.state().routes.length, 4);
    assert.deepEqual(f.store.exportData(f.user.id).tables, original);
    const routes = [...f.state().routes.map((r) => r.definition), custom()];
    f.save(routes, ["programmer", "teacher", "custom_writing"]);
    assert.equal(f.state().revision, 1);
    assert.equal(f.state().routes.filter((r) => r.active).length, 3);
    f.save(undefined, ["doctor"]);
    assert.deepEqual(f.state().activeKeys, ["doctor"]);
    f.save(undefined, []);
    assert.deepEqual(f.state().activeKeys, []);
    assert.equal(f.store.careers.history(f.user.id).length, 3);
    const after = f.store.exportData(f.user.id).tables;
    for (const [name, rows] of Object.entries(original))
      if (name !== "career_versions") assert.deepEqual(after[name], rows);
  } finally {
    f.close();
  }
});

test("learning progress only uses explicit skill bindings and tracks live skill levels without modifying the tree", () => {
  const f = fixture();
  try {
    let p = f.state().routes.find((r) => r.definition.key === "programmer")!;
    assert.equal(p.metCount, 0);
    assert.equal(p.requirements[0].skillName, "计算机基础");
    const teacher = f
      .state()
      .routes.find((r) => r.definition.key === "teacher")!;
    assert.equal(teacher.requirements[0].skillName, null);
    f.store.updateSkill(f.user.id, "computer", 2);
    assert.equal(
      f.state().routes.find((r) => r.definition.key === "programmer")!.metCount,
      1,
    );
    f.store.updateSkill(f.user.id, "python", 1);
    assert.equal(
      f.state().routes.find((r) => r.definition.key === "programmer")!.metCount,
      2,
    );
    const routes = f.state().routes.map((r) => structuredClone(r.definition));
    routes.find((r) => r.key === "teacher")!.requirements[0].skillKey =
      "computer";
    f.save(routes, ["teacher"]);
    assert.equal(
      f.state().routes.find((r) => r.definition.key === "teacher")!.metCount,
      1,
    );
    f.store.updateSkill(f.user.id, "python", 0);
    f.store.updateSkill(f.user.id, "computer", 0);
    p = f.state().routes.find((r) => r.definition.key === "programmer")!;
    assert.equal(p.metCount, 0);
    assert.equal(f.store.dashboard(f.user.id).skillTreeRevision, 0);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
  } finally {
    f.close();
  }
});

test("invalid selections, template changes, missing skill references and removed routes leave snapshots unchanged", () => {
  const f = fixture();
  try {
    const routes = f.state().routes.map((r) => r.definition),
      before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.save(routes, ["programmer", "teacher", "doctor", "engineer"]),
      status(400),
    );
    assert.throws(() => f.save(routes, ["missing"]), status(400));
    assert.throws(() => f.save(routes, ["teacher", "teacher"]), status(400));
    assert.throws(() => f.save(routes.slice(1)), status(400));
    assert.throws(
      () =>
        f.save(
          routes.map((r) =>
            r.key === "teacher" ? { ...r, name: "Changed template" } : r,
          ),
        ),
      status(400),
    );
    assert.throws(
      () =>
        f.save([
          ...routes,
          {
            ...custom(),
            requirements: [
              { key: "x", name: "X", level: 1, skillKey: "missing" },
            ],
          },
        ]),
      status(400),
    );
    assert.throws(
      () => f.save([...routes, { ...custom(), name: " " }]),
      status(400),
    );
    assert.throws(
      () =>
        f.save([
          ...routes,
          {
            ...custom(),
            requirements: [{ key: "x", name: "X", level: 6, skillKey: null }],
          },
        ]),
      status(400),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.save([...routes, custom()]);
    assert.throws(() => f.save(routes), status(400));
    assert.throws(() => f.store.careers.read("foreign"), status(401));
    assert.throws(() => f.store.careers.history("foreign"), status(401));
  } finally {
    f.close();
  }
});

test("saved requests are idempotent across later versions and write faults roll back atomically", () => {
  const f = fixture();
  try {
    const routes = f.state().routes.map((r) => r.definition),
      key = randomUUID();
    f.save(routes, ["programmer"], 0, key);
    const saved = f.store.exportData(f.user.id).tables;
    f.save(routes, ["programmer"], 0, key);
    assert.deepEqual(f.store.exportData(f.user.id).tables, saved);
    assert.throws(() => f.save(routes, ["teacher"], 0, key), status(409));
    assert.throws(() => f.save(routes, ["teacher"], 0), status(409));
    f.save(routes, ["teacher"]);
    f.save(routes, ["programmer"], 0, key);
    assert.deepEqual(f.state().activeKeys, ["teacher"]);
    const before = f.store.exportData(f.user.id).tables;
    f.save();
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec(
      "CREATE TRIGGER fail_career BEFORE INSERT ON career_versions BEGIN SELECT RAISE(ABORT,'career fault'); END;",
    );
    assert.throws(() => f.save(undefined, []), /career fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});

test("v10 migration, restart, export and encrypted restore preserve old data, original password and career snapshots", async () => {
  mkdirSync("artifacts/careers", { recursive: true });
  const oldPath = `artifacts/careers/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(oldPath);
  runMigrations(db, migrations.slice(0, 10));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','Asia/Shanghai','2026-11-01'); INSERT INTO skill_progress VALUES('old','computer',2,'2026-11-01');",
  );
  const names = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name<>'schema_versions'",
    )
    .all() as { name: string }[];
  const original = Object.fromEntries(
    names.map(({ name }) => [name, db.prepare(`SELECT * FROM ${name}`).all()]),
  );
  db.close();
  const upgraded = createStore(oldPath);
  try {
    const check = new DatabaseSync(oldPath);
    for (const [name, rows] of Object.entries(original))
      assert.deepEqual(check.prepare(`SELECT * FROM ${name}`).all(), rows);
    check.close();
    assert.equal(upgraded.readiness().schemaVersion, 16);
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    f.save(
      [...f.state().routes.map((r) => r.definition), custom()],
      ["custom_writing"],
    );
    f.store.updateSkill(f.user.id, "computer", 2);
    const expected = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, expected);
      assert.equal(reopened.authenticate("Career-test-2026")?.id, f.user.id);
      assert.deepEqual(reopened.careers.read(f.user.id), f.state());
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/careers/${randomUUID()}.eobak`,
      dir = `artifacts/careers/restored-${randomUUID()}`;
    await createBackup(f.path, bundle, "Career-backup-2026");
    const result = await restoreBackup(bundle, dir, "Career-backup-2026");
    const restored = createStore(result.databasePath, f.clock);
    try {
      assert.deepEqual(restored.exportData(f.user.id).tables, expected);
      assert.deepEqual(restored.careers.read(f.user.id), f.state());
      assert.equal(restored.authenticate("Career-test-2026")?.id, f.user.id);
    } finally {
      restored.close();
    }
  } finally {
    f.close();
  }
});

test("career HTTP gates LV10 and same-origin writes and handles concurrent save replay", async () => {
  const f = fixture();
  const body = {
    routes: f.state().routes.map((r) => r.definition),
    activeKeys: ["programmer"],
    revision: 0,
    requestKey: randomUUID(),
  };
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/careers`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (headers: Record<string, string> = { Cookie: cookie }) =>
    fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await post({})).status, 401);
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
      (await post({ Cookie: cookie, Origin: "https://foreign.invalid" }))
        .status,
      403,
    );
    assert.deepEqual(
      (await Promise.all([post(), post()])).map((r) => r.status),
      [200, 200],
    );
    const history = await fetch(base + "/history", {
      headers: { Cookie: cookie },
    });
    assert.equal(history.status, 200);
    assert.equal((await history.json()).length, 1);
    assert.equal(
      f.store.exportData(f.user.id).tables.career_versions.length,
      1,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    f.close();
  }
});
