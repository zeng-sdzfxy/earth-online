// Frozen v1 bootstrap. Runtime startup uses the ordered migration registry.
export const baseSchema = `
CREATE TABLE IF NOT EXISTS schema_versions (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK(singleton = 1),
 nickname TEXT NOT NULL, password_hash TEXT NOT NULL, timezone TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS goals (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, description TEXT NOT NULL, target_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), goal_id TEXT REFERENCES goals(id), title TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('main','side','daily')), difficulty TEXT NOT NULL CHECK(difficulty IN ('easy','normal','hard')), attribute TEXT NOT NULL, exp INTEGER NOT NULL, coins INTEGER NOT NULL, rule_version INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS completions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), task_id TEXT NOT NULL REFERENCES tasks(id), occurrence TEXT NOT NULL, local_date TEXT NOT NULL, completed_at TEXT NOT NULL, reversed INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 1, UNIQUE(task_id,occurrence));
CREATE TABLE IF NOT EXISTS ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), source TEXT NOT NULL UNIQUE, exp INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, attribute TEXT, practice INTEGER NOT NULL DEFAULT 0, rule_version INTEGER NOT NULL DEFAULT 1, local_date TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS observations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), attribute TEXT NOT NULL, score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100), source TEXT NOT NULL DEFAULT 'self_report', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS unlocks (user_id TEXT NOT NULL REFERENCES users(id), achievement TEXT NOT NULL, unlocked_at TEXT NOT NULL, PRIMARY KEY(user_id,achievement));
CREATE TABLE IF NOT EXISTS reward_items (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, cost INTEGER NOT NULL CHECK(cost > 0), created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS redemptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), item_id TEXT NOT NULL REFERENCES reward_items(id), request_key TEXT NOT NULL, title TEXT NOT NULL, cost INTEGER NOT NULL, created_at TEXT NOT NULL, UNIQUE(user_id,request_key));
CREATE TABLE IF NOT EXISTS skill_progress (user_id TEXT NOT NULL REFERENCES users(id), skill TEXT NOT NULL, level INTEGER NOT NULL CHECK(level BETWEEN 0 AND 5), updated_at TEXT NOT NULL, PRIMARY KEY(user_id,skill));
CREATE TABLE IF NOT EXISTS feedback (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL, content TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'recorded', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id,archived);
CREATE INDEX IF NOT EXISTS idx_ledger_user_date ON ledger(user_id,local_date);
CREATE INDEX IF NOT EXISTS idx_completion_user_date ON completions(user_id,local_date);
CREATE INDEX IF NOT EXISTS idx_observations_user ON observations(user_id,attribute,created_at);
`;
// Compatibility export for historical fixtures and existing callers.
export const schema = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
${baseSchema}
INSERT OR IGNORE INTO schema_versions VALUES(1,datetime('now'));
`;
