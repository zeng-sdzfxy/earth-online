import { seedAttributeDefinitions } from "../attributes/defaults.ts";
import type { DatabaseSync } from "node:sqlite";
import { baseSchema } from "./schema.ts";
export interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseSync) => void;
}
export class MigrationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "MigrationError";
  }
}
// Preserve historical DDL and data transformations. Version markers belong to the runner.
export const migrations: readonly Migration[] = [
  {
    version: 1,
    name: "initial schema",
    up: (db) => {
      db.exec(baseSchema);
    },
  },
  {
    version: 2,
    name: "system foundation",
    up: (db) => {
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
    `);
    },
  },
  {
    version: 3,
    name: "publish schedule",
    up: (db) => {
      db.exec(
        `CREATE TABLE system_publish_jobs(user_id TEXT NOT NULL REFERENCES users(id),local_date TEXT NOT NULL,attempts INTEGER NOT NULL,next_at TEXT NOT NULL,error TEXT NOT NULL DEFAULT '',PRIMARY KEY(user_id,local_date));`,
      );
    },
  },
  {
    version: 4,
    name: "route proposals",
    up: (db) => {
      db.exec(
        `CREATE TABLE route_proposals(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),route_json TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL);`,
      );
    },
  },
  {
    version: 5,
    name: "talent growth",
    up: (db) => {
      db.exec(`
 CREATE TABLE interview_drafts(user_id TEXT PRIMARY KEY REFERENCES users(id),answers_json TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE assessment_revisions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),answers_json TEXT NOT NULL,assessment_json TEXT NOT NULL,request_hash TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_hash));
 CREATE TABLE talent_growth(user_id TEXT PRIMARY KEY REFERENCES users(id),rank TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE talent_challenges(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),from_rank TEXT NOT NULL,target_rank TEXT NOT NULL,required_steps INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL);
 CREATE UNIQUE INDEX talent_one_active ON talent_challenges(user_id) WHERE status='active';
 CREATE TABLE talent_challenge_steps(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),challenge_id TEXT NOT NULL REFERENCES talent_challenges(id),local_date TEXT NOT NULL,proof TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,local_date));`);
    },
  },
  {
    version: 6,
    name: "authorized long-term memory",
    up: (db) =>
      db.exec(`
      CREATE TABLE memory_items (
        id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),content TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('manual','user_statement','inference')),
        sensitive INTEGER NOT NULL CHECK(sensitive IN (0,1)),
        status TEXT NOT NULL CHECK(status IN ('pending','confirmed','disabled')),
        purposes TEXT NOT NULL DEFAULT '[]',source_message_id TEXT REFERENCES system_messages(id),
        created_at TEXT NOT NULL,updated_at TEXT NOT NULL,expires_at TEXT,confirmed_at TEXT,
        revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
      );
      CREATE INDEX memory_user ON memory_items(user_id,status);
      CREATE TABLE memory_context(user_id TEXT PRIMARY KEY REFERENCES users(id),generation INTEGER NOT NULL DEFAULT 0,fingerprint TEXT NOT NULL DEFAULT '',cutoff INTEGER NOT NULL DEFAULT 0,suggestion_day TEXT NOT NULL DEFAULT '',suggestion_count INTEGER NOT NULL DEFAULT 0);
    `),
  },
  {
    version: 7,
    name: "versioned decision analysis",
    up: (db) =>
      db.exec(`
      CREATE TABLE decision_cases(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(id,user_id));
      CREATE TABLE decision_versions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),decision_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),request_key TEXT NOT NULL,input_json TEXT NOT NULL,result_json TEXT NOT NULL,model TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(decision_id,user_id) REFERENCES decision_cases(id,user_id),UNIQUE(decision_id,version),UNIQUE(user_id,request_key));
      CREATE INDEX decision_user ON decision_versions(user_id,created_at);
    `),
  },
  {
    version: 8,
    name: "evidence-based weakness scans and approved adjustments",
    up: (db) =>
      db.exec(`
 CREATE TABLE weakness_scans(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,snapshot_json TEXT NOT NULL,result_json TEXT NOT NULL,memory_token TEXT,created_at TEXT NOT NULL,UNIQUE(id,user_id),UNIQUE(user_id,request_key));
 CREATE TABLE weakness_feedback(user_id TEXT NOT NULL REFERENCES users(id),scan_id TEXT NOT NULL,finding_id TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('accepted','rejected')),revision INTEGER NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,scan_id,finding_id),FOREIGN KEY(scan_id,user_id) REFERENCES weakness_scans(id,user_id));
 CREATE TABLE weakness_proposals(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),scan_id TEXT NOT NULL,finding_id TEXT NOT NULL,request_key TEXT NOT NULL,tasks_json TEXT NOT NULL,target_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),revision INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_key),FOREIGN KEY(scan_id,user_id) REFERENCES weakness_scans(id,user_id));
 `),
  },
  {
    version: 9,
    name: "conversation reports and constrained AI tool authorizations",
    up: (db) =>
      db.exec(`
CREATE TABLE tool_requests(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,tool TEXT NOT NULL,args_json TEXT NOT NULL,reason TEXT NOT NULL,context_json TEXT NOT NULL,runtime_id TEXT NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL,expires_at TEXT NOT NULL,result_json TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(id,user_id),UNIQUE(user_id,request_key));
CREATE TABLE tool_events(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,event TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(request_id,user_id) REFERENCES tool_requests(id,user_id));
CREATE TABLE growth_reports(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,days INTEGER NOT NULL,snapshot_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_key));
CREATE TABLE conversation_preferences(user_id TEXT PRIMARY KEY REFERENCES users(id),generation INTEGER NOT NULL,personality TEXT NOT NULL,revision INTEGER NOT NULL);
CREATE TABLE conversation_archives(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),generation INTEGER NOT NULL,request_key TEXT NOT NULL,base_revision INTEGER NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_key),UNIQUE(user_id,generation));
CREATE TABLE conversation_message_meta(message_id TEXT PRIMARY KEY REFERENCES system_messages(id),user_id TEXT NOT NULL REFERENCES users(id),generation INTEGER NOT NULL,personality TEXT NOT NULL,personality_version INTEGER NOT NULL,source TEXT NOT NULL);
`),
  },
  {
    version: 10,
    name: "versioned editable skill trees",
    up: (db) =>
      db.exec(`
CREATE TABLE skill_tree_versions (
 user_id TEXT NOT NULL REFERENCES users(id), revision INTEGER NOT NULL CHECK(revision>0),
 request_key TEXT NOT NULL, definitions_json TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(user_id,revision), UNIQUE(user_id,request_key)
);`),
  },
  {
    version: 11,
    name: "versioned career exploration routes",
    up: (db) =>
      db.exec(
        `CREATE TABLE career_versions(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,state_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));`,
      ),
  },
  {
    version: 12,
    name: "evidenced hidden career exploration",
    up: (db) =>
      db.exec(`
 CREATE TABLE hidden_career_records(user_id TEXT NOT NULL REFERENCES users(id),career_key TEXT NOT NULL,rule_version INTEGER NOT NULL CHECK(rule_version>0),evidence_json TEXT NOT NULL,discovered_at TEXT NOT NULL,PRIMARY KEY(user_id,career_key,rule_version));
 CREATE TABLE hidden_career_versions(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,operation TEXT NOT NULL CHECK(operation IN ('check','preferences')),request_json TEXT NOT NULL,state_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));`),
  },
  {
    version: 13,
    name: "manual product research and suggestion history",
    up: (db) =>
      db.exec(
        `CREATE TABLE research_versions(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_json TEXT NOT NULL,state_json TEXT NOT NULL,summary_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));`,
      ),
  },
  {
    version: 14,
    name: "scheduled public research and station notifications",
    up: (db) =>
      db.exec(`
CREATE TABLE research_schedule_versions(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,config_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));
CREATE TABLE research_runs(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,request_json TEXT NOT NULL,settings_revision INTEGER NOT NULL,trigger TEXT NOT NULL CHECK(trigger IN ('manual','scheduled')),period TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('running','success','failed','cancelled')),started_at TEXT NOT NULL,finished_at TEXT,lease_until TEXT NOT NULL,new_count INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '',UNIQUE(user_id,request_key),UNIQUE(id,user_id));
CREATE UNIQUE INDEX research_one_running ON research_runs(user_id) WHERE status='running';
CREATE TABLE research_release_records(user_id TEXT NOT NULL REFERENCES users(id),source_key TEXT NOT NULL,release_id INTEGER NOT NULL,tag TEXT NOT NULL,published_at TEXT NOT NULL,research_id TEXT NOT NULL,suggestion_id TEXT NOT NULL,run_id TEXT NOT NULL,collected_at TEXT NOT NULL,PRIMARY KEY(user_id,source_key,release_id),UNIQUE(user_id,source_key,tag),FOREIGN KEY(run_id,user_id) REFERENCES research_runs(id,user_id));
CREATE TABLE research_notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL CHECK(kind IN ('releases','failure')),dedupe_key TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT,UNIQUE(user_id,dedupe_key));
`),
  },
  {
    version: 15,
    name: "versioned physical and professional subdimensions",
    up: (db) =>
      db.exec(`
CREATE TABLE metric_definition_versions(user_id TEXT NOT NULL REFERENCES users(id),metric_key TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),definition_json TEXT NOT NULL,created_at TEXT NOT NULL,operation_revision INTEGER NOT NULL,PRIMARY KEY(user_id,metric_key,version));
CREATE TABLE metric_entry_versions(user_id TEXT NOT NULL REFERENCES users(id),entry_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),metric_key TEXT NOT NULL,definition_version INTEGER NOT NULL,observed_on TEXT NOT NULL,value REAL,note TEXT NOT NULL,source TEXT NOT NULL CHECK(source='manual'),created_at TEXT NOT NULL,operation_revision INTEGER NOT NULL,PRIMARY KEY(user_id,entry_id,revision),FOREIGN KEY(user_id,metric_key,definition_version) REFERENCES metric_definition_versions(user_id,metric_key,version));
CREATE INDEX metric_entry_user ON metric_entry_versions(user_id,metric_key,observed_on);
CREATE TABLE metric_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));
`),
  },
  {
    version: 16,
    name: "versioned main attribute definitions and observation bindings",
    up: (db) => {
      db.exec(`
CREATE TABLE attribute_definition_versions(user_id TEXT NOT NULL REFERENCES users(id),attribute_key TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),definition_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,attribute_key,version));
CREATE TABLE attribute_definition_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));
CREATE TABLE observation_definition_links(user_id TEXT NOT NULL REFERENCES users(id),observation_id TEXT NOT NULL PRIMARY KEY REFERENCES observations(id),attribute_key TEXT NOT NULL,definition_version INTEGER NOT NULL,FOREIGN KEY(user_id,attribute_key,definition_version) REFERENCES attribute_definition_versions(user_id,attribute_key,version));
      `);
      const at = new Date().toISOString();
      for (const row of db.prepare("SELECT id FROM users").all())
        seedAttributeDefinitions(db, String(row.id), at);
    },
  },
  {
    version: 17,
    name: "private voluntary personality reflection",
    up: (db) =>
      db.exec(`
CREATE TABLE personality_assessments(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),questionnaire_version INTEGER NOT NULL CHECK(questionnaire_version=1),status TEXT NOT NULL CHECK(status IN ('draft','confirmed','superseded','withdrawn','deleted')),version INTEGER NOT NULL CHECK(version>0),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(id,user_id));
CREATE UNIQUE INDEX personality_one_current ON personality_assessments(user_id) WHERE status='confirmed';
CREATE TABLE personality_versions(user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),answers_json TEXT,result_json TEXT,created_at TEXT NOT NULL,PRIMARY KEY(assessment_id,version),FOREIGN KEY(assessment_id,user_id) REFERENCES personality_assessments(id,user_id));
CREATE TABLE personality_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_hash TEXT,assessment_id TEXT NOT NULL,kind TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key),FOREIGN KEY(assessment_id,user_id) REFERENCES personality_assessments(id,user_id));
`),
  },
  {
    version: 18,
    name: "private voluntary interests exploration",
    up: (db) =>
      db.exec(`
CREATE TABLE interests_assessments(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),catalog_version INTEGER NOT NULL CHECK(catalog_version=1),status TEXT NOT NULL CHECK(status IN ('draft','confirmed','superseded','withdrawn')),version INTEGER NOT NULL CHECK(version>0),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(id,user_id));
CREATE UNIQUE INDEX interests_one_current ON interests_assessments(user_id) WHERE status='confirmed';
CREATE TABLE interests_versions(user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),answers_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(assessment_id,version),FOREIGN KEY(assessment_id,user_id) REFERENCES interests_assessments(id,user_id));
CREATE TABLE interests_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_hash TEXT NOT NULL,assessment_id TEXT NOT NULL,kind TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key),FOREIGN KEY(assessment_id,user_id) REFERENCES interests_assessments(id,user_id));
`),
  },
  {
    version: 19,
    name: "authorized traceable hidden tasks",
    up: (db) =>
      db.exec(`
CREATE TABLE hidden_task_settings(user_id TEXT PRIMARY KEY REFERENCES users(id),config_json TEXT NOT NULL,authorization_revision INTEGER NOT NULL CHECK(authorization_revision>=0),updated_at TEXT NOT NULL);
CREATE TABLE hidden_task_records(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),rule_key TEXT NOT NULL,rule_version INTEGER NOT NULL CHECK(rule_version>0),authorization_revision INTEGER NOT NULL CHECK(authorization_revision>0),status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected')),rule_json TEXT NOT NULL,evidence_json TEXT NOT NULL,task_id TEXT UNIQUE REFERENCES tasks(id),created_at TEXT NOT NULL,decided_at TEXT,reason TEXT NOT NULL DEFAULT '',UNIQUE(user_id,rule_key,rule_version));
CREATE TABLE hidden_task_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));
`),
  },
  {
    version: 20,
    name: "traceable random events",
    up: (db) =>
      db.exec(`
CREATE TABLE random_event_settings(user_id TEXT PRIMARY KEY REFERENCES users(id),config_json TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE random_event_records(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),local_date TEXT NOT NULL,next_eligible_day TEXT NOT NULL,snapshot_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected')),task_id TEXT UNIQUE REFERENCES tasks(id),created_at TEXT NOT NULL,expires_at TEXT NOT NULL,decided_at TEXT,reason TEXT NOT NULL DEFAULT '',UNIQUE(user_id,local_date));
CREATE TABLE random_event_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL CHECK(revision>0),request_key TEXT NOT NULL,request_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));
`),
  },
  {
    version: 21,
    name: "frozen calendar fact reports",
    up: (db) =>
      db.exec(
        `CREATE TABLE calendar_reports(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,request_json TEXT NOT NULL,snapshot_json TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_key));`,
      ),
  },
  {
    version: 22,
    name: "private structured bug tickets",
    up: (db) =>
      db.exec(`
CREATE TABLE bug_tickets(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(id,user_id));
CREATE TABLE bug_ticket_versions(ticket_id TEXT NOT NULL,user_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),snapshot_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(ticket_id,version),FOREIGN KEY(ticket_id,user_id) REFERENCES bug_tickets(id,user_id));
CREATE TABLE bug_ticket_attachments(id TEXT PRIMARY KEY,ticket_id TEXT NOT NULL,user_id TEXT NOT NULL,name TEXT NOT NULL,media_type TEXT NOT NULL,byte_length INTEGER NOT NULL CHECK(byte_length>0),sha256 TEXT NOT NULL,base64 TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(ticket_id,user_id) REFERENCES bug_tickets(id,user_id));
CREATE TABLE bug_ticket_operations(user_id TEXT NOT NULL,request_key TEXT NOT NULL,request_hash TEXT NOT NULL,ticket_id TEXT NOT NULL,version INTEGER NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,request_key),FOREIGN KEY(ticket_id,user_id) REFERENCES bug_tickets(id,user_id));
`),
  },
  {
    version: 23,
    name: "personal schedules and audited half-reward backfill",
    up: (db) =>
      db.exec(`
CREATE TABLE personal_schedule_versions(user_id TEXT NOT NULL REFERENCES users(id),entity_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),effective_day TEXT NOT NULL,config_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,entity_id,version));
CREATE TABLE personal_instances(user_id TEXT NOT NULL REFERENCES users(id),series_id TEXT NOT NULL,local_date TEXT NOT NULL,task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id),version INTEGER NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,series_id,local_date),FOREIGN KEY(user_id,series_id,version) REFERENCES personal_schedule_versions(user_id,entity_id,version));
CREATE TABLE personal_operations(user_id TEXT NOT NULL REFERENCES users(id),revision INTEGER NOT NULL,request_key TEXT NOT NULL,request_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,revision),UNIQUE(user_id,request_key));
CREATE TABLE personal_backfills(completion_id TEXT PRIMARY KEY REFERENCES completions(id),user_id TEXT NOT NULL REFERENCES users(id),action_day TEXT NOT NULL,exp INTEGER NOT NULL CHECK(exp>=0),coins INTEGER NOT NULL CHECK(coins>=0),recorded_at TEXT NOT NULL);
CREATE TABLE personal_backfill_events(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),completion_id TEXT NOT NULL REFERENCES personal_backfills(completion_id),kind TEXT NOT NULL CHECK(kind IN ('complete','undo')),revision INTEGER NOT NULL,action_day TEXT NOT NULL,recorded_at TEXT NOT NULL,UNIQUE(completion_id,kind,revision));
`),
  },
  {
    version: 24,
    name: "weekly tasks and reviewed actions",
    up: (db) =>
      db.exec(`
CREATE TABLE action_preferences(user_id TEXT PRIMARY KEY REFERENCES users(id),minutes INTEGER NOT NULL,enabled INTEGER NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE action_proposals(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,input_json TEXT NOT NULL,snapshot_json TEXT NOT NULL,created_at TEXT NOT NULL,decided_at TEXT,UNIQUE(user_id,request_key));
CREATE TABLE weekly_task_windows(task_id TEXT PRIMARY KEY REFERENCES tasks(id),user_id TEXT NOT NULL REFERENCES users(id),week_start TEXT NOT NULL,week_end TEXT NOT NULL,proposal_id TEXT NOT NULL REFERENCES action_proposals(id));
CREATE TABLE weekly_publications(user_id TEXT NOT NULL REFERENCES users(id),week_start TEXT NOT NULL,proposal_id TEXT NOT NULL REFERENCES action_proposals(id),PRIMARY KEY(user_id,week_start));
CREATE TABLE action_evidence_links(user_id TEXT NOT NULL REFERENCES users(id),proposal_id TEXT NOT NULL REFERENCES action_proposals(id),completion_id TEXT NOT NULL REFERENCES completions(id),revision INTEGER NOT NULL,PRIMARY KEY(proposal_id,completion_id));
`),
  },
  {
    version: 25,
    name: "versioned task growth allocations",
    up: (db) =>
      db.exec(
        `CREATE TABLE task_growth_versions(user_id TEXT NOT NULL REFERENCES users(id),task_id TEXT NOT NULL REFERENCES tasks(id),version INTEGER NOT NULL CHECK(version>0),allocation_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(task_id,version));`,
      ),
  },
  {
    version: 26,
    name: "personal expense records",
    up: (db) =>
      db.exec(`
CREATE TABLE expense_records(
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id),
 request_key TEXT NOT NULL,
 request_json TEXT NOT NULL,
 amount_fen INTEGER NOT NULL CHECK(amount_fen > 0),
 description TEXT NOT NULL,
 local_date TEXT NOT NULL,
 category_key TEXT CHECK(category_key IS NULL OR category_key IN ('food','clothing','housing','transport','utilities','daily_goods','education','entertainment','sports','healthcare','travel','gifts','other')),
 classification_source TEXT NOT NULL CHECK(classification_source IN ('rule','manual','unclassified')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(user_id,request_key)
);
CREATE INDEX idx_expense_records_user_date ON expense_records(user_id,local_date);
`),
  },
  {
    version: 27,
    name: "persistent personal profile",
    up: (db) =>
      db.exec(
        `CREATE TABLE user_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),bio TEXT NOT NULL DEFAULT '',avatar TEXT,revision INTEGER NOT NULL CHECK(revision>0));`,
      ),
  },
  {
    version: 28,
    name: "host life chapters and settlement snapshots",
    up: (db) =>
      db.exec(`
CREATE TABLE life_chapters(
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  goal_id TEXT NOT NULL REFERENCES goals(id),
  request_key TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 4),
  task TEXT NOT NULL,
  title TEXT NOT NULL,
  completion_id TEXT UNIQUE REFERENCES completions(id),
  completion_revision INTEGER,
  report_json TEXT,
  UNIQUE(user_id,request_key,position),
  UNIQUE(goal_id,position)
);
CREATE INDEX idx_life_chapters_user ON life_chapters(user_id,goal_id);
`),
  },
];
function validateRegistry(registry: readonly Migration[]) {
  if (
    !registry.length ||
    registry.some(
      (item, index) =>
        item.version !== index + 1 ||
        !item.name.trim() ||
        typeof item.up !== "function",
    )
  )
    throw new MigrationError("迁移注册必须从 v1 连续递增，且名称和执行器有效");
}
export function inspectMigrationState(
  db: DatabaseSync,
  registry: readonly Migration[] = migrations,
) {
  validateRegistry(registry);
  const latest = registry.length;
  const metadata = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_versions'",
    )
    .get();
  if (!metadata) {
    if (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' LIMIT 1",
        )
        .get()
    )
      throw new MigrationError("已有数据库缺少版本记录，拒绝自动初始化");
    return {
      current: 0,
      latest,
      pending: registry.map((item) => item.version),
    };
  }
  let versions: number[];
  try {
    versions = (
      db
        .prepare("SELECT version FROM schema_versions ORDER BY version")
        .all() as { version: number }[]
    ).map((row) => row.version);
  } catch (error) {
    throw new MigrationError("数据库版本记录无法读取", { cause: error });
  }
  if (versions.some((version) => !Number.isSafeInteger(version) || version < 1))
    throw new MigrationError("数据库版本记录无效");
  if (versions.some((version) => version > latest))
    throw new MigrationError("数据库来自更新版本，拒绝降级启动");
  if (versions.some((version, index) => version !== index + 1))
    throw new MigrationError("数据库版本记录不连续，拒绝自动修复");
  if (
    !versions.length &&
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name<>'schema_versions' LIMIT 1",
      )
      .get()
  )
    throw new MigrationError("已有数据库缺少版本记录，拒绝自动初始化");
  const current = versions.at(-1) ?? 0;
  return {
    current,
    latest,
    pending: registry
      .filter((item) => item.version > current)
      .map((item) => item.version),
  };
}
export function runMigrations(
  db: DatabaseSync,
  registry: readonly Migration[] = migrations,
) {
  validateRegistry(registry);
  // Reject incompatible databases before any schema write. Recheck after taking the write lock.
  inspectMigrationState(db, registry);
  db.exec("BEGIN IMMEDIATE");
  let activeVersion = 0;
  try {
    const state = inspectMigrationState(db, registry);
    for (const migration of registry.filter(
      (item) => item.version > state.current,
    )) {
      activeVersion = migration.version;
      migration.up(db);
      db.prepare(
        "INSERT INTO schema_versions(version,applied_at) VALUES(?,datetime('now'))",
      ).run(migration.version);
    }
    if (db.prepare("PRAGMA foreign_key_check").get())
      throw new MigrationError("迁移后外键检查失败");
    db.exec("COMMIT");
    return { from: state.current, to: state.latest, applied: state.pending };
  } catch (error) {
    db.exec("ROLLBACK");
    throw new MigrationError(
      `数据库迁移${activeVersion ? ` v${activeVersion}` : ""}失败：${error instanceof Error ? error.message : "unknown error"}`,
      { cause: error },
    );
  }
}
export function migrateDatabase(db: DatabaseSync) {
  inspectMigrationState(db);
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;",
  );
  return runMigrations(db);
}
