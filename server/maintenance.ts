import type { DatabaseSync } from "node:sqlite";
export function resetHost(db: DatabaseSync, userId: string) {
  if (!db.prepare("SELECT id FROM users WHERE id=?").get(userId))
    throw new Error("Exact host account does not exist");
  const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
    )
    .all()
    .map((r) => String(r.name))
    .filter((name) =>
      db
        .prepare(`PRAGMA table_info(${quote(name)})`)
        .all()
        .some((c) => c.name === "user_id"),
    );
  const pending = new Set(tables),
    order: string[] = [];
  while (pending.size) {
    const leaf = Array.from(pending).find(
      (candidate) =>
        !Array.from(pending).some(
          (other) =>
            other !== candidate &&
            db
              .prepare(`PRAGMA foreign_key_list(${quote(other)})`)
              .all()
              .some((f) => f.table === candidate),
        ),
    );
    if (!leaf)
      throw new Error("Dependent table cycle; reset was not performed");
    order.push(leaf);
    pending.delete(leaf);
  }
  const counts: Record<string, number> = {};
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const table of order)
      counts[table] = Number(
        db.prepare(`DELETE FROM ${quote(table)} WHERE user_id=?`).run(userId)
          .changes,
      );
    counts.users = Number(
      db.prepare("DELETE FROM users WHERE id=?").run(userId).changes,
    );
    if (db.prepare("PRAGMA foreign_key_check").all().length)
      throw new Error("Foreign key check failed");
    db.exec("COMMIT");
    return counts;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
