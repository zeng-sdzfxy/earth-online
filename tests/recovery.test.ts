import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  createBackup,
  inspectBackup,
  readiness,
  restoreBackup,
} from "../server/recovery/service.ts";
import { createStore } from "../server/store.ts";

const password = "synthetic-backup-password";
function fixture() {
  const dir = `artifacts/mvp-closeout/recovery-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const source = dir + "/source.sqlite";
  const store = createStore(source);
  const user = store.createUser({
    nickname: "Recovery host",
    password: "original-account-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 0 },
  });
  const task = store.createTask(user.id, {
    title: "Real isolated action",
    type: "side",
    difficulty: "normal",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  store.undoTask(user.id, task.id);
  store.completeTask(user.id, task.id);
  store.feedback(user.id, "bug", "Multiline\n历史保留");
  const token = store.createSession(user.id);
  return {
    dir,
    source,
    store,
    user,
    token,
    bundle: dir + "/complete.eobackup",
    auditFile: dir + "/audit.jsonl",
  };
}

test("encrypted online WAL snapshot restores credentials, sessions, all history and ledger into a new directory", async () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id);
    const expected = f.store.dashboard(f.user.id);
    const created = await createBackup(f.source, f.bundle, password, {
      auditFile: f.auditFile,
    });
    assert.equal(created.schemaVersion, 26);
    assert.equal(created.tables.users, 1);
    assert.equal(created.tables.ledger, 3);
    const raw = readFileSync(f.bundle, "utf8");
    for (const secret of [
      "Recovery host",
      "original-account-password",
      "历史保留",
      "password_hash",
    ])
      assert.ok(!raw.includes(secret));
    f.store.feedback(f.user.id, "suggestion", "After snapshot");
    assert.deepEqual(await inspectBackup(f.bundle, password), created);
    const restored = await restoreBackup(
      f.bundle,
      f.dir + "/restored",
      password,
      { auditFile: f.auditFile },
    );
    const store = createStore(restored.databasePath);
    try {
      assert.equal(
        store.authenticate("original-account-password")!.id,
        f.user.id,
      );
      assert.equal(store.sessionUser(f.token)!.id, f.user.id);
      assert.deepEqual(store.dashboard(f.user.id), expected);
      const actual = store.exportData(f.user.id);
      assert.deepEqual(actual.tables, before.tables);
      assert.deepEqual(actual.user, before.user);
    } finally {
      store.close();
    }
    assert.equal(f.store.exportData(f.user.id).tables.feedback.length, 2);
    const audit = readFileSync(f.auditFile, "utf8");
    assert.ok(!audit.includes(password));
    assert.ok(!audit.includes("Recovery host"));
    assert.equal(audit.trim().split("\n").length, 2);
  } finally {
    f.store.close();
  }
});

test("wrong password, authenticated archive tampering and truncation never create a restore target", async () => {
  const f = fixture();
  try {
    await createBackup(f.source, f.bundle, password);
    await assert.rejects(
      restoreBackup(f.bundle, f.dir + "/wrong", "incorrect-password"),
    );
    assert.equal(existsSync(f.dir + "/wrong"), false);
    const archive = JSON.parse(readFileSync(f.bundle, "utf8"));
    archive.ciphertext = archive.ciphertext.slice(0, -8) + "AAAAAAAA";
    const corrupt = f.dir + "/corrupt.eobackup";
    writeFileSync(corrupt, JSON.stringify(archive));
    await assert.rejects(restoreBackup(corrupt, f.dir + "/corrupt", password));
    assert.equal(existsSync(f.dir + "/corrupt"), false);
    writeFileSync(f.dir + "/truncated.eobackup", "{");
    await assert.rejects(
      inspectBackup(f.dir + "/truncated.eobackup", password),
    );
  } finally {
    f.store.close();
  }
});

test("backup and restore exclusively create targets and refuse existing files or directories", async () => {
  const f = fixture();
  try {
    await createBackup(f.source, f.bundle, password);
    const original = readFileSync(f.bundle);
    await assert.rejects(createBackup(f.source, f.bundle, password));
    assert.deepEqual(readFileSync(f.bundle), original);
    await assert.rejects(restoreBackup(f.bundle, f.dir, password));
    assert.ok(f.store.authenticate("original-account-password"));
    await assert.rejects(createBackup(f.source, f.source, password));
    await assert.rejects(
      createBackup(f.source, f.dir + "/short.eobackup", "short"),
    );
    assert.equal(existsSync(f.dir + "/short.eobackup"), false);
  } finally {
    f.store.close();
  }
});

test("missing, future schema and foreign-key-corrupt databases fail without creating valid backups", async () => {
  const f = fixture();
  try {
    await assert.rejects(
      createBackup(f.dir + "/missing.sqlite", f.bundle, password),
    );
    assert.equal(existsSync(f.dir + "/missing.sqlite"), false);
    const db = new DatabaseSync(f.source);
    db.exec("INSERT INTO schema_versions VALUES(99,datetime('now'))");
    await assert.rejects(createBackup(f.source, f.bundle, password));
    assert.equal(existsSync(f.bundle), false);
    db.close();
    const other = fixture();
    try {
      const broken = new DatabaseSync(other.source);
      broken.exec("PRAGMA foreign_keys=OFF");
      broken.prepare("UPDATE tasks SET goal_id=?").run(randomUUID());
      await assert.rejects(createBackup(other.source, other.bundle, password));
      assert.equal(existsSync(other.bundle), false);
      broken.close();
    } finally {
      other.store.close();
    }
  } finally {
    f.store.close();
  }
});

test("readiness is a read-only database probe with no user details", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.deepEqual(readiness(f.source), {
      status: "ready",
      schemaVersion: 26,
    });
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.throws(() => readiness(f.dir + "/missing.sqlite"));
    assert.equal(existsSync(f.dir + "/missing.sqlite"), false);
  } finally {
    f.store.close();
  }
});

test("M014 restored HTTP app supports the original login and session, exposes readiness, and audits without secrets", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  let restoredStore: ReturnType<typeof createStore> | undefined;
  try {
    await createBackup(f.source, f.bundle, password);
    const restored = await restoreBackup(
      f.bundle,
      f.dir + "/http-restored",
      password,
    );
    restoredStore = createStore(restored.databasePath);
    const events: unknown[] = [];
    const server = createApp(restoredStore, {
      audit: (event) => events.push(event),
      aiProvider: {
        status: () => ({
          configured: false,
          region: "beijing",
          model: "mock",
          source: "test",
        }),
        json: async () => {
          throw new Error("No model calls allowed");
        },
        chat: async () => {
          throw new Error("No model calls allowed");
        },
      },
    }).listen(0, "127.0.0.1");
    await new Promise<void>((r) => server.once("listening", r));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const base = `http://127.0.0.1:${address.port}/api`;
    try {
      const readyResponse = await fetch(base + "/ready");
      assert.equal(readyResponse.headers.get("cache-control"), "no-store");
      assert.equal(
        readyResponse.headers.get("x-content-type-options"),
        "nosniff",
      );
      assert.deepEqual(await readyResponse.json(), {
        status: "ready",
        schemaVersion: 26,
      });
      assert.equal((await fetch(base + "/dashboard")).status, 401);
      const login = await fetch(base + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "original-account-password" }),
      });
      assert.equal(login.status, 200);
      const response = await fetch(base + "/dashboard", {
        headers: { Cookie: login.headers.get("set-cookie")!.split(";")[0] },
      });
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.stats.exp, 30);
      assert.equal(data.stats.coins, 10);
      assert.equal(data.stats.totalCompleted, 1);
      assert.equal(data.feedback[0].content, "Multiline\n历史保留");
      assert.equal(
        (
          await fetch(base + "/dashboard", {
            headers: { Cookie: `earth_session=${f.token}` },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await fetch(base + "/backup", {
            headers: { Cookie: `earth_session=${f.token}` },
          })
        ).status,
        404,
      );
      restoredStore.close();
      restoredStore = undefined;
      const unavailable = await fetch(base + "/ready");
      assert.equal(unavailable.status, 503);
      assert.deepEqual(await unavailable.json(), { status: "not_ready" });
      const log = JSON.stringify(events);
      for (const secret of [
        "original-account-password",
        f.token,
        "Recovery host",
        "Multiline",
      ])
        assert.ok(!log.includes(secret));
      assert.ok(events.length >= 7);
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  } finally {
    restoredStore?.close();
    f.store.close();
  }
});

test("M014 management CLI encrypts, checks and restores with stdin passwords and records three audit events", async () => {
  const { execFile } = await import("node:child_process");
  const f = fixture();
  const command = (args: string[]) =>
    new Promise<string>((resolve, reject) => {
      const child = execFile(
        process.execPath,
        ["--import", "tsx", "scripts/recovery.ts", ...args, "--password-stdin"],
        { windowsHide: true, timeout: 30000 },
        (error, stdout) => (error ? reject(error) : resolve(stdout)),
      );
      child.stdin?.end(password + "\n");
    });
  try {
    assert.equal(
      JSON.parse(await command(["backup", f.source, f.bundle])).tables.users,
      1,
    );
    assert.equal(
      JSON.parse(await command(["inspect", f.bundle])).schemaVersion,
      26,
    );
    const result = JSON.parse(
      await command(["restore", f.bundle, f.dir + "/cli-restored"]),
    );
    assert.equal(readiness(result.databasePath).status, "ready");
    const audit = readFileSync(f.dir + "/recovery-audit.jsonl", "utf8");
    assert.equal(audit.trim().split("\n").length, 3);
    assert.ok(!audit.includes(password));
    assert.ok(!audit.includes("original-account-password"));
  } finally {
    f.store.close();
  }
});

test("online backup excludes uncommitted writes while retaining committed WAL records", async () => {
  const f = fixture();
  const writer = new DatabaseSync(f.source);
  try {
    writer.exec("BEGIN IMMEDIATE");
    writer
      .prepare(
        "INSERT INTO feedback(id,user_id,type,content,created_at) VALUES(?,?,?,?,?)",
      )
      .run(
        randomUUID(),
        f.user.id,
        "bug",
        "Uncommitted",
        new Date().toISOString(),
      );
    const summary = await createBackup(f.source, f.bundle, password);
    assert.equal(summary.tables.feedback, 1);
    writer.exec("ROLLBACK");
    assert.equal(f.store.exportData(f.user.id).tables.feedback.length, 1);
  } finally {
    writer.close();
    f.store.close();
  }
});
