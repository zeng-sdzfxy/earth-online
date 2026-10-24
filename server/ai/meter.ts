import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type { ModelSettings } from "./settings.ts";
export class ModelMeter {
  private db: DatabaseSync;
  private degraded = false;
  constructor(
    path: string,
    private clock: () => Date = () => new Date(),
  ) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      `PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS model_calls(id TEXT PRIMARY KEY,started_at TEXT NOT NULL,finished_at TEXT,kind TEXT NOT NULL,model TEXT NOT NULL,region TEXT NOT NULL,input_rate REAL,output_rate REAL,input_tokens INTEGER,output_tokens INTEGER,cost_cny REAL,status TEXT NOT NULL);`,
    );
  }
  start(kind: string, s: ModelSettings): string | null {
    try {
      const id = randomUUID();
      this.db
        .prepare(
          "INSERT INTO model_calls(id,started_at,kind,model,region,input_rate,output_rate,status) VALUES(?,?,?,?,?,?,?,?)",
        )
        .run(
          id,
          this.clock().toISOString(),
          kind,
          s.model,
          s.region,
          s.inputCnyPerMillion,
          s.outputCnyPerMillion,
          "pending",
        );
      return id;
    } catch {
      this.degraded = true;
      return null;
    }
  }
  finish(id: string | null, success: boolean, usage: unknown) {
    if (!id) return;
    try {
      const r = this.db
        .prepare(
          "SELECT input_rate,output_rate FROM model_calls WHERE id=? AND status=?",
        )
        .get(id, "pending");
      if (!r) return;
      const u = usage as
        { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined;
      const valid = (n: unknown): n is number =>
        typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
      const input = valid(u?.prompt_tokens) ? u.prompt_tokens : null,
        output = valid(u?.completion_tokens) ? u.completion_tokens : null;
      const cost =
        input !== null &&
        output !== null &&
        r.input_rate !== null &&
        r.output_rate !== null
          ? (input * Number(r.input_rate) + output * Number(r.output_rate)) /
            1000000
          : null;
      this.db
        .prepare(
          "UPDATE model_calls SET finished_at=?,input_tokens=?,output_tokens=?,cost_cny=?,status=? WHERE id=? AND status=?",
        )
        .run(
          this.clock().toISOString(),
          input,
          output,
          cost,
          success ? "succeeded" : "failed",
          id,
          "pending",
        );
    } catch {
      this.degraded = true;
    }
  }
  summary(s: ModelSettings) {
    const month = this.clock().toISOString().slice(0, 7);
    const aggregate = (prefix: string) => {
      const r = this.db
        .prepare(
          `SELECT COUNT(*) calls,COALESCE(SUM(cost_cny),0) estimatedCny,COUNT(cost_cny) priced,SUM(CASE WHEN cost_cny IS NULL THEN 1 ELSE 0 END) unknown,SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) failed,SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) pending,COALESCE(SUM(input_tokens),0) inputTokens,COALESCE(SUM(output_tokens),0) outputTokens FROM model_calls WHERE started_at LIKE ?`,
        )
        .get(prefix + "%")!;
      return Object.fromEntries(
        Object.entries(r).map(([k, v]) => [k, Number(v ?? 0)]),
      ) as Record<
        | "calls"
        | "estimatedCny"
        | "priced"
        | "unknown"
        | "failed"
        | "pending"
        | "inputTokens"
        | "outputTokens",
        number
      >;
    };
    const current = aggregate(month);
    return {
      available: true,
      monthKey: month,
      timezone: "UTC",
      month: current,
      total: aggregate(""),
      monthlyReminderCny: s.monthlyReminderCny,
      reminderReached:
        s.monthlyReminderCny !== null &&
        current.estimatedCny >= s.monthlyReminderCny,
      degraded: this.degraded,
      firstRecordedAt:
        this.db.prepare("SELECT MIN(started_at) time FROM model_calls").get()
          ?.time ?? null,
    };
  }
  close() {
    this.db.close();
  }
}
