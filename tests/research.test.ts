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
  mkdirSync("artifacts/research", { recursive: true });
  const path = `artifacts/research/${randomUUID()}.sqlite`,
    clock = () => new Date("2026-11-02T05:00:00Z");
  const store = createStore(path, clock),
    user = store.createUser({
      nickname: "Research isolated",
      password: "Research-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 42 },
    }),
    db = new DatabaseSync(path);
  const read = () => store.research.read(user.id);
  const record = {
    id: randomUUID(),
    topic: "手动研究",
    date: "2026-11-02",
    sources: [
      {
        title: "公开资料",
        url: "https://example.org/reference",
        claim: "宣传陈述待验证",
        verification: "unverified",
        basis: "",
      },
    ],
    analysis: "这是分析判断",
    scope: "单用户成长",
    limitations: "未运行第三方项目",
  };
  const suggestion = {
    id: randomUUID(),
    researchId: record.id,
    title: "增加候选机制",
    proposal: "开发建议",
    value: "减少遗漏",
    cost: "需要单独估算",
    risk: "不能自动执行",
  };
  const write = (
    operation: unknown,
    revision = read().revision,
    requestKey = randomUUID(),
  ) =>
    store.research.write(user.id, { revision, requestKey, operation } as never);
  return {
    path,
    clock,
    store,
    user,
    db,
    read,
    record,
    suggestion,
    write,
    close() {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
test("research starts empty, GET is read only, separates claims from analysis and never changes other business data", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.deepEqual(f.read(), { revision: 0, records: [], suggestions: [] });
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.write({ kind: "record", record: f.record });
    f.write({ kind: "suggestion", suggestion: f.suggestion });
    const s = f.read();
    assert.equal(s.records[0].sources[0].verification, "unverified");
    assert.equal(s.records[0].analysis, "这是分析判断");
    assert.equal(s.suggestions[0].decision, "pending");
    assert.equal(s.suggestions[0].development, "unplanned");
    assert.equal(s.suggestions[0].installation, "not_installed");
    const after = f.store.exportData(f.user.id).tables;
    for (const name of Object.keys(before))
      if (name !== "research_versions")
        assert.deepEqual(after[name], before[name], name);
    assert.throws(() => f.store.research.read("foreign"), status(401));
    assert.throws(() => f.store.research.history("foreign"), status(401));
    assert.throws(
      () => f.store.research.write("foreign", {} as never),
      status(401),
    );
  } finally {
    f.close();
  }
});
test("research validates dates URLs verification basis and unknown fields without storing invalid input", () => {
  const f = fixture();
  try {
    for (const date of ["2026-02-30", "2026-13-01", "tomorrow"])
      assert.throws(
        () => f.write({ kind: "record", record: { ...f.record, date } }),
        status(400),
      );
    for (const url of [
      "javascript:alert(1)",
      "file:///C:/private",
      "https://user:secret@example.org",
      "http://localhost/x",
      "http://127.0.0.1/x",
      "http://192.168.1.2/x",
    ])
      assert.throws(
        () =>
          f.write({
            kind: "record",
            record: { ...f.record, sources: [{ ...f.record.sources[0], url }] },
          }),
        status(400),
      );
    assert.throws(
      () =>
        f.write({
          kind: "record",
          record: {
            ...f.record,
            sources: [
              { ...f.record.sources[0], verification: "verified", basis: "" },
            ],
          },
        }),
      status(400),
    );
    assert.throws(
      () =>
        f.write({ kind: "record", record: { ...f.record, installed: true } }),
      status(400),
    );
    assert.throws(
      () => f.write({ kind: "suggestion", suggestion: f.suggestion }),
      status(404),
    );
    assert.equal(f.read().revision, 0);
  } finally {
    f.close();
  }
});
test("decisions preserve history and adoption only enters candidate planning; titles deduplicate across archives", () => {
  const f = fixture();
  try {
    f.write({ kind: "record", record: f.record });
    f.write({ kind: "suggestion", suggestion: f.suggestion });
    for (const decision of [
      "accepted",
      "deferred",
      "rejected",
      "pending",
      "accepted",
    ]) {
      f.write({
        kind: "decision",
        id: f.suggestion.id,
        decision,
        reason: "明确重新考虑",
      });
      assert.equal(f.read().suggestions[0].decision, decision);
      assert.equal(f.read().suggestions[0].development, "unplanned");
      assert.equal(f.read().suggestions[0].installation, "not_installed");
    }
    assert.equal(f.store.research.history(f.user.id).length, 7);
    assert.equal(
      f.store.research.version(f.user.id, 3).suggestions[0].decision,
      "accepted",
    );
    assert.throws(
      () =>
        f.write({
          kind: "decision",
          id: f.suggestion.id,
          decision: "installed",
          reason: "no",
        }),
      status(400),
    );
    assert.throws(
      () =>
        f.write({
          kind: "decision",
          id: f.suggestion.id,
          decision: "rejected",
          reason: " ",
        }),
      status(400),
    );
    assert.throws(
      () =>
        f.write({
          kind: "suggestion",
          suggestion: {
            ...f.suggestion,
            id: randomUUID(),
            title: " 增加候选机制 ",
          },
        }),
      status(409),
    );
    f.write({
      kind: "suggestion",
      suggestion: { ...f.suggestion, proposal: "内容已更改" },
    });
    assert.equal(f.read().suggestions[0].decision, "pending");
    f.write({ kind: "record", record: { ...f.record, topic: "修订主题" } });
    assert.equal(
      f.store.research.version(f.user.id, 1).records[0].topic,
      "手动研究",
    );
    assert.throws(() => f.store.research.version(f.user.id, 999), status(404));
  } finally {
    f.close();
  }
});
test("request replay is stable after later edits and stale or changed requests cannot overwrite history", () => {
  const f = fixture();
  try {
    const request = randomUUID(),
      op = { kind: "record", record: f.record };
    const result = f.write(op, 0, request);
    f.write({ kind: "record", record: { ...f.record, topic: "新主题" } });
    const before = f.store.exportData(f.user.id).tables;
    assert.deepEqual(f.write(op, 0, request), result);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(
      () =>
        f.write({ ...op, record: { ...f.record, topic: "伪造" } }, 0, request),
      status(409),
    );
    assert.throws(() => f.write(op, 0), status(409));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("injected storage failures roll back both state and audit and allow same request retry", () => {
  const f = fixture();
  try {
    f.write({ kind: "record", record: f.record });
    f.db.exec(
      "CREATE TABLE research_fault(enabled INTEGER); INSERT INTO research_fault VALUES(1); CREATE TRIGGER research_fail BEFORE INSERT ON research_versions WHEN (SELECT enabled FROM research_fault)=1 BEGIN SELECT RAISE(ABORT,'research fault'); END;",
    );
    const before = f.read(),
      op = { kind: "suggestion", suggestion: f.suggestion },
      key = randomUUID();
    assert.throws(() => f.write(op, 1, key), /research fault/);
    assert.deepEqual(f.read(), before);
    assert.equal(f.store.research.history(f.user.id).length, 1);
    f.db.exec("UPDATE research_fault SET enabled=0");
    f.write(op, 1, key);
    assert.equal(f.read().suggestions.length, 1);
  } finally {
    f.close();
  }
});
test("v12 migration preserves every old table and restart/export/encrypted restore retain original password and research", async () => {
  mkdirSync("artifacts/research", { recursive: true });
  const path = `artifacts/research/v12-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(db, migrations.slice(0, 12));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','Asia/Shanghai','2026-11-01'); INSERT INTO skill_progress VALUES('old','computer',2,'2026-11-01');",
  );
  const names = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name<>'schema_versions'",
      )
      .all() as { name: string }[],
    before = Object.fromEntries(
      names.map(({ name }) => [
        name,
        db.prepare(`SELECT * FROM ${name}`).all(),
      ]),
    );
  db.close();
  const upgraded = createStore(path);
  try {
    const check = new DatabaseSync(path);
    try {
      for (const [name, rows] of Object.entries(before))
        assert.deepEqual(check.prepare(`SELECT * FROM ${name}`).all(), rows);
    } finally {
      check.close();
    }
    assert.equal(upgraded.readiness().schemaVersion, 19);
  } finally {
    upgraded.close();
  }
  const f = fixture();
  try {
    f.write({ kind: "record", record: f.record });
    f.write({ kind: "suggestion", suggestion: f.suggestion });
    f.write({
      kind: "decision",
      id: f.suggestion.id,
      decision: "deferred",
      reason: "先评估成本",
    });
    const state = f.read(),
      history = f.store.research.history(f.user.id),
      exported = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.research.read(f.user.id), state);
      assert.equal(reopened.authenticate("Research-test-2026")?.id, f.user.id);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/research/${randomUUID()}.eobak`,
      target = `artifacts/research/restore-${randomUUID()}`;
    await createBackup(f.path, bundle, "Research-backup-2026");
    const restored = await restoreBackup(
        bundle,
        target,
        "Research-backup-2026",
      ),
      store = createStore(restored.databasePath, f.clock);
    try {
      assert.deepEqual(store.research.read(f.user.id), state);
      assert.deepEqual(store.research.history(f.user.id), history);
      assert.deepEqual(store.exportData(f.user.id).tables, exported);
      assert.equal(store.authenticate("Research-test-2026")?.id, f.user.id);
    } finally {
      store.close();
    }
  } finally {
    f.close();
  }
});
test("HTTP requires authentication and same origin, allows low levels and replays concurrent duplicate writes once", async () => {
  const f = fixture(),
    server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/research`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`,
    body = {
      revision: 0,
      requestKey: randomUUID(),
      operation: { kind: "record", record: f.record },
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
    assert.equal((await post(body, {})).status, 401);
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
    assert.deepEqual(await responses[0].json(), await responses[1].json());
    assert.equal(f.read().revision, 1);
    assert.equal(
      (await fetch(base + "/history", { headers: { Cookie: cookie } })).status,
      200,
    );
    assert.equal(
      (await fetch(base + "/versions/1", { headers: { Cookie: cookie } }))
        .status,
      200,
    );
    assert.equal(
      (
        await post({
          ...body,
          operation: {
            kind: "decision",
            id: randomUUID(),
            decision: "accepted",
            reason: "foreign",
          },
          revision: 1,
          requestKey: randomUUID(),
        })
      ).status,
      404,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
