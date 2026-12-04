import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import {
  migrateDatabase,
  runMigrations,
  inspectMigrationState,
  migrations,
  MigrationError,
} from "../server/db/migrations.ts";
const legacy = JSON.parse(
  readFileSync(
    new URL("./fixtures/legacy-migrations.json", import.meta.url),
    "utf8",
  ),
) as { steps: string[] };
function snapshot(db: DatabaseSync) {
  const definitions = db
    .prepare(
      "SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name",
    )
    .all();
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all() as { name: string }[];
  return {
    definitions,
    rows: Object.fromEntries(
      tables.map(({ name }) => [
        name,
        db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all(),
      ]),
    ),
  };
}
function oldDatabase(version: number) {
  const db = new DatabaseSync(":memory:");
  for (let i = 0; i < version; i++) db.exec(legacy.steps[i]);
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('host','Existing host','unchanged-hash','Asia/Shanghai','2026-10-14'); INSERT INTO tasks(id,user_id,title,type,difficulty,attribute,exp,coins,created_at) VALUES('old-task','host','Old task','side','normal','learning',30,10,'2026-10-14'); INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES('completion','host','old-task','once','2026-10-14','2026-10-14'); INSERT INTO ledger(id,user_id,source,exp,coins,attribute,practice,local_date,created_at) VALUES('award','host','complete:completion:1',30,10,'learning',30,'2026-10-14','2026-10-14');",
  );
  return db;
}
for (const version of [1, 2, 3, 4, 5])
  test(`historical v${version} upgrades once and preserves account, balances and history`, () => {
    const db = oldDatabase(version);
    try {
      const before = snapshot(db);
      const result = migrateDatabase(db);
      assert.equal(result.from, version);
      assert.equal(result.to, 28);
      assert.deepEqual(
        result.applied,
        Array.from({ length: 28 - version }, (_, i) => version + i + 1),
      );
      const after = snapshot(db);
      const originalTask = before.rows.tasks[0] as Record<string, unknown>;
      const migratedTask = after.rows.tasks[0] as Record<string, unknown>;
      for (const key of Object.keys(originalTask))
        if (key !== "archived")
          assert.equal(migratedTask[key], originalTask[key]);
      for (const [table, rows] of Object.entries(before.rows)) {
        if (table !== "schema_versions" && table !== "tasks")
          assert.deepEqual(after.rows[table], rows);
      }
      assert.equal(
        db.prepare("SELECT archived FROM tasks WHERE id='old-task'").get()
          ?.archived,
        version === 1 ? 1 : 0,
      );
      assert.equal(
        db.prepare("SELECT SUM(exp) exp FROM ledger").get()?.exp,
        30,
      );
      db.exec("UPDATE tasks SET archived=0 WHERE id='old-task'");
      const reopened = snapshot(db);
      assert.deepEqual(migrateDatabase(db).applied, []);
      assert.deepEqual(snapshot(db), reopened);
      assert.equal(
        db.prepare("PRAGMA integrity_check").get()?.integrity_check,
        "ok",
      );
    } finally {
      db.close();
    }
  });
test("empty database bootstraps v1-v5 atomically with the frozen historical schema", () => {
  const db = new DatabaseSync(":memory:"),
    old = new DatabaseSync(":memory:");
  try {
    const result = runMigrations(db, migrations.slice(0, 5));
    for (const step of legacy.steps) old.exec(step);
    assert.deepEqual(snapshot(db).definitions, snapshot(old).definitions);
    assert.deepEqual(result.applied, [1, 2, 3, 4, 5]);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM users").get()?.n, 0);
  } finally {
    db.close();
    old.close();
  }
});
test("a later migration failure rolls back all pending schema, rows and version markers", () => {
  const db = oldDatabase(1);
  try {
    const before = snapshot(db);
    const broken = [
      ...migrations.slice(0, 3),
      {
        version: 4,
        name: "injected failure",
        up(database: DatabaseSync) {
          database.exec(
            "CREATE TABLE partial_write(value TEXT); UPDATE users SET nickname='wrong';",
          );
          throw new Error("injected migration failure");
        },
      },
      migrations[4],
    ];
    assert.throws(
      () => runMigrations(db, broken),
      /injected migration failure/,
    );
    assert.deepEqual(snapshot(db), before);
    db.exec("BEGIN IMMEDIATE; COMMIT;");
    assert.deepEqual(
      migrateDatabase(db).applied,
      [
        2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
        22, 23, 24, 25, 26, 27, 28,
      ],
    );
  } finally {
    db.close();
  }
});
test("future, gapped and unversioned databases are rejected without schema repair or row writes", () => {
  for (const kind of ["future", "gap", "unversioned"]) {
    const db = oldDatabase(kind === "gap" ? 1 : 5);
    try {
      if (kind === "future")
        db.exec("INSERT INTO schema_versions VALUES(99,'future');");
      if (kind === "gap")
        db.exec("INSERT INTO schema_versions VALUES(3,'gap');");
      if (kind === "unversioned")
        db.exec("ALTER TABLE schema_versions RENAME TO unknown_versions;");
      const before = snapshot(db);
      assert.throws(() => migrateDatabase(db), MigrationError);
      assert.deepEqual(snapshot(db), before);
    } finally {
      db.close();
    }
  }
});
test("registry validation rejects gaps and duplicates before invoking any migration", () => {
  for (const registry of [
    [migrations[0], migrations[0]],
    [migrations[1]],
    [],
  ]) {
    const db = new DatabaseSync(":memory:");
    try {
      assert.throws(() => runMigrations(db, registry), MigrationError);
      assert.deepEqual(snapshot(db).definitions, []);
    } finally {
      db.close();
    }
  }
});
test("createStore refuses newer databases before bootstrap and releases its connection", () => {
  mkdirSync("artifacts/migration-tests", { recursive: true });
  const path = `artifacts/migration-tests/${randomUUID()}.sqlite`;
  const db = new DatabaseSync(path);
  try {
    db.exec(
      "CREATE TABLE schema_versions(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL); INSERT INTO schema_versions VALUES(99,'future'); CREATE TABLE future_payload(value TEXT); INSERT INTO future_payload VALUES('preserve');",
    );
    const before = snapshot(db);
    assert.throws(() => createStore(path), MigrationError);
    assert.deepEqual(snapshot(db), before);
    db.exec("BEGIN EXCLUSIVE; COMMIT;");
  } finally {
    db.close();
  }
});
test("inspection is read-only and reports whether an existing database needs upgrade", () => {
  const db = oldDatabase(3);
  try {
    const before = snapshot(db);
    assert.deepEqual(inspectMigrationState(db), {
      current: 3,
      latest: 28,
      pending: [
        4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22,
        23, 24, 25, 26, 27, 28,
      ],
    });
    assert.deepEqual(snapshot(db), before);
  } finally {
    db.close();
  }
});

test("SQLite DDL errors roll back earlier pending migrations and leave the connection usable", () => {
  const db = oldDatabase(1);
  try {
    db.exec("CREATE TABLE system_publish_jobs(preserved TEXT);");
    const before = snapshot(db);
    assert.throws(() => migrateDatabase(db), /v3.*already exists/);
    assert.deepEqual(snapshot(db), before);
    db.exec("BEGIN IMMEDIATE; COMMIT;");
  } finally {
    db.close();
  }
});
test("failed bootstrap leaves no partial tables or version history", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const registry = [
      migrations[0],
      {
        version: 2,
        name: "failed bootstrap",
        up(database: DatabaseSync) {
          database.exec("CREATE TABLE half_created(id TEXT);");
          throw new Error("bootstrap interrupted");
        },
      },
    ];
    assert.throws(() => runMigrations(db, registry), /bootstrap interrupted/);
    assert.deepEqual(snapshot(db).definitions, []);
    assert.deepEqual(
      migrateDatabase(db).applied,
      [
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
        21, 22, 23, 24, 25, 26, 27, 28,
      ],
    );
  } finally {
    db.close();
  }
});
import { spawnSync, spawn } from "node:child_process";
test("server startup refuses future schema before binding a port or creating base tables", () => {
  mkdirSync("artifacts/migration-tests", { recursive: true });
  const path = `artifacts/migration-tests/${randomUUID()}.sqlite`;
  const db = new DatabaseSync(path);
  try {
    db.exec(
      "CREATE TABLE schema_versions(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL); INSERT INTO schema_versions VALUES(99,'future'); CREATE TABLE future_payload(value TEXT); INSERT INTO future_payload VALUES('preserved');",
    );
    const before = snapshot(db);
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "server/index.ts"],
      {
        env: {
          ...process.env,
          DATABASE_PATH: path,
          PORT: "0",
          HOST: "127.0.0.1",
        },
        encoding: "utf8",
        timeout: 15000,
        windowsHide: true,
      },
    );
    assert.equal(result.error, undefined);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /数据库来自更新版本/);
    assert.doesNotMatch(result.stdout, /Earth Online running/);
    assert.deepEqual(snapshot(db), before);
  } finally {
    db.close();
  }
});

import { resolve } from "node:path";
import { once } from "node:events";
test("normal startup saves the exact old database before applying pending migrations", async () => {
  const directory = resolve(`artifacts/migration-tests/${randomUUID()}`);
  mkdirSync(directory, { recursive: true });
  const path = resolve(directory, "legacy.sqlite");
  const db = new DatabaseSync(path);
  db.exec(legacy.steps[0]);
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('host','Existing host','keep-password-hash','Asia/Shanghai','2026-10-14');",
  );
  const before = snapshot(db);
  // Isolate cwd as well: startup must not load the formal owner's credential.
  const child = spawn(
    process.execPath,
    ["--import", "tsx", resolve("server/index.ts")],
    {
      cwd: directory,
      env: {
        ...process.env,
        DATABASE_PATH: path,
        PORT: "0",
        HOST: "127.0.0.1",
      },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "",
    errors = "";
  child.stdout.on("data", (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    errors += chunk.toString();
  });
  try {
    await new Promise<void>((resolveReady, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`startup timeout: ${errors}`)),
        15000,
      );
      const ready = () => {
        if (output.includes("Earth Online running")) {
          clearTimeout(timer);
          resolveReady();
        }
      };
      child.stdout.on("data", ready);
      child.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`early exit ${code}: ${errors}`));
      });
    });
    assert.match(output, /Saved pre-migration database backup/);
    const copies = readdirSync(directory).filter(
      (name) =>
        name.startsWith("legacy.sqlite.before-v28-") &&
        name.endsWith(".sqlite"),
    );
    assert.equal(copies.length, 1);
    const saved = new DatabaseSync(resolve(directory, copies[0]), {
      readOnly: true,
    });
    try {
      assert.deepEqual(snapshot(saved), before);
    } finally {
      saved.close();
    }
    assert.deepEqual(inspectMigrationState(db), {
      current: 28,
      latest: 28,
      pending: [],
    });
    assert.equal(
      db.prepare("SELECT password_hash FROM users").get()?.password_hash,
      "keep-password-hash",
    );
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    db.close();
  }
});

test("v25 to v26 adds only the expense table and preserves every v25 row", () => {
  const db = oldDatabase(5);
  try {
    runMigrations(db, migrations.slice(0, 25));
    const before = snapshot(db);
    const result = runMigrations(db, migrations.slice(0, 26));
    assert.deepEqual(result, { from: 25, to: 26, applied: [26] });
    const after = snapshot(db);
    for (const [name, rows] of Object.entries(before.rows)) {
      if (name === "schema_versions") {
        assert.deepEqual(
          (after.rows[name] as unknown[]).slice(0, -1),
          rows,
          "previous migration records changed during v26",
        );
        assert.equal((after.rows[name] as unknown[]).length, rows.length + 1);
      } else
        assert.deepEqual(after.rows[name], rows, `${name} changed during v26`);
    }
    assert.deepEqual(after.rows.expense_records, []);
    assert.equal(
      db.prepare("PRAGMA integrity_check").get()?.integrity_check,
      "ok",
    );
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally {
    db.close();
  }
});
