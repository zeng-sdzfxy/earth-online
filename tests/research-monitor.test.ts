import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { runMigrations, migrations } from "../server/db/migrations.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
import {
  fetchPublicRelease,
  RESEARCH_SOURCES,
} from "../server/research/public-releases.ts";
function fixture(time = "2026-11-01T01:00:00Z") {
  mkdirSync("artifacts/research-monitor", { recursive: true });
  const path = `artifacts/research-monitor/${randomUUID()}.sqlite`;
  let now = new Date(time);
  const clock = () => now,
    store = createStore(path, clock),
    user = store.createUser({
      nickname: "Monitor isolated",
      password: "Monitor-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 40 },
    }),
    db = new DatabaseSync(path);
  const state = () => store.researchMonitor.read(user.id),
    settings = (enabled = true, sources = ["habitica"]) =>
      store.researchMonitor.configure(user.id, {
        revision: state().revision,
        requestKey: randomUUID(),
        enabled,
        sources,
      } as never);
  const release = (source: string, tag = "v1") => ({
    id: 1,
    tag,
    name: tag,
    url: `https://github.com/${RESEARCH_SOURCES.find((s) => s.key === source)!.repo}/releases/tag/${tag}`,
    publishedAt: "2026-10-31T00:00:00Z",
    notes: "上游宣传陈述，未经独立核验。",
  });
  const reader = async (source: string) => release(source);
  const run = (
    requestKey = randomUUID(),
    revision = state().revision,
    fetcher = reader,
  ) => store.researchMonitor.run(user.id, { requestKey, revision }, fetcher);
  return {
    path,
    store,
    user,
    db,
    clock,
    state,
    settings,
    release,
    reader,
    run,
    setTime: (t: string) => {
      now = new Date(t);
    },
    close() {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
test("monitor defaults paused with fixed sources, timezone and no network or GET writes; config validation and replay", async () => {
  const f = fixture();
  try {
    let calls = 0;
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.state().enabled, false);
    assert.equal(f.state().timezone, "Asia/Shanghai");
    await f.store.researchMonitor.tick(async (s) => {
      calls++;
      return f.release(s);
    });
    assert.equal(calls, 0);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    const input = {
      revision: 0,
      requestKey: randomUUID(),
      enabled: true,
      sources: ["habitica" as const],
    };
    f.store.researchMonitor.configure(f.user.id, input);
    f.store.researchMonitor.configure(f.user.id, input);
    assert.equal(f.state().revision, 1);
    assert.throws(
      () =>
        f.store.researchMonitor.configure(f.user.id, {
          ...input,
          enabled: false,
        }),
      status(409),
    );
    assert.throws(() => f.settings(true, ["private"]), status(400));
    assert.throws(
      () => f.settings(true, ["habitica", "habitica"]),
      status(400),
    );
    assert.throws(() => f.settings(true, []), status(400));
    assert.throws(() => f.store.researchMonitor.read("foreign"), status(401));
    assert.throws(
      () => f.store.researchMonitor.configure("foreign", input),
      status(401),
    );
  } finally {
    f.close();
  }
});
test("monthly timezone boundary, one success per month, manual dedup and quiet no-change runs", async () => {
  const f = fixture("2026-11-01T00:59:59Z");
  try {
    f.settings();
    let calls = 0;
    const reader = async (s: string) => {
      calls++;
      return f.release(s);
    };
    await f.store.researchMonitor.tick(reader);
    assert.equal(calls, 0);
    f.setTime("2026-11-01T01:00:00Z");
    await f.store.researchMonitor.tick(reader);
    assert.equal(calls, 1);
    assert.equal(f.state().runs[0].newCount, 1);
    assert.equal(f.state().notifications.length, 1);
    const record = f.store.research.read(f.user.id).records[0];
    assert.equal(record.date, "2026-11-01");
    assert.equal(record.sources[0].verification, "unverified");
    assert.match(record.limitations, /未安装/);
    await f.store.researchMonitor.tick(reader);
    assert.equal(calls, 1);
    const s = f.store.research.read(f.user.id).suggestions[0];
    f.store.research.write(f.user.id, {
      revision: f.store.research.read(f.user.id).revision,
      requestKey: randomUUID(),
      operation: {
        kind: "decision",
        id: s.id,
        decision: "rejected",
        reason: "不采用",
      },
    });
    f.setTime("2026-12-02T01:00:00Z");
    await f.store.researchMonitor.tick(reader);
    assert.equal(calls, 2);
    assert.equal(f.state().runs[0].newCount, 0);
    assert.equal(f.state().notifications.length, 1);
    assert.equal(
      f.store.research.read(f.user.id).suggestions[0].decision,
      "rejected",
    );
    const run = await f.run();
    assert.equal(run.status, "success");
    assert.equal(run.newCount, 0);
    assert.equal(f.state().notifications.length, 1);
    const notice = f.state().notifications[0];
    f.store.researchMonitor.acknowledge(f.user.id, notice.id);
    f.store.researchMonitor.acknowledge(f.user.id, notice.id);
    assert.ok(f.state().notifications[0].readAt);
    assert.throws(
      () => f.store.researchMonitor.acknowledge(f.user.id, "foreign"),
      status(404),
    );
  } finally {
    f.close();
  }
});
test("network failures and automatic retries are bounded and never record partial research", async () => {
  const f = fixture();
  try {
    f.settings(true, ["habitica", "dify"]);
    const failure = async (s: string) => {
      if (s === "dify")
        throw new Error("Network failed with private diagnostic");
      return f.release(s);
    };
    for (let n = 0; n < 4; n++) {
      f.setTime(`2026-11-0${n + 1}T01:00:00Z`);
      await f.store.researchMonitor.tick(failure);
    }
    assert.equal(f.state().runs.length, 3);
    assert.equal(f.state().notifications.length, 1);
    assert.equal(f.state().runs[0].status, "failed");
    assert.doesNotMatch(f.state().runs[0].error, /private diagnostic/);
    assert.equal(f.store.research.read(f.user.id).records.length, 0);
    const result = await f.run();
    assert.equal(result.newCount, 2);
    assert.equal(f.store.research.read(f.user.id).records.length, 2);
  } finally {
    f.close();
  }
});
test("concurrent request replay, changed request rejection, pause cancellation and expired lease reject late results", async () => {
  const f = fixture();
  try {
    f.settings();
    let resolve!: (value: ReturnType<typeof f.release>) => void;
    const delayed = () =>
        new Promise<ReturnType<typeof f.release>>((r) => {
          resolve = r;
        }),
      key = randomUUID(),
      revision = f.state().revision;
    const first = f.run(key, revision, delayed);
    const same = await f.run(key, revision);
    assert.equal(same.status, "running");
    assert.equal(f.state().runs.length, 1);
    await assert.rejects(() => f.run(key, revision + 1), status(409));
    f.settings(false);
    resolve(f.release("habitica"));
    assert.equal((await first).status, "cancelled");
    assert.equal(f.store.research.read(f.user.id).records.length, 0);
    const again = f.run(randomUUID(), f.state().revision, delayed);
    f.setTime("2026-11-01T01:03:00Z");
    const success = await f.run();
    assert.equal(success.status, "success");
    resolve(f.release("habitica", "vLate"));
    assert.equal((await again).status, "failed");
    assert.equal(f.store.research.read(f.user.id).records.length, 1);
    assert.equal(
      f.store.research.read(f.user.id).records[0].topic.includes("vLate"),
      false,
    );
  } finally {
    f.close();
  }
});
test("injected finalization failure rolls back archives suggestions cursors and notification; retry works", async () => {
  const f = fixture();
  try {
    f.settings();
    f.db.exec(
      "CREATE TABLE monitor_fault(enabled INTEGER); INSERT INTO monitor_fault VALUES(1); CREATE TRIGGER monitor_notify_fail BEFORE INSERT ON research_notifications WHEN (SELECT enabled FROM monitor_fault)=1 BEGIN SELECT RAISE(ABORT,'monitor fault'); END;",
    );
    const result = await f.run();
    assert.equal(result.status, "failed");
    assert.equal(f.store.research.read(f.user.id).revision, 0);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM research_release_records").get()!.n,
      0,
    );
    f.db.exec("UPDATE monitor_fault SET enabled=0");
    assert.equal((await f.run()).newCount, 1);
    assert.equal(f.store.research.read(f.user.id).suggestions.length, 1);
  } finally {
    f.close();
  }
});
test("automatic failure waits six hours and pausing a failing in-flight request cancels it quietly", async () => {
  const f = fixture();
  try {
    f.settings();
    const fail = async () => {
      throw new Error("offline");
    };
    await f.store.researchMonitor.tick(fail);
    f.setTime("2026-11-01T06:59:59Z");
    await f.store.researchMonitor.tick(fail);
    assert.equal(f.state().runs.length, 1);
    f.setTime("2026-11-01T07:00:00Z");
    await f.store.researchMonitor.tick(fail);
    assert.equal(f.state().runs.length, 2);
    let reject!: (error: Error) => void;
    const pending = f.run(
      randomUUID(),
      f.state().revision,
      () =>
        new Promise((_resolve, r) => {
          reject = r;
        }),
    );
    f.settings(false);
    reject(new Error("late network error"));
    assert.equal((await pending).status, "cancelled");
    assert.equal(f.state().notifications.length, 1);
  } finally {
    f.close();
  }
});
test("public release adapter only uses fixed unauthenticated API, validates origin and stable publication, bounds data", async () => {
  let calls = 0;
  const response = {
    id: 12,
    tag_name: "v1",
    name: "One",
    html_url: "https://github.com/HabitRPG/habitica/releases/tag/v1",
    published_at: "2026-10-31T01:00:00Z",
    body: "Upstream notes",
    draft: false,
    prerelease: false,
  };
  const transport = async (url: string, options: RequestInit) => {
    calls++;
    assert.equal(
      url,
      "https://api.github.com/repos/HabitRPG/habitica/releases/latest",
    );
    assert.equal(options.redirect, "error");
    assert.equal(new Headers(options.headers).has("authorization"), false);
    return new Response(JSON.stringify(response));
  };
  assert.equal((await fetchPublicRelease("habitica", transport)).tag, "v1");
  await assert.rejects(() => fetchPublicRelease("private", transport));
  assert.equal(calls, 1);
  for (const patch of [
    { html_url: "https://evil.example/releases/tag/v1" },
    { draft: true },
    { prerelease: true },
    { published_at: "bad" },
    { id: 0 },
    { tag_name: "vOther" },
  ])
    await assert.rejects(() =>
      fetchPublicRelease(
        "habitica",
        async () => new Response(JSON.stringify({ ...response, ...patch })),
      ),
    );
  await assert.rejects(
    () =>
      fetchPublicRelease(
        "habitica",
        async () => new Response("rate limit", { status: 403 }),
      ),
    /限流|访问/,
  );
  await assert.rejects(
    () =>
      fetchPublicRelease(
        "habitica",
        async () => new Response("x".repeat(260001)),
      ),
    /过大/,
  );
});
test("v13 migration, settings and complete history survive restart and encrypted export/restore", async () => {
  mkdirSync("artifacts/research-monitor", { recursive: true });
  const path = `artifacts/research-monitor/old-${randomUUID()}.sqlite`,
    db = new DatabaseSync(path);
  runMigrations(db, migrations.slice(0, 13));
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','original-hash','Asia/Shanghai','2026-11-01');",
  );
  db.close();
  const old = createStore(path);
  try {
    assert.equal(old.readiness().schemaVersion, 18);
    assert.equal(old.getUser("old").nickname, "Old");
  } finally {
    old.close();
  }
  const f = fixture();
  try {
    f.settings();
    await f.run();
    f.settings(false);
    const exported = f.store.exportData(f.user.id).tables,
      state = f.state(),
      reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.researchMonitor.read(f.user.id), state);
      assert.equal(reopened.authenticate("Monitor-test-2026")?.id, f.user.id);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/research-monitor/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Monitor-backup-2026");
    const result = await restoreBackup(
        bundle,
        `artifacts/research-monitor/restore-${randomUUID()}`,
        "Monitor-backup-2026",
      ),
      restored = createStore(result.databasePath, f.clock);
    try {
      assert.deepEqual(restored.researchMonitor.read(f.user.id), state);
      assert.deepEqual(restored.exportData(f.user.id).tables, exported);
      assert.equal(restored.authenticate("Monitor-test-2026")?.id, f.user.id);
    } finally {
      restored.close();
    }
  } finally {
    f.close();
  }
});
test("HTTP requires auth and same origin, disallows arbitrary sources, and manual run is user explicit", async () => {
  const f = fixture(),
    server = createApp(f.store, { researchReader: f.reader }).listen(
      0,
      "127.0.0.1",
    );
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/research/monitor`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (
    path: string,
    body: unknown,
    headers: Record<string, string> = { Cookie: cookie },
  ) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base)).status, 401);
    const settings = {
      revision: 0,
      requestKey: randomUUID(),
      enabled: true,
      sources: ["habitica"],
    };
    assert.equal((await post("/settings", settings, {})).status, 401);
    assert.equal(
      (
        await post("/settings", settings, {
          Cookie: cookie,
          Origin: "https://foreign.invalid",
        })
      ).status,
      403,
    );
    assert.equal(
      (await post("/settings", { ...settings, url: "https://private.example" }))
        .status,
      400,
    );
    assert.equal((await post("/settings", settings)).status, 200);
    assert.equal(
      (await post("/run", { revision: 1, requestKey: randomUUID() })).status,
      200,
    );
    assert.equal(f.store.research.read(f.user.id).records.length, 1);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
