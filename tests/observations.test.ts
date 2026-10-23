import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createObservations } from "../server/observations/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import type {
  InitialAssessment,
  InterviewAnswers,
} from "../src/system/contracts.ts";
function fixture() {
  mkdirSync("artifacts/observation-tests", { recursive: true });
  const path = `artifacts/observation-tests/${randomUUID()}.sqlite`,
    clock = () => new Date("2026-10-23T04:00:00Z");
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Observation test",
    password: "observation-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 0 },
  });
  const db = new DatabaseSync(path),
    observations = createObservations(db, { clock });
  return {
    path,
    clock,
    store,
    user,
    db,
    observations,
    close: () => {
      db.close();
      store.close();
    },
  };
}
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
const assessment = (score = 55): InitialAssessment => ({
  summary: "Fixture",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score, reason: "Test evidence" }]),
  ),
  talent: {
    name: "Test",
    description: "Test",
    attribute: "learning",
    strength: 55,
  },
  route: {
    title: "Learn",
    description: "Project",
    horizon: "Three months",
    steps: ["Learn", "Build"],
  },
});
const answers: InterviewAnswers = {
  scales: {},
  direction: "Learn",
  background: "Beginner",
  interests: "",
  constraints: "",
  availableMinutes: 30,
  sleepHours: 7,
};

test("partial self reports retain zero, unknown null, append semantics and same-time order", () => {
  const f = fixture();
  try {
    let r = f.store.dashboard(f.user.id);
    assert.equal(r.attributes.find((a) => a.key === "learning")!.score, 0);
    assert.equal(r.attributes.find((a) => a.key === "math")!.score, null);
    const count = () =>
      f.store.exportData(f.user.id).tables.observations.length;
    f.store.assess(f.user.id, {});
    assert.equal(count(), 1);
    f.store.assess(f.user.id, { learning: 100 });
    f.store.assess(f.user.id, { learning: 100 });
    r = f.store.dashboard(f.user.id);
    assert.equal(count(), 3);
    assert.deepEqual(
      [r.attributes[0].score, r.attributes[0].previous],
      [100, 100],
    );
    assert.ok(
      f.store
        .exportData(f.user.id)
        .tables.observations.every(
          (row) => (row as { source: string }).source === "self_report",
        ),
    );
    assert.deepEqual([r.stats.exp, r.stats.coins], [0, 0]);
  } finally {
    f.close();
  }
});
test("invalid internal scores, unknown attributes and unknown identity reject before any append", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    const invalid: Record<string, number>[] = [
      { learning: -1 },
      { learning: 101 },
      { learning: 1.5 },
      { learning: NaN },
      { learning: Infinity },
      { learning: 55, unknown: 20 },
    ];
    for (const values of invalid)
      assert.throws(() => f.store.assess(f.user.id, values), status(400));
    assert.throws(() => f.store.assess("missing", {}), status(401));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("multi-attribute writes roll back directly and while joined to a caller transaction", () => {
  const f = fixture();
  try {
    f.db.exec(
      "CREATE TRIGGER fail_observation BEFORE INSERT ON observations WHEN NEW.attribute='math' BEGIN SELECT RAISE(ABORT,'observation fault'); END",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.observations.selfReport(f.user.id, { learning: 45, math: 40 }),
      /observation fault/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("BEGIN IMMEDIATE");
    f.observations.selfReport(f.user.id, { learning: 60 });
    f.db.exec("ROLLBACK");
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("initial assessment and followup preserve sources, same-answer idempotency and no game rewards", () => {
  const f = fixture();
  try {
    f.store.system.saveAssessment(f.user.id, assessment());
    f.store.system.saveAssessment(f.user.id, assessment(80));
    f.store.system.saveRevision(f.user.id, answers, assessment(65));
    f.store.system.saveRevision(f.user.id, answers, assessment(90));
    const before = f.store.exportData(f.user.id).tables;
    const rows = before.observations as { source: string; score: number }[];
    assert.equal(rows.filter((r) => r.source === "ai_initial_v1").length, 11);
    assert.equal(rows.filter((r) => r.source === "ai_followup_v2").length, 11);
    assert.equal(before.assessment_revisions.length, 1);
    assert.deepEqual(
      [
        f.store.dashboard(f.user.id).attributes[0].score,
        f.store.dashboard(f.user.id).attributes[0].previous,
      ],
      [65, 55],
    );
    assert.deepEqual(
      [
        f.store.dashboard(f.user.id).stats.exp,
        f.store.dashboard(f.user.id).stats.coins,
      ],
      [0, 0],
    );
    const task = f.store.createTask(f.user.id, {
      title: "Action",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, task.id);
    assert.deepEqual(f.store.exportData(f.user.id).tables.observations, rows);
    const saved = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, saved);
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("failed AI observation append rolls back profile or revision and all prior dimensions", () => {
  for (const mode of ["initial", "followup"]) {
    const f = fixture();
    try {
      if (mode === "followup")
        f.store.system.saveAssessment(f.user.id, assessment());
      f.db.exec(
        "CREATE TRIGGER fail_ai_observation BEFORE INSERT ON observations WHEN NEW.attribute='math' BEGIN SELECT RAISE(ABORT,'ai observation fault'); END",
      );
      const before = f.store.exportData(f.user.id).tables;
      assert.throws(
        () =>
          mode === "initial"
            ? f.store.system.saveAssessment(f.user.id, assessment())
            : f.store.system.saveRevision(f.user.id, answers, assessment(65)),
        /ai observation fault/,
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    } finally {
      f.close();
    }
  }
});
test("invalid registration assessment rolls back user and default rewards without initializing", () => {
  const store = createStore(":memory:");
  try {
    assert.throws(
      () =>
        store.createUser({
          nickname: "Invalid",
          password: "registration-password",
          timezone: "UTC",
          attributes: { learning: 40, unknown: 30 },
        }),
      status(400),
    );
    assert.equal(store.initialized(), false);
    const user = store.createUser({
      nickname: "Valid",
      password: "registration-password",
      timezone: "UTC",
      attributes: {},
    });
    const data = store.exportData(user.id).tables;
    assert.equal(data.observations.length, 0);
    assert.equal(data.reward_items.length, 3);
  } finally {
    store.close();
  }
});

test("invalid model dimensions roll back assessment containers without granting experience", () => {
  const f = fixture();
  try {
    const bad = assessment();
    bad.attributes.math.score = 2.5;
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.system.saveAssessment(f.user.id, bad),
      status(400),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.store.system.saveAssessment(f.user.id, assessment());
    const initialized = f.store.exportData(f.user.id).tables;
    bad.attributes.math.score = 40;
    bad.attributes.unknown = { score: 50, reason: "Not a dimension" };
    assert.throws(
      () => f.store.system.saveRevision(f.user.id, answers, bad),
      status(400),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, initialized);
  } finally {
    f.close();
  }
});

test("HTTP self reports preserve auth/CSRF/validation, partial updates and export provenance", async () => {
  const { createApp } = await import("../server/app.ts");
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (body: unknown, headers: Record<string, string> = { Cookie }) =>
    fetch(base + "/attributes", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await post({ learning: 10 })).status, 403);
    for (let i = 0; i < 5; i++) {
      const task = f.store.createTask(f.user.id, {
        title: `Unlock ${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, task.id);
    }
    const before = f.store.exportData(f.user.id).tables;
    assert.equal((await post({ learning: 10 }, {})).status, 401);
    assert.equal(
      (
        await post(
          { learning: 10 },
          { Cookie, Origin: "https://foreign.invalid" },
        )
      ).status,
      403,
    );
    for (const values of [
      { learning: -1 },
      { learning: 101 },
      { learning: 0.5 },
      { unknown: 20 },
    ])
      assert.equal((await post(values)).status, 400);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal((await post({ learning: 100 })).status, 200);
    const data = f.store.dashboard(f.user.id);
    assert.deepEqual(
      [data.attributes[0].score, data.attributes[0].previous],
      [100, 0],
    );
    assert.equal(data.attributes.find((a) => a.key === "math")!.score, null);
    assert.equal(data.stats.exp, 300);
    const exported = await (
      await fetch(base + "/export", { headers: { Cookie } })
    ).json();
    assert.equal(exported.tables.observations.length, 2);
    assert.ok(
      exported.tables.observations.every(
        (row: { source: string }) => row.source === "self_report",
      ),
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});

test("unknown historical sources and fractional legacy scores survive reopening and later integer self reports", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "UPDATE observations SET source='legacy_external', score=12.5 WHERE user_id=?",
      )
      .run(f.user.id);
    const before = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.exportData(f.user.id).tables, before);
      assert.equal(reopened.dashboard(f.user.id).attributes[0].score, 12.5);
      reopened.assess(f.user.id, { learning: 30 });
      assert.equal(reopened.dashboard(f.user.id).attributes[0].previous, 12.5);
      assert.deepEqual(
        reopened.exportData(f.user.id).tables.observations[0],
        before.observations[0],
      );
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
