import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
import { migrations, runMigrations } from "../server/db/migrations.ts";
function fixture() {
  mkdirSync("artifacts/attribute-definitions", { recursive: true });
  const path = `artifacts/attribute-definitions/${randomUUID()}.sqlite`,
    store = createStore(path, () => new Date("2026-11-03T04:00:00Z"));
  const user = store.createUser({
      nickname: "Definitions",
      password: "Definitions-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  const read = () => store.attributeDefinitions.read(user.id);
  const definition = {
    key: `custom_${randomUUID()}`,
    name: "专注自评",
    short: "专注",
    description: "私有说明",
    unit: "分" as const,
    parent: null,
    method: "本人按完成专注计划的主观感受评分",
    order: 20,
    active: true,
  };
  const save = (
    d = definition,
    revision = read().revision,
    requestKey = randomUUID(),
  ) =>
    store.attributeDefinitions.save(user.id, {
      definition: Object.fromEntries(
        Object.keys(definition).map((k) => [k, d[k as keyof typeof d]]),
      ),
      revision,
      requestKey,
    });
  return {
    path,
    store,
    user,
    db,
    read,
    definition,
    save,
    close() {
      db.close();
      store.close();
    },
  };
}
test("versioned definitions seed all eleven keys and extend private scoring without rewriting existing records or economic history", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.read().definitions.length, 11);
    f.save();
    assert.equal(f.store.dashboard(f.user.id).attributes.length, 12);
    assert.equal(f.store.dashboard(f.user.id).attributes.at(-1)!.score, null);
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 0 },
      { [f.definition.key]: 1 },
    );
    assert.equal(f.store.dashboard(f.user.id).attributes.at(-1)!.score, 0);
    const after = f.store.exportData(f.user.id).tables;
    for (const table of Object.keys(before))
      if (
        ![
          "observations",
          "attribute_definition_versions",
          "attribute_definition_operations",
          "observation_definition_links",
        ].includes(table)
      )
        assert.deepEqual(after[table], before[table], table);
    assert.equal(after.observations.length, before.observations.length + 1);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
  } finally {
    f.close();
  }
});
test("configuration replay, concurrent revisions, duplicate keys/names and built-in semantic changes reject atomically", () => {
  const f = fixture();
  try {
    const key = randomUUID();
    f.save(f.definition, 0, key);
    assert.deepEqual(f.save(f.definition, 0, key), { revision: 1 });
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.save({ ...f.definition, name: "Different" }, 0, key));
    assert.throws(() => f.save({ ...f.definition, name: "Different" }, 0));
    assert.throws(() =>
      f.save({ ...f.definition, key: `custom_${randomUUID()}` }),
    );
    const builtin = f.read().definitions[0];
    assert.throws(() => f.save({ ...builtin, active: false }));
    assert.throws(() => f.save({ ...builtin, method: "changed" }));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec(
      "CREATE TRIGGER definition_fault BEFORE INSERT ON attribute_definition_operations BEGIN SELECT RAISE(ABORT,'definition fault'); END",
    );
    assert.throws(
      () => f.save({ ...f.definition, name: "Not saved" }),
      /definition fault/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("method revisions bind original definitions, reject stale writes, preserve inactive history, and never join unlike methods", () => {
  const f = fixture();
  try {
    f.save();
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 20 },
      { [f.definition.key]: 1 },
    );
    f.save({ ...f.definition, method: "新的本人主观方法" });
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === f.definition.key)!.score,
      null,
    );
    assert.throws(() =>
      f.store.assess(
        f.user.id,
        { [f.definition.key]: 30 },
        { [f.definition.key]: 1 },
      ),
    );
    assert.throws(() => f.store.assess(f.user.id, { [f.definition.key]: 30 }));
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 30 },
      { [f.definition.key]: 2 },
    );
    const h = f.store.attributeHistory(f.user.id, {
      attribute: f.definition.key,
      window: "all",
    });
    assert.equal(h.records.length, 2);
    assert.equal(h.records[0].definition!.version, 1);
    assert.equal(h.records[1].definition!.version, 2);
    assert.notEqual(h.records[0].comparisonKey, h.records[1].comparisonKey);
    assert.equal(h.records[1].methodChanged, true);
    f.save({ ...f.definition, active: false, method: "新的本人主观方法" });
    assert.throws(() =>
      f.store.assess(
        f.user.id,
        { [f.definition.key]: 0 },
        { [f.definition.key]: 3 },
      ),
    );
    assert.equal(
      f.store.attributeHistory(f.user.id, {
        attribute: f.definition.key,
        window: "all",
      }).records.length,
      2,
    );
    f.save({ ...f.definition, method: "新的本人主观方法" });
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 0 },
      { [f.definition.key]: 4 },
    );
    assert.equal(
      f.store
        .attributeHistory(f.user.id, {
          attribute: f.definition.key,
          window: "all",
        })
        .records.at(-1)!.comparisonKey,
      h.records[1].comparisonKey,
    );
    assert.equal(
      f.store.attributeDefinitions.history(f.user.id, f.definition.key).length,
      4,
    );
  } finally {
    f.close();
  }
});
test("legacy built-in rows retain original provenance and metadata renaming does not change score or core protocol", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables.observations;
    const builtin = f.read().definitions.find((d) => d.key === "learning")!;
    f.save({ ...builtin, name: "学习记录", short: "学习录", order: 99 });
    assert.deepEqual(f.store.exportData(f.user.id).tables.observations, before);
    assert.equal(
      f.store.dashboard(f.user.id).attributes.find((a) => a.key === "learning")!
        .name,
      "学习记录",
    );
    const h = f.store.attributeHistory(f.user.id, {
      attribute: "learning",
      window: "all",
    });
    assert.equal(h.records[0].definition!.version, 1);
    assert.equal(h.records[0].score, 0);
    assert.throws(() =>
      f.store.attributeDefinitions.history("missing", "learning"),
    );
    assert.throws(() => f.save({ ...f.definition, key: "learning2" }));
  } finally {
    f.close();
  }
});
test("custom definitions and scores are excluded from AI evidence and route context", async () => {
  const f = fixture();
  try {
    const before = f.store.growthReports.capture(f.user.id, 7);
    f.save();
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 30 },
      { [f.definition.key]: 1 },
    );
    assert.deepEqual(f.store.growthReports.capture(f.user.id, 7), before);
    const { captureSnapshot } = await import("../server/weakness/snapshot.ts");
    const s = captureSnapshot(
      f.db,
      f.user,
      new Date("2026-11-03T04:00:00Z"),
      7,
      false,
      [],
    );
    assert.ok(!JSON.stringify(s).includes(f.definition.key));
    const { SystemService } = await import("../server/system/service.ts");
    const { ATTRIBUTES } = await import("../src/shared.ts");
    const route = {
      title: "Test route",
      description: "Test",
      horizon: "Three months",
      steps: ["Learn", "Build"],
    };
    f.store.system.saveAssessment(f.user.id, {
      summary: "Test",
      attributes: Object.fromEntries(
        ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "Test" }]),
      ),
      talent: {
        name: "Test",
        description: "Test",
        attribute: "learning",
        strength: 55,
      },
      route,
    });
    const builtin = f.read().definitions.find((d) => d.key === "learning")!;
    f.save({
      ...builtin,
      name: "私有显示别名",
      description: "不应发送的私有说明",
    });
    let context: unknown;
    const service = new SystemService(f.store, {
      status: () => ({
        configured: true,
        model: "isolated",
        region: "test",
        source: "test",
      }),
      chat: async () => "",
      json: async (_instruction, data) => {
        context = data;
        return { route };
      },
    });
    service.awaken(f.user.id);
    service.approveRoute(f.user.id);
    await service.reviewRoute(f.user.id, "本人请求复盘");
    const captured = JSON.stringify(context);
    assert.ok(!captured.includes(f.definition.key));
    assert.ok(!captured.includes(f.definition.description));
    assert.ok(!captured.includes("私有显示别名"));
    assert.ok(!captured.includes("不应发送的私有说明"));
  } finally {
    f.close();
  }
});
test("v15 migration, restart and encrypted restore preserve original account, observations and all definition versions", async () => {
  mkdirSync("artifacts/attribute-definitions", { recursive: true });
  const old = `artifacts/attribute-definitions/old-${randomUUID()}.sqlite`;
  const db = new DatabaseSync(old);
  runMigrations(db, migrations.slice(0, 15));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','old','unchanged','UTC','2026-10-14'); INSERT INTO observations VALUES('legacy','old','learning',12.5,'legacy_external','2026-10-14');",
  );
  db.close();
  const upgraded = createStore(old);
  try {
    assert.equal(upgraded.readiness().schemaVersion, 16);
    assert.equal(
      upgraded.attributeDefinitions.read("old").definitions.length,
      11,
    );
    assert.equal(
      upgraded.exportData("old").tables.observation_definition_links.length,
      0,
    );
    assert.equal(
      (upgraded.exportData("old").tables.observations[0] as any).score,
      12.5,
    );
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    f.save();
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 0 },
      { [f.definition.key]: 1 },
    );
    f.save({ ...f.definition, name: "改名保留" });
    const exported = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, exported);
    } finally {
      reopened.close();
    }
    const backup = `artifacts/attribute-definitions/${randomUUID()}.eobak`;
    await createBackup(f.path, backup, "Definitions-backup-2026");
    const result = await restoreBackup(
        backup,
        `artifacts/attribute-definitions/restored-${randomUUID()}`,
        "Definitions-backup-2026",
      ),
      restored = createStore(result.databasePath);
    try {
      assert.equal(
        restored.authenticate("Definitions-test-2026")?.id,
        f.user.id,
      );
      assert.deepEqual(restored.exportData(f.user.id).tables, exported);
    } finally {
      restored.close();
    }
  } finally {
    f.close();
  }
});

test("observation and definition binding failures roll back all score rows and retain preexisting history", () => {
  const f = fixture();
  try {
    f.save();
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER binding_fault BEFORE INSERT ON observation_definition_links BEGIN SELECT RAISE(ABORT,'binding fault'); END",
    );
    assert.throws(
      () =>
        f.store.assess(
          f.user.id,
          { learning: 60, [f.definition.key]: 20 },
          { learning: 1, [f.definition.key]: 1 },
        ),
      /binding fault/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("HTTP definitions use auth, original growth gate, strict same-origin input and idempotent configuration", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (
    path: string,
    body: unknown,
    headers: Record<string, string> = { Cookie },
  ) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base + "/attributes/definitions")).status, 401);
    assert.equal(
      (await fetch(base + "/attributes/definitions", { headers: { Cookie } }))
        .status,
      403,
    );
    for (let i = 0; i < 6; i++) {
      const t = f.store.createTask(f.user.id, {
        title: `unlock ${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, t.id);
    }
    const input = {
      revision: 0,
      requestKey: randomUUID(),
      definition: f.definition,
    };
    assert.equal(
      (
        await post("/attributes/definitions", input, {
          Cookie,
          Origin: "https://invalid.example",
        })
      ).status,
      403,
    );
    const before = f.store.exportData(f.user.id).tables;
    for (const definition of [
      { ...f.definition, unit: "小时" },
      { ...f.definition, parent: "learning" },
      { ...f.definition, order: -1 },
      { ...f.definition, source: "ai" },
    ])
      assert.equal(
        (await post("/attributes/definitions", { ...input, definition }))
          .status,
        400,
      );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    const responses = await Promise.all([
      post("/attributes/definitions", input),
      post("/attributes/definitions", input),
    ]);
    assert.deepEqual(
      responses.map((r) => r.status),
      [200, 200],
    );
    assert.equal(f.read().revision, 1);
    assert.equal(
      (
        await post("/attributes", {
          values: { [f.definition.key]: 0 },
          definitionVersions: { [f.definition.key]: 1 },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await post("/attributes", {
          values: { [f.definition.key]: 5 },
          definitionVersions: { [f.definition.key]: 2 },
        })
      ).status,
      409,
    );
    const response = await fetch(base + "/attributes/definitions", {
      headers: { Cookie },
    });
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).definitions.length, 12);
    assert.equal(
      (
        await fetch(
          base + `/attributes/definitions/${f.definition.key}/history`,
          { headers: { Cookie } },
        )
      ).status,
      200,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("metadata-only custom edits retain comparable score and append a distinct version without rewriting old names", () => {
  const f = fixture();
  try {
    f.save();
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 0 },
      { [f.definition.key]: 1 },
    );
    f.save({ ...f.definition, name: "新的显示名称", order: 2 });
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === f.definition.key)!.score,
      0,
    );
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 10 },
      { [f.definition.key]: 2 },
    );
    const h = f.store.attributeHistory(f.user.id, {
      attribute: f.definition.key,
      window: "all",
    });
    assert.equal(h.records[0].definition!.name, "专注自评");
    assert.equal(h.records[1].definition!.name, "新的显示名称");
    assert.equal(h.records[0].comparisonKey, h.records[1].comparisonKey);
  } finally {
    f.close();
  }
});

test("returning to an earlier method starts a new epoch and cannot resurrect an old current score", () => {
  const f = fixture();
  try {
    f.save();
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 20 },
      { [f.definition.key]: 1 },
    );
    f.save({ ...f.definition, method: "第二种主观方法" });
    f.save(f.definition);
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === f.definition.key)!.score,
      null,
    );
    f.store.assess(
      f.user.id,
      { [f.definition.key]: 30 },
      { [f.definition.key]: 3 },
    );
    const h = f.store.attributeHistory(f.user.id, {
      attribute: f.definition.key,
      window: "all",
    });
    assert.notEqual(h.records[0].comparisonKey, h.records[1].comparisonKey);
  } finally {
    f.close();
  }
});
