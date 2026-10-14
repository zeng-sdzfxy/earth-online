import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { schema } from "../server/db/schema.ts";
import { migrateSystem } from "../server/system/migrations.ts";
import { featureAccess } from "../src/system/contracts.ts";

test("features unlock at levels 3, 5, 10, 20 with basic rights always available", () => {
  assert.equal(featureAccess(1).rewards.unlocked, false);
  assert.equal(featureAccess(4).rewards.unlocked, false);
  assert.equal(featureAccess(5).rewards.unlocked, true);
  assert.equal(featureAccess(3).growth.unlocked, true);
  assert.equal(featureAccess(9).skills.unlocked, false);
  assert.equal(featureAccess(10).skills.unlocked, true);
  assert.equal(featureAccess(19).decision.unlocked, false);
  assert.equal(featureAccess(20).decision.unlocked, true);
  assert.equal(featureAccess(1).settings.unlocked, true);
  assert.equal(featureAccess(1).dashboard.unlocked, true);
});

test("v2 migration retains users, EXP and history, archives legacy tasks and runs once", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  db.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('host','宿主','test-only','Asia/Shanghai','2026-10-14'); INSERT INTO tasks(id,user_id,title,type,difficulty,attribute,exp,coins,created_at) VALUES('old-task','host','旧任务','daily','normal','learning',30,10,'2026-10-14'); INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES('entry','host','old-reward',30,10,'2026-10-14','2026-10-14');",
  );
  migrateSystem(db);
  assert.equal(
    db.prepare("SELECT nickname FROM users").get()?.nickname,
    "宿主",
  );
  assert.equal(
    db.prepare("SELECT SUM(exp) value FROM ledger").get()?.value,
    30,
  );
  assert.equal(db.prepare("SELECT archived FROM tasks").get()?.archived, 1);
  assert.equal(db.prepare("SELECT origin FROM tasks").get()?.origin, "legacy");
  db.exec("UPDATE tasks SET archived=0 WHERE id='old-task'");
  migrateSystem(db);
  assert.equal(
    db.prepare("SELECT archived FROM tasks").get()?.archived,
    0,
    "migration must not repeat archive on restart",
  );
  assert.equal(
    db
      .prepare("SELECT COUNT(*) count FROM schema_versions WHERE version=2")
      .get()?.count,
    1,
  );
  db.close();
});
