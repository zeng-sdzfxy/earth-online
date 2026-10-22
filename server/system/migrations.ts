import type { DatabaseSync } from "node:sqlite";
import { migrateDatabase } from "../db/migrations.ts";
// Compatibility entry point. All versions now use the shared ordered runner.
export function migrateSystem(db: DatabaseSync) {
  migrateDatabase(db);
}
