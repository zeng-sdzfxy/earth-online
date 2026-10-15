import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { DatabaseSync } from "node:sqlite";
import { schema } from "../server/db/schema.ts";
import { migrateSystem } from "../server/system/migrations.ts";
import { resetHost } from "../server/maintenance.ts";
test("new host receives a companion immediately and cannot read or replace owner model configuration", async () => {
  const store = createStore(":memory:");
  const app = createApp(store, {
    aiProvider: {
      status: () => ({
        configured: true,
        region: "beijing",
        model: "deepseek-v4.1-flash",
        source: "owner-encrypted",
      }),
      json: async () => ({}),
      chat: async () => "宿主，我在。一起把目标拆成今天的小行动。",
    },
  });
  app.use((_req, res) => res.send("preview static fallback"));
  const server = createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const setup = await fetch(base + "/api/auth/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nickname: "测试宿主",
        password: "test-password-2026",
        timezone: "Asia/Shanghai",
      }),
    });
    const cookie = setup.headers.get("set-cookie")!.split(";")[0];
    const state = await (
      await fetch(base + "/api/system/state", { headers: { cookie } })
    ).json();
    assert.deepEqual(state.ai, { configured: true });
    assert.ok(
      state.messages.some((m: { content: string }) =>
        m.content.includes("测试宿主"),
      ),
    );
    assert.equal(
      /deepseek|beijing|encrypted|百炼|API Key/.test(JSON.stringify(state)),
      false,
    );
    const changed = await fetch(base + "/api/system/connection", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey: "cannot-replace-owner",
        region: "beijing",
        model: "another-model",
      }),
    });
    assert.equal(changed.status, 404);
    for (const path of [
      "/.data/owner-model.dpapi",
      "/@fs/D:/workspace/.data/earth-online.sqlite",
      "/%2edata/backup.sqlite",
      "/.git/config",
      "/.env",
    ]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 404, path);
    }
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});
test("reset host deletes its dependent records and sessions atomically but retains database schema", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  migrateSystem(db);
  db.prepare(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES(?,?,?,?,?)",
  ).run("owner", "测试", "hash", "Asia/Shanghai", "now");
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    "token",
    "owner",
    "later",
  );
  db.prepare(
    "INSERT INTO system_profiles(user_id,answers_json,talent_json,updated_at) VALUES(?,?,?,?)",
  ).run("owner", "{}", "{}", "now");
  db.prepare("INSERT INTO talent_challenges VALUES(?,?,?,?,?,?,?)").run(
    "challenge",
    "owner",
    "NONE",
    "D",
    3,
    "active",
    "now",
  );
  db.prepare("INSERT INTO talent_challenge_steps VALUES(?,?,?,?,?,?)").run(
    "step",
    "owner",
    "challenge",
    "2026-10-14",
    "行动记录",
    "now",
  );
  const versions = db.prepare("SELECT * FROM schema_versions").all();
  const result = resetHost(db, "owner");
  assert.equal(result.users, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM users").get()?.n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions").get()?.n, 0);
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM talent_challenge_steps").get()?.n,
    0,
  );
  assert.deepEqual(db.prepare("SELECT * FROM schema_versions").all(), versions);
  assert.equal(
    db.prepare("PRAGMA integrity_check").get()?.integrity_check,
    "ok",
  );
  assert.throws(() => resetHost(db, "owner"));
  db.close();
});
test("maintenance targets an exact account and preserves unrelated records", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "PRAGMA foreign_keys=ON;CREATE TABLE users(id TEXT PRIMARY KEY);CREATE TABLE notes(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id));INSERT INTO users VALUES('target'),('other');INSERT INTO notes VALUES('n1','target'),('n2','other');",
  );
  resetHost(db, "target");
  assert.deepEqual(
    db
      .prepare("SELECT id FROM users")
      .all()
      .map((r) => r.id),
    ["other"],
  );
  assert.deepEqual(
    db
      .prepare("SELECT id FROM notes")
      .all()
      .map((r) => r.id),
    ["n2"],
  );
  db.close();
});

test(
  "owner credential uses Windows protection and reloads without exposing plaintext files",
  { skip: process.platform !== "win32" },
  async () => {
    const { execFile } = await import("node:child_process"),
      { promisify } = await import("node:util"),
      { readFile } = await import("node:fs/promises"),
      { resolve } = await import("node:path"),
      { randomUUID } = await import("node:crypto");
    const {
      decryptOwnerCredential,
      createOwnerProvider,
      windowsPowerShellEnvironment,
    } = await import("../server/system/owner-model.ts");
    const path = resolve(`.data/credential-test-${randomUUID()}.dpapi`),
      dummy = "integration-dummy-not-a-real-api-key";
    await promisify(execFile)(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$ErrorActionPreference='Stop';$cipher=ConvertTo-SecureString $env:EARTH_TEST_DUMMY -AsPlainText -Force | ConvertFrom-SecureString;[IO.File]::WriteAllText($env:EARTH_TEST_TARGET,$cipher)",
      ],
      {
        windowsHide: true,
        env: windowsPowerShellEnvironment({
          EARTH_TEST_DUMMY: dummy,
          EARTH_TEST_TARGET: path,
        }),
      },
    );
    assert.equal((await readFile(path, "utf8")).includes(dummy), false);
    assert.equal(await decryptOwnerCredential(path), dummy);
    const owner = await createOwnerProvider(path);
    try {
      assert.equal(owner.provider.status().configured, true);
      assert.equal(owner.provider.status().model, "deepseek-v4.1-flash");
      assert.equal(owner.provider.status().source, "owner-encrypted");
    } finally {
      owner.close();
    }
  },
);
