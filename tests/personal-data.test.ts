import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createFeedback } from "../server/feedback/service.ts";
import { createDataExport } from "../server/data-export/service.ts";
function fixture() {
  mkdirSync("artifacts/personal-data-tests", { recursive: true });
  const path = `artifacts/personal-data-tests/${randomUUID()}.sqlite`,
    clock = () => new Date("2026-10-23T04:00:00Z");
  const store = createStore(path, clock),
    user = store.createUser({
      nickname: "Personal data test",
      password: "personal-data-password",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    });
  const db = new DatabaseSync(path),
    feedback = createFeedback(db, { requireUser: store.getUser, clock }),
    exports = createDataExport(db, { clock });
  return {
    path,
    clock,
    store,
    user,
    db,
    feedback,
    exports,
    close: () => {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
test("feedback validates internal identity/type/content before writing and retains recorded status", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    for (const [type, content] of [
      ["other", "Valid feedback"],
      ["bug", "  "],
      ["bug", "ab"],
      ["suggestion", "x".repeat(2001)],
    ])
      assert.throws(
        () => f.store.feedback(f.user.id, type, content),
        status(400),
      );
    assert.throws(
      () => f.store.feedback("missing", "bug", "Valid feedback"),
      status(401),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.feedback.create(f.user.id, "suggestion", "  A useful idea  ");
    f.store.feedback(f.user.id, "bug", "Steps\nExpected\nActual");
    const rows = f.store.dashboard(f.user.id).feedback;
    assert.deepEqual(
      rows.map((r) => r.content),
      ["A useful idea", "Steps\nExpected\nActual"],
    );
    assert.deepEqual(
      rows.map((r) => r.status),
      ["recorded", "recorded"],
    );
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.dashboard(f.user.id).feedback, rows);
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("version-one export retains business history and excludes all authentication tables and fields", () => {
  const f = fixture();
  try {
    const goal = f.store.createGoal(f.user.id, {
      title: "History goal",
      description: "Keep it",
      targetDate: "",
    });
    const task = f.store.createTask(f.user.id, {
      title: "Archived",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
      goalId: goal.id,
    });
    f.store.completeTask(f.user.id, task.id);
    f.store.undoTask(f.user.id, task.id);
    f.store.completeTask(f.user.id, task.id);
    f.store.archiveTask(f.user.id, task.id);
    f.store.feedback(f.user.id, "bug", "Private feedback");
    f.store.createSession(f.user.id);
    const result = f.exports.read(f.user.id);
    assert.deepEqual(Object.keys(result), [
      "format",
      "version",
      "exportedAt",
      "user",
      "tables",
    ]);
    assert.deepEqual(Object.keys(result.user), [
      "id",
      "nickname",
      "timezone",
      "created_at",
    ]);
    assert.equal(result.format, "earth-online-export");
    assert.equal(result.version, 1);
    assert.equal(result.exportedAt, f.clock().toISOString());
    assert.deepEqual(Object.keys(result.tables), [
      "life_chapters",
      "user_profiles",
      "task_growth_versions",
      "expense_records",
      "action_preferences",
      "action_proposals",
      "weekly_task_windows",
      "weekly_publications",
      "action_evidence_links",
      "personal_schedule_versions",
      "personal_instances",
      "personal_operations",
      "personal_backfills",
      "personal_backfill_events",
      "bug_tickets",
      "bug_ticket_versions",
      "bug_ticket_attachments",
      "bug_ticket_operations",
      "calendar_reports",
      "random_event_settings",
      "random_event_records",
      "random_event_operations",
      "hidden_task_settings",
      "hidden_task_records",
      "hidden_task_operations",
      "interests_assessments",
      "interests_versions",
      "interests_operations",
      "personality_assessments",
      "personality_versions",
      "personality_operations",
      "attribute_definition_versions",
      "attribute_definition_operations",
      "observation_definition_links",
      "metric_definition_versions",
      "metric_entry_versions",
      "metric_operations",
      "research_schedule_versions",
      "research_runs",
      "research_release_records",
      "research_notifications",
      "research_versions",
      "goals",
      "tasks",
      "completions",
      "ledger",
      "observations",
      "unlocks",
      "reward_items",
      "redemptions",
      "skill_progress",
      "skill_tree_versions",
      "career_versions",
      "hidden_career_records",
      "hidden_career_versions",
      "feedback",
      "system_profiles",
      "system_messages",
      "quest_batches",
      "system_publish_jobs",
      "route_proposals",
      "interview_drafts",
      "assessment_revisions",
      "talent_growth",
      "talent_challenges",
      "talent_challenge_steps",
      "memory_items",
      "decision_cases",
      "decision_versions",
      "weakness_scans",
      "weakness_feedback",
      "weakness_proposals",
      "growth_reports",
      "tool_requests",
      "tool_events",
      "conversation_preferences",
      "conversation_archives",
      "conversation_message_meta",
    ]);
    const tasks = result.tables.tasks as { archived: number }[];
    assert.equal(tasks[0].archived, 1);
    assert.equal(result.tables.ledger.length, 3);
    assert.equal(result.tables.completions.length, 1);
    assert.equal(
      (result.tables.completions[0] as { revision: number }).revision,
      2,
    );
    assert.equal(
      (result.tables.observations[0] as { source: string }).source,
      "self_report",
    );
    assert.equal(result.tables.feedback.length, 1);
    assert.ok(
      !/password_hash|token_hash|personal-data-password/.test(
        JSON.stringify(result),
      ),
    );
    assert.deepEqual(f.store.exportData(f.user.id), result);
  } finally {
    f.close();
  }
});
test("export is read-only, owner-scoped and preserves legacy source values", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "UPDATE observations SET source='legacy_external',score=12.5 WHERE user_id=?",
      )
      .run(f.user.id);
    f.db.exec("PRAGMA foreign_keys=OFF");
    f.db
      .prepare(
        "INSERT INTO feedback(id,user_id,type,content,created_at) VALUES(?,?,?,?,?)",
      )
      .run(
        randomUUID(),
        "foreign",
        "bug",
        "Foreign content",
        f.clock().toISOString(),
      );
    const before = f.store.exportData(f.user.id);
    f.db.exec("PRAGMA query_only=ON");
    assert.deepEqual(f.exports.read(f.user.id), before);
    assert.deepEqual(f.exports.read(f.user.id), before);
    assert.equal(
      (before.tables.observations[0] as { score: number }).score,
      12.5,
    );
    assert.equal(before.tables.feedback.length, 0);
    assert.throws(() => f.exports.read("missing"), status(401));
  } finally {
    f.close();
  }
});
test("export uses one snapshot even when another connection commits feedback while generation is running", () => {
  const f = fixture();
  try {
    f.store.feedback(f.user.id, "suggestion", "Before export");
    let inject = true;
    const exports = createDataExport(f.db, {
      clock: () => {
        if (inject) {
          inject = false;
          f.store.feedback(f.user.id, "bug", "Concurrent new feedback");
        }
        return f.clock();
      },
    });
    const snapshot = exports.read(f.user.id);
    assert.equal(snapshot.tables.feedback.length, 1);
    assert.equal(f.store.exportData(f.user.id).tables.feedback.length, 2);
    assert.equal(exports.read(f.user.id).tables.feedback.length, 2);
  } finally {
    f.close();
  }
});
test("failed exports release their savepoint and preserve an existing outer transaction", () => {
  const f = fixture();
  try {
    const broken = createDataExport(f.db, {
      clock: () => {
        throw new Error("clock fault");
      },
    });
    assert.throws(() => broken.read(f.user.id), /clock fault/);
    f.db.exec("BEGIN IMMEDIATE");
    f.feedback.create(f.user.id, "bug", "Rollback example");
    const inTransaction = f.exports.read(f.user.id);
    assert.equal(inTransaction.tables.feedback.length, 1);
    f.db.exec("ROLLBACK");
    assert.equal(f.exports.read(f.user.id).tables.feedback.length, 0);
  } finally {
    f.close();
  }
});
test("HTTP feedback and attachment export preserve auth, CSRF, validation and level-one availability", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (body: unknown, headers: Record<string, string> = { Cookie }) =>
    fetch(base + "/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base + "/export")).status, 401);
    assert.equal(
      (await post({ type: "bug", content: "Valid text" }, {})).status,
      401,
    );
    assert.equal(
      (
        await post(
          { type: "bug", content: "Valid text" },
          { Cookie, Origin: "https://foreign.invalid" },
        )
      ).status,
      403,
    );
    assert.equal(
      (await post({ type: "invalid", content: "Valid text" })).status,
      400,
    );
    assert.equal((await post({ type: "bug", content: "  " })).status, 400);
    assert.equal(f.store.dashboard(f.user.id).feedback.length, 0);
    assert.equal(
      (await post({ type: "bug", content: "  Real test feedback  " })).status,
      201,
    );
    const response = await fetch(base + "/export", { headers: { Cookie } });
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-disposition")!,
      /attachment; filename="?earth-online-export\.json"?/,
    );
    assert.match(response.headers.get("content-type")!, /application\/json/);
    const data = await response.json();
    assert.equal(data.tables.feedback[0].content, "Real test feedback");
    assert.equal(data.tables.feedback[0].status, "recorded");
    assert.equal(f.store.dashboard(f.user.id).stats.level, 1);
    assert.ok(!("password_hash" in data.user));
    assert.ok(!("sessions" in data.tables));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});

test("legacy feedback types/statuses and raw multiline text remain unchanged in exports and after restart", () => {
  const f = fixture();
  try {
    f.store.feedback(f.user.id, "bug", "Old report");
    const content =
      "Original\nExpected: A\nActual: B\n<script>not executable</script>";
    f.db
      .prepare(
        "UPDATE feedback SET type='legacy',status='reviewed',content=? WHERE user_id=?",
      )
      .run(content, f.user.id);
    const before = f.store.exportData(f.user.id);
    assert.equal(
      (before.tables.feedback[0] as { content: string }).content,
      content,
    );
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.exportData(f.user.id), before);
      assert.equal(
        reopened.dashboard(f.user.id).feedback[0].status,
        "reviewed",
      );
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
