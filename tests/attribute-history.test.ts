import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createStore } from "../server/store.ts";
import { createAttributeHistory } from "../server/observations/history.ts";

function fixture() {
  mkdirSync("artifacts/attribute-history", { recursive: true });
  const path = `artifacts/attribute-history/${randomUUID()}.sqlite`;
  const clock = () => new Date("2026-11-02T04:00:00Z");
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "History",
    password: "history-test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const db = new DatabaseSync(path);
  const history = createAttributeHistory(db, {
    clock,
    requireUser: store.getUser,
  });
  const add = (score: number, source: string, at: string, key = "learning") => {
    const id = randomUUID();
    db.prepare(
      "INSERT INTO observations(id,user_id,attribute,score,source,created_at) VALUES(?,?,?,?,?,?)",
    ).run(id, user.id, key, score, source, at);
    return id;
  };
  return {
    store,
    user,
    db,
    path,
    history,
    add,
    close() {
      db.close();
      store.close();
    },
  };
}
test("history retains zero, missing dimensions, legacy fractions and unknown sources without any writes", () => {
  const f = fixture();
  try {
    f.add(0, "self_report", "2026-11-01T00:00:00Z");
    f.add(12.5, "legacy_external", "2026-11-01T01:00:00Z");
    const before = f.store.exportData(f.user.id).tables;
    const result = f.history.read(f.user.id, {
      attribute: "learning",
      window: "all",
    });
    assert.equal(result.records[0].score, 0);
    assert.equal(result.records[1].score, 12.5);
    assert.equal(result.records[1].comparable, false);
    assert.equal(result.records[1].source, "legacy_external");
    assert.equal(result.records[0].observedAt, null);
    assert.equal(result.records[0].method, "self_report");
    assert.equal(
      f.history.read(f.user.id, { attribute: "math", window: "all" }).records
        .length,
      0,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(f.store.readiness().schemaVersion, 22);
  } finally {
    f.close();
  }
});
test("history windows use inclusive local dates, a cutoff, stable same-time order and retain invalid dates only in all", () => {
  const f = fixture();
  try {
    f.add(1, "self_report", "2026-10-26T15:59:59Z");
    const start = f.add(2, "self_report", "2026-10-26T16:00:00Z");
    f.add(3, "self_report", "2026-11-02T04:00:00.000Z");
    f.add(4, "self_report", "2026-11-02T04:00:00.000Z");
    f.add(5, "self_report", "2026-11-02T04:00:00.001Z");
    f.add(6, "self_report", "invalid-old-time");
    const r = f.history.read(f.user.id, { attribute: "learning", window: "7" });
    assert.equal(r.start, "2026-10-27");
    assert.equal(r.end, "2026-11-02");
    assert.deepEqual(
      r.records.map((x) => x.score),
      [2, 3, 4],
    );
    assert.equal(r.records[0].id, start);
    const all = f.history.read(f.user.id, {
      attribute: "learning",
      window: "all",
    });
    assert.equal(all.records.length, 5);
    assert.equal(all.records.at(-1)!.comparable, false);
    for (const [window, days] of [
      ["30", 30],
      ["90", 90],
    ] as const) {
      const result = f.history.read(f.user.id, {
        attribute: "learning",
        window,
      });
      assert.equal(
        (Date.parse(result.end) - Date.parse(result.start!)) / 86400000,
        days - 1,
      );
    }
  } finally {
    f.close();
  }
});
test("AI and legacy methods never become comparable self reports; assessment reasons remain independent archives", () => {
  const f = fixture();
  try {
    f.add(40, "self_report", "2026-10-30T00:00:00Z");
    f.add(50, "ai_initial_v1", "2026-10-31T00:00:00Z");
    f.add(60, "ai_followup_v2", "2026-11-01T00:00:00Z");
    f.add(65, "ai_followup_v2", "2026-11-01T01:00:00Z");
    f.add(12.5, "self_report", "2026-11-01T02:00:00Z");
    const assessment = JSON.stringify({
      attributes: { learning: { score: 50, reason: "原始理由" } },
    });
    f.db
      .prepare(
        "INSERT INTO system_profiles(user_id,assessment_json,answers_json,updated_at) VALUES(?,?,?,?)",
      )
      .run(
        f.user.id,
        assessment,
        '{"background":"原始问卷"}',
        "2026-11-02T00:00:00Z",
      );
    f.db
      .prepare("INSERT INTO assessment_revisions VALUES(?,?,?,?,?,?)")
      .run(
        randomUUID(),
        f.user.id,
        "{}",
        assessment,
        "unique",
        "2026-11-01T00:00:00Z",
      );
    const r = f.history.read(f.user.id, {
      attribute: "learning",
      window: "all",
    });
    assert.deepEqual(
      r.records.map((x) => x.comparable),
      [true, false, false, false, false],
    );
    assert.deepEqual(
      r.records.map((x) => x.method),
      [
        "self_report",
        "ai_initial_v1",
        "ai_followup_v2",
        "ai_followup_v2",
        "legacy",
      ],
    );
    assert.equal(r.archives.length, 2);
    assert.equal(r.archives[0].savedAt, null);
    assert.equal(r.archives[0].reason, "原始理由");
    assert.equal(r.archives[0].linkedObservationId, null);
    assert.equal(r.archives[1].savedAt, "2026-11-01T00:00:00Z");
    f.db
      .prepare(
        "UPDATE system_profiles SET assessment_json='broken' WHERE user_id=?",
      )
      .run(f.user.id);
    assert.ok(
      f.history.read(f.user.id, { attribute: "learning", window: "all" })
        .archives[0].error,
    );
  } finally {
    f.close();
  }
});
test("history validates identity, attribute and window, survives reopen and never expands AI inputs", () => {
  const f = fixture();
  try {
    assert.throws(() =>
      f.history.read("missing", { attribute: "learning", window: "all" }),
    );
    for (const input of [
      { attribute: "unknown", window: "all" },
      { attribute: "learning", window: "8" },
    ])
      assert.throws(() => f.history.read(f.user.id, input));
    f.add(0, "self_report", "2026-11-01T00:00:00Z");
    const db2 = new DatabaseSync(f.path);
    try {
      assert.deepEqual(
        createAttributeHistory(db2, {
          clock: () => new Date("2026-11-02T04:00:00Z"),
          requireUser: f.store.getUser,
        }).read(f.user.id, { attribute: "learning", window: "all" }),
        f.history.read(f.user.id, { attribute: "learning", window: "all" }),
      );
    } finally {
      db2.close();
    }
  } finally {
    f.close();
  }
});
test("HTTP history requires authentication and growth level, validates queries and is read-only", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/attributes/history`;
  const Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  try {
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await fetch(base, { headers: { Cookie } })).status, 403);
    for (let i = 0; i < 6; i++) {
      const t = f.store.createTask(f.user.id, {
        title: `unlock ${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, t.id);
    }
    const before = f.store.exportData(f.user.id).tables;
    for (const query of ["?attribute=nope", "?window=1", "?window=7&window=30"])
      assert.equal(
        (await fetch(base + query, { headers: { Cookie } })).status,
        400,
      );
    const response = await fetch(base + "?attribute=math&window=90", {
      headers: { Cookie },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual((await response.json()).records, []);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});

test("noncanonical ISO offsets sort by instant while equal instants preserve original insertion order", () => {
  const f = fixture();
  try {
    f.add(40, "self_report", "2026-11-01T06:00:00+08:00");
    f.add(50, "self_report", "2026-10-31T23:00:00Z");
    f.add(60, "self_report", "2026-11-01T07:00:00+08:00");
    assert.deepEqual(
      f.history
        .read(f.user.id, { attribute: "learning", window: "all" })
        .records.map((r) => r.score),
      [40, 50, 60],
    );
  } finally {
    f.close();
  }
});
test("window local dates remain correct across daylight saving changes", () => {
  const f = fixture();
  try {
    f.db
      .prepare("UPDATE users SET timezone='America/New_York' WHERE id=?")
      .run(f.user.id);
    f.add(1, "self_report", "2026-10-27T03:59:59Z");
    f.add(2, "self_report", "2026-10-27T04:00:00Z");
    f.add(3, "self_report", "2026-11-02T04:00:00Z");
    const r = f.history.read(f.user.id, { attribute: "learning", window: "7" });
    assert.equal(r.end, "2026-11-01");
    assert.equal(r.start, "2026-10-26");
    assert.deepEqual(
      r.records.map((x) => x.localDate),
      ["2026-10-26", "2026-10-27", "2026-11-01"],
    );
  } finally {
    f.close();
  }
});

test("history observations and archives use the same read snapshot during another connection's committed assessment", () => {
  const f = fixture();
  try {
    f.add(20, "self_report", "2026-11-01T00:00:00Z");
    const before = f.history.read(f.user.id, {
      attribute: "learning",
      window: "all",
    });
    const prepare = f.db.prepare.bind(f.db);
    let injected = false;
    f.db.prepare = (sql) => {
      const statement = prepare(sql);
      if (
        sql.startsWith("SELECT id,score,source,created_at FROM observations")
      ) {
        const all = statement.all.bind(statement);
        statement.all = ((...args: unknown[]) => {
          const rows = Reflect.apply(all, statement, args) as ReturnType<
            typeof statement.all
          >;
          if (!injected) {
            injected = true;
            const assessment = JSON.stringify({
              attributes: { learning: { score: 70, reason: "new archive" } },
            });
            const writer = new DatabaseSync(f.path);
            try {
              writer.exec("BEGIN IMMEDIATE");
              writer
                .prepare("INSERT INTO observations VALUES(?,?,?,?,?,?)")
                .run(
                  randomUUID(),
                  f.user.id,
                  "learning",
                  70,
                  "ai_followup_v2",
                  "2026-11-02T00:00:00Z",
                );
              writer
                .prepare("INSERT INTO assessment_revisions VALUES(?,?,?,?,?,?)")
                .run(
                  randomUUID(),
                  f.user.id,
                  "{}",
                  assessment,
                  "snapshot-test",
                  "2026-11-02T00:00:00Z",
                );
              writer.exec("COMMIT");
            } finally {
              writer.close();
            }
          }
          return rows;
        }) as typeof statement.all;
      }
      return statement;
    };
    assert.deepEqual(
      f.history.read(f.user.id, { attribute: "learning", window: "all" }),
      before,
    );
    const after = f.history.read(f.user.id, {
      attribute: "learning",
      window: "all",
    });
    assert.equal(after.records.length, 2);
    assert.equal(after.archives.length, 1);
  } finally {
    f.close();
  }
});
