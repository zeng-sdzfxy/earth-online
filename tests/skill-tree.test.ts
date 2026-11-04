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
  mkdirSync("artifacts/g005", { recursive: true });
  const path = `artifacts/g005/${randomUUID()}.sqlite`;
  const clock = () => new Date("2026-11-01T04:00:00Z");
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Skill tree isolated",
    password: "Skill-tree-test-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 42 },
  });
  const db = new DatabaseSync(path);
  const nodes = () =>
    store
      .dashboard(user.id)
      .skills.map(({ key, name, description, prerequisites }) => ({
        key,
        name,
        description,
        prerequisites,
      }));
  const save = (
    definitions = nodes(),
    revision = store.dashboard(user.id).skillTreeRevision,
    requestKey = randomUUID(),
  ) =>
    store.saveSkillTree(user.id, { nodes: definitions, revision, requestKey });
  return {
    store,
    user,
    db,
    path,
    clock,
    nodes,
    save,
    close: () => {
      db.close();
      store.close();
    },
  };
}
const rejected = (status: number) => (e: unknown) =>
  e instanceof DomainError && e.status === status;

test("versioned editable DAG preserves defaults, branching progress and all rewards", () => {
  const f = fixture();
  try {
    assert.equal(f.store.dashboard(f.user.id).skillTreeRevision, 0);
    f.store.updateSkill(f.user.id, "computer", 2);
    const before = f.store.exportData(f.user.id).tables;
    const nodes = [
      ...f.nodes(),
      {
        key: "writing",
        name: "Writing",
        description: "An independent branch",
        prerequisites: [],
      },
      {
        key: "research_notes",
        name: "Research notes",
        description: "Both foundations",
        prerequisites: ["computer", "writing"],
      },
    ];
    f.save(nodes);
    assert.equal(f.store.dashboard(f.user.id).skillTreeRevision, 1);
    assert.throws(
      () => f.store.updateSkill(f.user.id, "research_notes", 1),
      /前置技能/,
    );
    f.store.updateSkill(f.user.id, "writing", 1);
    f.store.updateSkill(f.user.id, "research_notes", 3);
    assert.throws(
      () => f.store.updateSkill(f.user.id, "writing", 0),
      /后续技能/,
    );
    const state = f.store.dashboard(f.user.id);
    assert.equal(state.skills.find((s) => s.key === "computer")!.level, 2);
    assert.equal(
      state.skills.find((s) => s.key === "research_notes")!.level,
      3,
    );
    assert.deepEqual(
      f.store.exportData(f.user.id).tables.ledger,
      before.ledger,
    );
    assert.deepEqual(
      f.store.exportData(f.user.id).tables.observations,
      before.observations,
    );
    const renamed = f
      .nodes()
      .map((s) =>
        s.key === "computer" ? { ...s, name: "Computer foundations" } : s,
      );
    f.save(renamed);
    assert.equal(f.store.skillTreeHistory(f.user.id).length, 2);
    assert.equal(
      f.store.skillTreeHistory(f.user.id)[1].nodes[0].name,
      "计算机基础",
    );
  } finally {
    f.close();
  }
});

test("cycles, missing/self/duplicate dependencies, missing keys and progress-invalidating edits are atomic", () => {
  const f = fixture();
  try {
    f.store.updateSkill(f.user.id, "computer", 1);
    f.store.updateSkill(f.user.id, "python", 1);
    const baseline = f.store.exportData(f.user.id).tables;
    const original = f.nodes();
    const cases = [
      original.map((s) =>
        s.key === "computer" ? { ...s, prerequisites: ["research"] } : s,
      ),
      original.map((s) =>
        s.key === "computer" ? { ...s, prerequisites: ["computer"] } : s,
      ),
      original.map((s) =>
        s.key === "python" ? { ...s, prerequisites: ["missing"] } : s,
      ),
      original.map((s) =>
        s.key === "python"
          ? { ...s, prerequisites: ["computer", "computer"] }
          : s,
      ),
      original.map((s) =>
        s.key === "python" ? { ...s, prerequisites: ["algorithm"] } : s,
      ),
      original.slice(1),
      [...original, original[0]],
      original.map((s) => (s.key === "python" ? { ...s, name: " " } : s)),
      [
        ...original,
        { key: "bad/key", name: "Invalid", description: "", prerequisites: [] },
      ],
      [
        ...original,
        { key: "starter", name: "Starter", description: "", prerequisites: [] },
      ].map((s) =>
        s.key === "python" ? { ...s, prerequisites: ["starter"] } : s,
      ),
    ];
    for (const nodes of cases) {
      assert.throws(() => f.save(nodes), rejected(400));
      assert.deepEqual(f.store.exportData(f.user.id).tables, baseline);
    }
    assert.throws(
      () =>
        f.store.saveSkillTree("missing", {
          nodes: original,
          revision: 0,
          requestKey: randomUUID(),
        }),
      rejected(401),
    );
    assert.throws(() => f.store.skillTreeHistory("missing"), rejected(401));
  } finally {
    f.close();
  }
});

test("saved request replay, conflicting reuse and optimistic versions never overwrite later edits", () => {
  const f = fixture();
  try {
    const nodes = f
      .nodes()
      .map((s) => (s.key === "python" ? { ...s, name: "Python practice" } : s));
    const key = randomUUID();
    f.save(nodes, 0, key);
    const first = f.store.exportData(f.user.id).tables;
    f.save(nodes, 0, key);
    assert.deepEqual(f.store.exportData(f.user.id).tables, first);
    assert.throws(() => f.save(f.nodes(), 0), rejected(409));
    assert.throws(
      () =>
        f.save(
          [
            ...nodes,
            { key: "extra", name: "Extra", description: "", prerequisites: [] },
          ],
          0,
          key,
        ),
      rejected(409),
    );
    f.save(f.nodes());
    assert.deepEqual(f.store.exportData(f.user.id).tables, first);
    f.save(
      f
        .nodes()
        .map((s) =>
          s.key === "python" ? { ...s, description: "New description" } : s,
        ),
    );
    f.save(nodes, 0, key);
    assert.equal(f.store.dashboard(f.user.id).skillTreeRevision, 2);
    assert.equal(
      f.store.dashboard(f.user.id).skills.find((s) => s.key === "python")!
        .description,
      "New description",
    );
  } finally {
    f.close();
  }
});

test("definition write failure leaves all prior data and version unchanged", () => {
  const f = fixture();
  try {
    f.db.exec(
      "CREATE TRIGGER reject_skill_tree BEFORE INSERT ON skill_tree_versions BEGIN SELECT RAISE(ABORT,'injected tree failure'); END;",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () =>
        f.save([
          ...f.nodes(),
          { key: "extra", name: "Extra", description: "", prerequisites: [] },
        ]),
      /injected tree failure/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});

test("v9 upgrade preserves every old table and skill progress; restart and encrypted restore retain edited tree", async () => {
  mkdirSync("artifacts/g005", { recursive: true });
  const oldPath = `artifacts/g005/v9-${randomUUID()}.sqlite`;
  const old = new DatabaseSync(oldPath);
  runMigrations(old, migrations.slice(0, 9));
  old.exec(
    "PRAGMA foreign_keys=ON; INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','Asia/Shanghai','2026-10-01'); INSERT INTO skill_progress VALUES('old','computer',3,'2026-10-01');",
  );
  const tables = old
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name<>'schema_versions'",
    )
    .all() as { name: string }[];
  const before = Object.fromEntries(
    tables.map(({ name }) => [
      name,
      old.prepare(`SELECT * FROM ${name}`).all(),
    ]),
  );
  old.close();
  const upgraded = createStore(oldPath);
  try {
    const db = new DatabaseSync(oldPath);
    for (const [name, rows] of Object.entries(before))
      assert.deepEqual(db.prepare(`SELECT * FROM ${name}`).all(), rows);
    db.close();
    assert.equal(upgraded.dashboard("old").skills[0].level, 3);
    assert.equal(upgraded.readiness().schemaVersion, 21);
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    f.store.updateSkill(f.user.id, "computer", 4);
    f.save([
      ...f.nodes(),
      {
        key: "music",
        name: "Music",
        description: "Practice",
        prerequisites: [],
      },
    ]);
    f.store.updateSkill(f.user.id, "music", 2);
    const expected = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, expected);
      assert.equal(
        reopened.authenticate("Skill-tree-test-2026")?.id,
        f.user.id,
      );
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/g005/${randomUUID()}.eobak`,
      restoredPath = `artifacts/g005/${randomUUID()}.sqlite`;
    await createBackup(f.path, bundle, "G005-backup-test-2026");
    await restoreBackup(bundle, restoredPath, "G005-backup-test-2026");
    const restored = createStore(
      restoredPath + "/earth-online.sqlite",
      f.clock,
    );
    try {
      assert.deepEqual(restored.exportData(f.user.id).tables, expected);
      assert.equal(
        restored.authenticate("Skill-tree-test-2026")?.id,
        f.user.id,
      );
    } finally {
      restored.close();
    }
  } finally {
    f.close();
  }
});

test("skill configuration HTTP keeps auth, LV10 seal, same-origin protection and concurrent idempotency", async () => {
  const f = fixture(),
    server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/skills/tree`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const input = {
    revision: 0,
    requestKey: randomUUID(),
    nodes: [
      ...f.nodes(),
      { key: "tree", name: "Tree", description: "", prerequisites: [] },
    ],
  };
  const post = (headers: Record<string, string> = { Cookie: cookie }) =>
    fetch(base + "/configuration", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(input),
    });
  try {
    assert.equal((await post({})).status, 401);
    assert.equal((await post()).status, 403);
    for (let i = 0; i < 75; i++) {
      const t = f.store.createTask(f.user.id, {
        title: `Isolated ${i}`,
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
    const results = await Promise.all([post(), post()]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200],
    );
    assert.equal(f.store.dashboard(f.user.id).skillTreeRevision, 1);
    const treeProgress = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ level: 1 }),
    });
    assert.equal(treeProgress.status, 200);
    assert.equal(
      f.store.dashboard(f.user.id).skills.find((s) => s.key === "tree")?.level,
      1,
    );
    const history = await fetch(base + "/history", {
      headers: { Cookie: cookie },
    });
    assert.equal(history.status, 200);
    assert.equal((await history.json()).length, 1);
    assert.equal(
      f.store.exportData(f.user.id).tables.skill_tree_versions.length,
      1,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    f.close();
  }
});
