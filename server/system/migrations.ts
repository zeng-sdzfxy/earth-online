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
  if (db.prepare("SELECT version FROM schema_versions WHERE version=4").get()) {
    migrateTalent(db);
    return;
  }
  db.exec(
    "BEGIN IMMEDIATE; CREATE TABLE route_proposals(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),route_json TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL); INSERT INTO schema_versions VALUES(4,datetime('now')); COMMIT;",
  );
  migrateTalent(db);
}

function migrateTalent(db: DatabaseSync) {
  if (db.prepare("SELECT version FROM schema_versions WHERE version=5").get())
    return;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`
 CREATE TABLE interview_drafts(user_id TEXT PRIMARY KEY REFERENCES users(id),answers_json TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE assessment_revisions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),answers_json TEXT NOT NULL,assessment_json TEXT NOT NULL,request_hash TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_hash));
 CREATE TABLE talent_growth(user_id TEXT PRIMARY KEY REFERENCES users(id),rank TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE talent_challenges(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),from_rank TEXT NOT NULL,target_rank TEXT NOT NULL,required_steps INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL);
 CREATE UNIQUE INDEX talent_one_active ON talent_challenges(user_id) WHERE status='active';
 CREATE TABLE talent_challenge_steps(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),challenge_id TEXT NOT NULL REFERENCES talent_challenges(id),local_date TEXT NOT NULL,proof TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,local_date));
 INSERT INTO schema_versions VALUES(5,datetime('now'));`);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
