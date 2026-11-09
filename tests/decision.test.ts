import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { DecisionService } from "../server/decision/service.ts";
import type { AIProvider } from "../server/system/bailian.ts";
import { createApp } from "../server/app.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
import { runMigrations, migrations } from "../server/db/migrations.ts";

test("v6 backup retains permanent memory when restored and opened by the v7 application", async () => {
  const dir = `artifacts/a003/v6-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const path = dir + "/v6.sqlite",
    db = new DatabaseSync(path);
  runMigrations(db, migrations.slice(0, 6));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('v6-host','Existing v6 host','preserve-existing-hash','UTC','2026-10-24'); INSERT INTO memory_items(id,user_id,content,kind,sensitive,status,purposes,created_at,updated_at,confirmed_at,expires_at) VALUES('v6-memory','v6-host','Permanent existing preference','manual',0,'confirmed','[\"dialogue\"]','2026-10-24','2026-10-24','2026-10-24',NULL)",
  );
  db.close();
  assert.equal(
    (await createBackup(path, dir + "/v6.eobackup", "isolated-backup-password"))
      .schemaVersion,
    6,
  );
  const restored = await restoreBackup(
    dir + "/v6.eobackup",
    dir + "/restored",
    "isolated-backup-password",
  );
  assert.equal(restored.summary.schemaVersion, 6);
  const store = createStore(restored.databasePath);
  try {
    assert.equal(store.readiness().schemaVersion, 26);
    assert.equal(store.getUser("v6-host").nickname, "Existing v6 host");
    assert.equal(
      store.memories.context("v6-host", "dialogue")[0].expires_at,
      null,
    );
  } finally {
    store.close();
  }
});

test("a competing completed revision rejects a stale in-flight save without overwriting history", async () => {
  const f = fixture();
  let release!: () => void;
  try {
    const first = await f.service.analyze(f.user.id, f.input);
    f.provider.json = async () => {
      await new Promise<void>((r) => (release = r));
      return f.output;
    };
    const pending = f.service.analyze(f.user.id, {
      ...f.input,
      requestKey: randomUUID(),
      decisionId: first.decisionId,
      baseVersion: 1,
    });
    const other = new DecisionService(f.store, {
      ...f.provider,
      json: async () => f.output,
    });
    await other.analyze(f.user.id, {
      ...f.input,
      requestKey: randomUUID(),
      decisionId: first.decisionId,
      baseVersion: 1,
    });
    release();
    await assert.rejects(pending, /版本/);
    assert.deepEqual(
      f.store.decisions
        .detail(f.user.id, first.decisionId)
        .versions.map((v) => v.version),
      [2, 1],
    );
  } finally {
    f.store.close();
  }
});

test("HTTP decisions enforce login, LV20, same origin, strict input, and sanitized audit", async () => {
  const f = fixture(false),
    audit: unknown[] = [];
  const server = createApp(f.store, {
    aiProvider: f.provider,
    audit: (event) => {
      audit.push(event);
    },
  }).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const request = (
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  try {
    assert.equal((await fetch(base + "/decisions")).status, 401);
    assert.equal((await request("/decisions")).status, 403);
    assert.equal((await request("/decisions/analyze", f.input)).status, 403);
    assert.equal(f.calls(), 0);
    const db = new DatabaseSync(f.path);
    db.prepare(
      "INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES(?,?,?,19000,0,?,?)",
    ).run(
      randomUUID(),
      f.user.id,
      "fixture:decision",
      "2026-10-24",
      new Date().toISOString(),
    );
    db.close();
    assert.equal(
      (
        await request("/decisions/analyze", f.input, {
          Origin: "https://other.invalid",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request("/decisions/analyze", {
          ...f.input,
          arbitraryAction: "award",
        })
      ).status,
      400,
    );
    const created = await request("/decisions/analyze", f.input);
    assert.equal(created.status, 200);
    const item = await created.json();
    assert.equal((await request(`/decisions/${item.decisionId}`)).status, 200);
    assert.equal((await request(`/decisions/${randomUUID()}`)).status, 404);
    assert.equal((await (await request("/decisions")).json()).items.length, 1);
    const exported = await (await request("/export")).json();
    assert.equal(exported.tables.decision_versions.length, 1);
    assert.equal(exported.version, 1);
    assert.ok(!JSON.stringify(audit).includes(f.input.question));
    assert.ok(!JSON.stringify(audit).includes(cookie));
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    f.store.close();
  }
});

test("decision case and version save atomically and remain retryable after a storage failure", async () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    db.exec(
      "CREATE TABLE test_decision_fault(active INTEGER); INSERT INTO test_decision_fault VALUES(1); CREATE TRIGGER decision_fault BEFORE INSERT ON decision_versions WHEN (SELECT active FROM test_decision_fault)=1 BEGIN SELECT RAISE(ABORT,'synthetic save failure'); END;",
    );
    await assert.rejects(f.service.analyze(f.user.id, f.input));
    assert.equal(
      db.prepare("SELECT COUNT(*) n FROM decision_cases").get()?.n,
      0,
    );
    assert.equal(f.store.decisions.countToday(f.user.id), 0);
    db.exec("UPDATE test_decision_fault SET active=0;");
    assert.equal((await f.service.analyze(f.user.id, f.input)).version, 1);
  } finally {
    db.close();
    f.store.close();
  }
});

test("decision versions and permanent memory survive reopening and encrypted restore", async () => {
  const f = fixture();
  const item = f.store.memories.add(f.user.id, {
    content: "Permanent preference",
  });
  f.store.memories.update(f.user.id, item.id, {
    revision: 1,
    action: "confirm",
    purposes: ["dialogue"],
    expiresAt: null,
  });
  const first = await f.service.analyze(f.user.id, f.input);
  await f.service.analyze(f.user.id, {
    ...f.input,
    requestKey: randomUUID(),
    decisionId: first.decisionId,
    baseVersion: 1,
    horizon: "Six months",
  });
  const expected = f.store.decisions.detail(f.user.id, first.decisionId);
  f.store.close();
  const reopened = createStore(f.path);
  try {
    assert.deepEqual(
      reopened.decisions.detail(f.user.id, first.decisionId),
      expected,
    );
    const bundle = f.path + ".eobackup";
    assert.equal(
      (await createBackup(f.path, bundle, "isolated-backup-password"))
        .schemaVersion,
      26,
    );
    const recovered = await restoreBackup(
        bundle,
        f.path + "-restored",
        "isolated-backup-password",
      ),
      restored = createStore(recovered.databasePath);
    try {
      assert.deepEqual(
        restored.decisions.detail(f.user.id, first.decisionId),
        expected,
      );
      assert.equal(restored.memories.list(f.user.id)[0].expires_at, null);
      assert.equal(restored.authenticate("isolated-password")?.id, f.user.id);
    } finally {
      restored.close();
    }
  } finally {
    reopened.close();
  }
});

test("successful daily quota rejects extra generation while cached retries remain available", async () => {
  const f = fixture();
  try {
    const first = await f.service.analyze(f.user.id, f.input);
    for (let i = 1; i < 10; i++)
      await f.service.analyze(f.user.id, {
        ...f.input,
        requestKey: randomUUID(),
      });
    await assert.rejects(
      f.service.analyze(f.user.id, { ...f.input, requestKey: randomUUID() }),
      /10次上限/,
    );
    assert.deepEqual(await f.service.analyze(f.user.id, f.input), first);
    assert.equal(f.calls(), 10);
  } finally {
    f.store.close();
  }
});

test("permission lost during generation cannot save a decision or change the user's level", async () => {
  const f = fixture();
  let release!: () => void;
  f.provider.json = async () => {
    await new Promise<void>((r) => (release = r));
    return f.output;
  };
  try {
    const pending = f.service.analyze(f.user.id, f.input),
      db = new DatabaseSync(f.path);
    db.exec("UPDATE ledger SET exp=0 WHERE source='fixture:decision'");
    db.close();
    release();
    await assert.rejects(pending, /LV.20/);
    assert.deepEqual(f.store.decisions.list(f.user.id), []);
    assert.equal(f.store.dashboard(f.user.id).stats.level, 1);
  } finally {
    f.store.close();
  }
});

function fixture(unlocked = true) {
  const dir = `artifacts/a003/test-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const path = dir + "/source.sqlite",
    store = createStore(path);
  const user = store.createUser({
    nickname: "decision-test",
    password: "isolated-password",
    timezone: "UTC",
    attributes: {},
  });
  if (unlocked) {
    const db = new DatabaseSync(path);
    db.prepare(
      "INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES(?,?,?,19000,0,?,?)",
    ).run(
      randomUUID(),
      user.id,
      "fixture:decision",
      "2026-10-24",
      new Date().toISOString(),
    );
    db.close();
  }
  const input = {
    question: "Choose a learning approach",
    options: [
      {
        id: "option-1",
        title: "Project",
        description: "Learn through one small project",
      },
      {
        id: "option-2",
        title: "Course",
        description: "Follow a structured course",
      },
    ],
    constraints: "Five hours per week",
    horizon: "Three months",
    values: "Sustainable learning",
    requestKey: randomUUID(),
  };
  const output = {
    summary: "Conditional comparison",
    assumptions: ["Five hours can be sustained"],
    unknowns: ["Current foundation has not been verified"],
    options: input.options.map((o) => ({
      optionId: o.id,
      advantages: ["Concrete progress"],
      disadvantages: ["Time cost"],
      risks: ["May exceed available time"],
      longTermImpact: ["May strengthen the foundation if sustained"],
    })),
    recommendation: {
      optionId: "option-1",
      conditions: ["Scope stays small"],
      reason: "Fits practical learning preference if confirmed",
      nextSteps: ["Try for one week before committing"],
    },
  };
  let calls = 0;
  const contexts: unknown[] = [];
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    chat: async () => "",
    json: async (_i, c) => {
      calls++;
      contexts.push(c);
      return structuredClone(output);
    },
  };
  return {
    path,
    store,
    user,
    input,
    output,
    provider,
    contexts,
    calls: () => calls,
    service: new DecisionService(store, provider),
  };
}

test("decision compares every option, saves immutable revisions and idempotently retries without side effects", async () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    const first = await f.service.analyze(f.user.id, f.input);
    assert.equal(first.version, 1);
    assert.equal(first.result.options.length, 2);
    assert.deepEqual(await f.service.analyze(f.user.id, f.input), first);
    assert.equal(f.calls(), 1);
    await assert.rejects(
      f.service.analyze(f.user.id, {
        ...f.input,
        question: "Different question",
      }),
      /请求标识/,
    );
    const second = await f.service.analyze(f.user.id, {
      ...f.input,
      requestKey: randomUUID(),
      decisionId: first.decisionId,
      baseVersion: 1,
      constraints: "Two hours per week",
    });
    assert.equal(second.version, 2);
    await assert.rejects(
      f.service.analyze(f.user.id, {
        ...second.input,
        requestKey: second.requestKey,
      }),
      /请求标识/,
    );
    assert.equal(
      f.store.decisions.detail(f.user.id, first.decisionId).versions[1].input
        .constraints,
      "Five hours per week",
    );
    await assert.rejects(
      f.service.analyze(f.user.id, {
        ...f.input,
        requestKey: randomUUID(),
        decisionId: first.decisionId,
        baseVersion: 1,
      }),
      /版本/,
    );
    const after = f.store.exportData(f.user.id).tables;
    for (const key of Object.keys(before).filter(
      (k) => !k.startsWith("decision_"),
    ))
      assert.deepEqual(after[key], before[key]);
  } finally {
    f.store.close();
  }
});

test("sealed, invalid and unconfigured requests never call a model or create a decision", async () => {
  const f = fixture(false);
  try {
    await assert.rejects(f.service.analyze(f.user.id, f.input), /LV.20/);
    assert.equal(f.calls(), 0);
    assert.deepEqual(f.store.decisions.list(f.user.id), []);
  } finally {
    f.store.close();
  }
  const g = fixture();
  try {
    for (const input of [
      { ...g.input, options: [g.input.options[0]] },
      { ...g.input, options: [g.input.options[0], g.input.options[0]] },
      { ...g.input, question: " " },
      { ...g.input, decisionId: randomUUID() },
      { ...g.input, userId: "other" },
    ])
      await assert.rejects(g.service.analyze(g.user.id, input));
    assert.equal(g.calls(), 0);
    g.provider.status = () => ({
      configured: false,
      region: "test",
      model: "mock",
      source: "test",
    });
    await assert.rejects(g.service.analyze(g.user.id, g.input), /未连接/);
    assert.deepEqual(g.store.decisions.list(g.user.id), []);
  } finally {
    g.store.close();
  }
});

test("malformed or unrelated model output is rejected without partial versions and can be retried", async () => {
  const f = fixture();
  try {
    for (const result of [
      { ...f.output, options: f.output.options.slice(0, 1) },
      { ...f.output, unknowns: [] },
      {
        ...f.output,
        recommendation: { ...f.output.recommendation, optionId: "invented" },
      },
      { ...f.output, execute: "award exp" },
    ]) {
      f.provider.json = async () => result;
      await assert.rejects(f.service.analyze(f.user.id, f.input), /分析结果/);
      assert.deepEqual(f.store.decisions.list(f.user.id), []);
    }
    f.provider.json = async () => f.output;
    assert.equal((await f.service.analyze(f.user.id, f.input)).version, 1);
  } finally {
    f.store.close();
  }
});

test("concurrent generation rejects overlap, releases the lock after failure and excludes private history and memories", async () => {
  const f = fixture();
  let release!: () => void;
  try {
    const item = f.store.memories.add(f.user.id, {
      content: "Private memory outside decision authorization",
    });
    f.store.memories.update(f.user.id, item.id, {
      revision: 1,
      action: "confirm",
      purposes: ["dialogue", "assessment", "tasks"],
      expiresAt: null,
    });
    f.store.system.message(f.user.id, "user", "Private chat history");
    let seen: unknown;
    f.provider.json = async (_i, c) => {
      seen = c;
      await new Promise<void>((r) => (release = r));
      throw new Error("Sensitive upstream details");
    };
    const pending = f.service.analyze(f.user.id, f.input);
    await assert.rejects(
      f.service.analyze(f.user.id, { ...f.input, requestKey: randomUUID() }),
      /正在分析/,
    );
    release();
    await assert.rejects(pending, /暂时无法完成/);
    assert.ok(!JSON.stringify(seen).includes("Private"));
    f.provider.json = async () => f.output;
    assert.equal((await f.service.analyze(f.user.id, f.input)).version, 1);
    assert.throws(() => f.store.decisions.detail("other-user", randomUUID()));
  } finally {
    f.store.close();
  }
});
