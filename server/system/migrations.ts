import type { DatabaseSync } from "node:sqlite";
export function migrateSystem(db: DatabaseSync) {
  if (db.prepare("SELECT version FROM schema_versions WHERE version=2").get()) {
    migrateSchedule(db);
    return;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`
      ALTER TABLE tasks ADD COLUMN origin TEXT NOT NULL DEFAULT 'legacy';
      ALTER TABLE tasks ADD COLUMN scheduled_date TEXT;
      ALTER TABLE tasks ADD COLUMN rationale TEXT NOT NULL DEFAULT '';
      ALTER TABLE tasks ADD COLUMN minutes INTEGER NOT NULL DEFAULT 0;
      UPDATE tasks SET archived=1 WHERE origin='legacy';
      CREATE TABLE system_profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id), answers_json TEXT,
        assessment_json TEXT, talent_json TEXT, route_status TEXT NOT NULL DEFAULT 'pending',
        goal_id TEXT REFERENCES goals(id), updated_at TEXT NOT NULL
      );
      CREATE TABLE quest_batches (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), local_date TEXT NOT NULL,
        revision INTEGER NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL,
        UNIQUE(user_id,local_date,revision)
      );
      CREATE TABLE system_messages (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO schema_versions VALUES(2,datetime('now'));
    `);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  migrateSchedule(db);
}
function migrateSchedule(db: DatabaseSync) {
  if (db.prepare("SELECT version FROM schema_versions WHERE version=3").get()) {
    migrateRoutes(db);
    return;
  }
  db.exec(
    "BEGIN IMMEDIATE; CREATE TABLE system_publish_jobs(user_id TEXT NOT NULL REFERENCES users(id),local_date TEXT NOT NULL,attempts INTEGER NOT NULL,next_at TEXT NOT NULL,error TEXT NOT NULL DEFAULT '',PRIMARY KEY(user_id,local_date)); INSERT INTO schema_versions VALUES(3,datetime('now')); COMMIT;",
  );
  migrateRoutes(db);
}
function migrateRoutes(db: DatabaseSync) {
  if (db.prepare("SELECT version FROM schema_versions WHERE version=4").get())
    return;
  db.exec(
    "BEGIN IMMEDIATE; CREATE TABLE route_proposals(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),route_json TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL); INSERT INTO schema_versions VALUES(4,datetime('now')); COMMIT;",
  );
}
