import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { analyzePersonality } from "../src/personality/questionnaire.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
import { runMigrations, migrations } from "../server/db/migrations.ts";
function fixture() {
  mkdirSync("artifacts/personality", { recursive: true });
  const path = `artifacts/personality/${randomUUID()}.sqlite`,
    store = createStore(path, () => new Date("2026-11-03T04:00:00Z")),
    user = store.createUser({
      nickname: "Reflection test",
      password: "Personality-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  const read = () => store.personality.read(user.id);
  const save = (
    id = randomUUID(),
    answers: Record<string, number | null> = { social1: 0, social2: 0 },
    revision = read().revision,
    requestKey = randomUUID(),
  ) =>
    store.personality.write(user.id, {
      revision,
      requestKey,
      operation: {
        kind: "save",
        id,
        consent: true,
        questionnaireVersion: 1,
        answers,
      },
    });
  const action = (kind: "confirm" | "withdraw" | "delete", id: string) =>
    store.personality.write(user.id, {
      revision: read().revision,
      requestKey: randomUUID(),
      operation: {
        kind,
        id,
        ...(kind === "delete" ? { confirmed: true } : {}),
      },
    });
  return {
    store,
    user,
    db,
    path,
    read,
    save,
    action,
    close() {
      db.close();
      store.close();
    },
  };
}
test("reflection distinguishes zero, explicit unknown and omitted answers with traceable insufficient dimensions", () => {
  const r = analyzePersonality({ social1: 0, social2: null });
  assert.equal(r.dimensions[0].known, 1);
  assert.equal(r.dimensions[0].unknown, 1);
  assert.equal(r.dimensions[0].missing, 1);
  assert.equal(r.dimensions[0].mean, null);
  assert.equal(r.dimensions[0].basis[0].value, 0);
  const full = analyzePersonality({ social1: 0, social2: 4 });
  assert.equal(full.dimensions[0].mean, 2);
  assert.equal(full.dimensions[0].varied, true);
  assert.ok(full.dimensions[0].description.includes("情境"));
  assert.equal(
    analyzePersonality({}).dimensions.every((d) => d.mean === null),
    true,
  );
});
test("saving needs consent and valid version/answers, remains draft, preserves every other business table and AI evidence", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables,
      ai = f.store.growthReports.capture(f.user.id, 7);
    const id = randomUUID();
    for (const patch of [
      { consent: false },
      { questionnaireVersion: 2 },
      { answers: { social1: 5 } },
      { answers: { extra: 0 } },
    ])
      assert.throws(() =>
        f.store.personality.write(f.user.id, {
          revision: 0,
          requestKey: randomUUID(),
          operation: {
            kind: "save",
            id,
            consent: true,
            questionnaireVersion: 1,
            answers: {},
            ...patch,
          },
        }),
      );
    f.save(id, { social1: 0, social2: null });
    const d = f.store.personality.detail(f.user.id, id);
    assert.equal(d.record.status, "draft");
    assert.equal(d.versions[0].answers.social1, 0);
    assert.equal(d.versions[0].answers.social2, null);
    assert.equal(f.read().currentId, null);
    assert.throws(() => f.action("confirm", id));
    const after = f.store.exportData(f.user.id).tables;
    for (const name in before)
      if (!name.startsWith("personality_"))
        assert.deepEqual(after[name], before[name], name);
    assert.deepEqual(f.store.growthReports.capture(f.user.id, 7), ai);
  } finally {
    f.close();
  }
});
test("confirm, replace, withdraw and edit never revive older confirmed descriptions or alter original versions", () => {
  const f = fixture();
  try {
    const a = randomUUID(),
      b = randomUUID();
    f.save(a);
    f.action("confirm", a);
    assert.equal(f.read().currentId, a);
    f.save(b, { social1: 4, social2: 4 });
    f.action("confirm", b);
    assert.equal(f.read().currentId, b);
    assert.equal(
      f.store.personality.detail(f.user.id, a).record.status,
      "superseded",
    );
    f.action("withdraw", b);
    assert.equal(f.read().currentId, null);
    f.save(a, { social1: 1, social2: 1 });
    assert.equal(f.read().currentId, null);
    const d = f.store.personality.detail(f.user.id, a);
    assert.equal(d.versions.length, 2);
    assert.equal(d.versions[0].answers.social1, 0);
    assert.equal(d.record.status, "draft");
    f.action("confirm", a);
    f.save(a, { social1: 2, social2: 2 });
    assert.equal(f.read().currentId, null);
  } finally {
    f.close();
  }
});
test("idempotent retries, stale revisions and storage faults cannot append partial questionnaires", () => {
  const f = fixture();
  try {
    const id = randomUUID(),
      key = randomUUID();
    f.save(id, { social1: 0, social2: 0 }, 0, key);
    f.save(id, { social1: 0, social2: 0 }, 0, key);
    assert.equal(f.read().revision, 1);
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.save(id, { social1: 4 }, 0, key));
    assert.throws(() => f.save(id, { social1: 4 }, 0));
    f.db.exec(
      "CREATE TRIGGER personality_fault BEFORE INSERT ON personality_operations BEGIN SELECT RAISE(ABORT,'personality fault'); END",
    );
    assert.throws(
      () => f.save(id, { social1: 4, social2: 4 }),
      /personality fault/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("explicit deletion clears all original answers/results and retry fingerprints, rejects old replay, and leaves other records intact", () => {
  const f = fixture();
  try {
    const id = randomUUID(),
      other = randomUUID(),
      key = randomUUID();
    f.save(id, { social1: 0, social2: 0 }, 0, key);
    f.save(id, { social1: 4, social2: 4 });
    f.save(other);
    f.action("delete", id);
    const d = f.store.personality.detail(f.user.id, id);
    assert.equal(d.record.status, "deleted");
    assert.deepEqual(d.versions, []);
    assert.throws(() => f.save(id, { social1: 0, social2: 0 }, 0, key));
    assert.throws(() => f.save(id));
    const versions = f.db
      .prepare(
        "SELECT answers_json,result_json FROM personality_versions WHERE assessment_id=?",
      )
      .all(id);
    assert.ok(
      versions.every((v) => v.answers_json === null && v.result_json === null),
    );
    assert.equal(
      f.store.personality.detail(f.user.id, other).versions.length,
      1,
    );
    assert.equal(f.read().currentId, null);
    assert.throws(() => f.store.personality.detail("missing", id));
  } finally {
    f.close();
  }
});
test("v16 upgrade, restart and encrypted new-directory restore preserve original account and private versions including tombstones", async () => {
  mkdirSync("artifacts/personality", { recursive: true });
  const path = `artifacts/personality/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(db, migrations.slice(0, 16));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','UTC','2026-11-01')",
  );
  db.close();
  const upgraded = createStore(path);
  try {
    assert.equal(upgraded.readiness().schemaVersion, 19);
    assert.equal(upgraded.personality.read("old").records.length, 0);
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    const a = randomUUID(),
      b = randomUUID();
    f.save(a);
    f.action("confirm", a);
    f.save(b);
    f.action("delete", b);
    const tables = f.store.exportData(f.user.id).tables,
      reopened = createStore(f.path);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, tables);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/personality/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Personality-backup-2026");
    const restored = await restoreBackup(
        bundle,
        `artifacts/personality/restore-${randomUUID()}`,
        "Personality-backup-2026",
      ),
      store = createStore(restored.databasePath);
    try {
      assert.equal(store.authenticate("Personality-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, tables);
      assert.equal(store.personality.read(f.user.id).currentId, a);
    } finally {
      store.close();
    }
  } finally {
    f.close();
  }
});

test("HTTP reflection is voluntary at LV1, authenticated, same-origin and strictly scoped without any model call", async () => {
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
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/personality`,
    Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (body: unknown, extra: Record<string, string> = { Cookie }) =>
    fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...extra },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base)).status, 401);
    const response = await fetch(base, { headers: { Cookie } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const input = {
      revision: 0,
      requestKey: randomUUID(),
      operation: {
        kind: "save",
        id: randomUUID(),
        consent: true,
        questionnaireVersion: 1,
        answers: { social1: 0, social2: 0 },
      },
    };
    assert.equal(
      (await post(input, { Cookie, Origin: "https://invalid.example" })).status,
      403,
    );
    assert.equal(
      (
        await post({
          ...input,
          operation: { ...input.operation, consent: false },
        })
      ).status,
      400,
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
    const results = await Promise.all([post(input), post(input)]);
    assert.deepEqual(
      results.map((r) => r.status),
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
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("failed deletion rolls back answer clearing and operation redaction, read-only probes never change data", () => {
  const f = fixture();
  try {
    const id = randomUUID();
    f.save(id);
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER deletion_fault BEFORE INSERT ON personality_operations WHEN NEW.kind='delete' BEGIN SELECT RAISE(ABORT,'deletion fault'); END",
    );
    assert.throws(() => f.action("delete", id), /deletion fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("PRAGMA query_only=ON");
    assert.equal(f.store.personality.read(f.user.id).records.length, 1);
    assert.equal(f.store.personality.detail(f.user.id, id).versions.length, 1);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("questionnaire and result snapshots remain frozen across edits and deleted saves never expose hidden private history", () => {
  const f = fixture();
  try {
    const id = randomUUID();
    f.save(id, { social1: 0, social2: 4 });
    const original = f.store.personality.detail(f.user.id, id).versions[0];
    f.save(id, { social1: 4, social2: 4 });
    const detail = f.store.personality.detail(f.user.id, id);
    assert.deepEqual(detail.versions[0], original);
    assert.equal(detail.versions[0].questionnaire.questions.length, 12);
    assert.equal(detail.versions[0].result.methodVersion, "reflection_v1");
    f.action("delete", id);
    assert.equal(f.read().records[0].status, "deleted");
    assert.deepEqual(f.store.personality.detail(f.user.id, id).versions, []);
  } finally {
    f.close();
  }
});
