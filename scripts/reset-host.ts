import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { resetHost } from "../server/maintenance.ts";
const args = process.argv.slice(2),
  userId = args[args.indexOf("--user-id") + 1];
if (
  !args.includes("--confirm-delete-host") ||
  !args.includes("--user-id") ||
  !userId
)
  throw new Error(
    "Explicit --user-id and --confirm-delete-host required; stop preview before running.",
  );
const db = new DatabaseSync(
  resolve(process.env.DATABASE_PATH ?? ".data/earth-online.sqlite"),
);
db.exec("PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;");
try {
  console.log(
    JSON.stringify({
      deleted: resetHost(db, userId),
      integrity: db.prepare("PRAGMA integrity_check").get()?.integrity_check,
    }),
  );
} finally {
  db.close();
}
