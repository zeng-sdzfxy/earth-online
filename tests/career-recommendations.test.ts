import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { CAREER_TEMPLATES } from "../server/careers/catalog.ts";
import { buildDirections } from "../server/careers/recommendation.ts";
import type { DirectionInput } from "../src/careers/recommendation-contracts.ts";
const input = (): DirectionInput => ({
  interests: ["technology", "nature"],
  activities: ["make"],
  targetKeys: [],
  weeklyMinutes: 25.5,
  constraints: "每周少量时间，先用手边材料",
  useSkills: false,
});
function fixture() {
  mkdirSync("artifacts/career-recommendations", { recursive: true });
  const path = `artifacts/career-recommendations/${randomUUID()}.sqlite`,
    store = createStore(path),
    user = store.createUser({
      nickname: "Directions test",
      password: "Directions-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  const read = () => store.careers.recommendations.read(user.id);
  const generate = (
    answers = input(),
    revision = read().revision,
    key: string = randomUUID(),
  ) =>
    store.careers.recommendations.generate(user.id, {
      revision,
      requestKey: key,
      consent: true,
      input: answers,
    });
  const decide = (
    reportId: string,
    candidateKey: string,
    decision = "rejected",
    revision = read().revision,
    key: string = randomUUID(),
  ) =>
    store.careers.recommendations.decide(user.id, {
      revision,
      requestKey: key,
      reportId,
      candidateKey,
      decision,
      reason: "本人选择",
    });
  return {
    path,
    store,
    user,
    db,
    read,
    generate,
    decide,
    close() {
      db.close();
      store.close();
    },
  };
}
test("directions explain evidence and allocate a shared fractional exploration budget", () => {
  const r = buildDirections(
    input(),
    CAREER_TEMPLATES,
    null,
    "2026-11-03T00:00:00Z",
    "report",
  );
  assert.deepEqual(
    r.candidates.map((c) => c.key),
    ["programmer", "engineer"],
  );
  assert.deepEqual(
    r.candidates.map((c) => c.minutes),
    [20, 5.5],
  );
  assert.equal(r.candidates[0].unknown.length, 2);
  assert.equal(r.candidates[0].met.length, 0);
  assert.equal(r.remainingMinutes, 0);
  assert.match(r.candidates[0].basis.join(" "), /技术/);
  assert.equal(r.generatedAt, "2026-11-03T00:00:00Z");
});
test("empty evidence and nature never imply medical interest; time unknown and zero remain distinct", () => {
  const a = input();
  assert.equal(
    buildDirections(
      { ...a, interests: [], activities: [] },
      CAREER_TEMPLATES,
      null,
      "now",
      "id",
    ).candidates.length,
    0,
  );
  assert.ok(
    !buildDirections(a, CAREER_TEMPLATES, null, "now", "id").candidates.some(
      (c) => c.key === "doctor",
    ),
  );
  assert.ok(
    buildDirections(
      { ...a, interests: ["health"], activities: ["learn"] },
      CAREER_TEMPLATES,
      null,
      "now",
      "id",
    ).candidates.some((c) => c.key === "doctor"),
  );
  for (const n of [0, null, 4.99]) {
    const r = buildDirections(
      { ...a, weeklyMinutes: n },
      CAREER_TEMPLATES,
      null,
      "now",
      "id",
    );
    assert.ok(r.candidates.every((c) => c.minutes === null));
    assert.equal(r.remainingMinutes, n);
  }
});
test("voluntary saves stay advisory, freeze source and leave all unrelated business data intact", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() =>
      f.store.careers.recommendations.generate(f.user.id, {
        revision: 0,
        requestKey: randomUUID(),
        consent: false,
        input: input(),
      }),
    );
    f.generate();
    const s = f.read();
    assert.equal(s.report!.methodVersion, "direction_v1");
    assert.deepEqual(f.store.careers.read(f.user.id).activeKeys, []);
    const report = structuredClone(s.report!);
    f.decide(report.id, "programmer");
    assert.equal(f.read().report!.candidates[0].decision, "rejected");
    assert.equal(f.read().report!.generatedAt, report.generatedAt);
    const after = f.store.exportData(f.user.id).tables;
    for (const name in before)
      if (name !== "career_versions")
        assert.deepEqual(after[name], before[name], name);
  } finally {
    f.close();
  }
});
test("replay, stale revisions and storage failure never partially append recommendations", () => {
  const f = fixture();
  try {
    const key = randomUUID();
    f.generate(input(), 0, key);
    f.generate(input(), 0, key);
    assert.equal(f.read().revision, 1);
    assert.throws(() => f.generate({ ...input(), weeklyMinutes: 0 }, 0, key));
    assert.throws(() => f.generate(input(), 0));
    const before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER directions_fault BEFORE INSERT ON career_versions BEGIN SELECT RAISE(ABORT,'direction fault'); END",
    );
    assert.throws(() => f.generate(), /direction fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("ordinary career edits preserve latest report and old report decisions cannot mutate a replacement", () => {
  const f = fixture();
  try {
    f.generate();
    const original = f.read().report!;
    const c = f.store.careers.read(f.user.id);
    f.store.careers.save(f.user.id, {
      revision: c.revision,
      requestKey: randomUUID(),
      activeKeys: ["teacher"],
      routes: c.routes.map((r) => r.definition),
    });
    assert.deepEqual(f.read().report, original);
    f.generate();
    assert.notEqual(f.read().report!.id, original.id);
    assert.throws(() => f.decide(original.id, "programmer"));
    assert.deepEqual(f.store.careers.read(f.user.id).activeKeys, ["teacher"]);
    assert.equal(
      f.read().history.filter((h) => h.kind === "generate").length,
      2,
    );
  } finally {
    f.close();
  }
});
test("read projection works while another connection owns a write transaction", () => {
  const f = fixture();
  try {
    f.generate();
    const before = f.read().report;
    f.db.exec("BEGIN IMMEDIATE");
    try {
      assert.deepEqual(f.read().report, before);
    } finally {
      f.db.exec("ROLLBACK");
    }
  } finally {
    f.close();
  }
});
test("skills are opt in, actual low self levels are gaps and source changes mark a frozen report stale", () => {
  const f = fixture();
  try {
    const routes = structuredClone(CAREER_TEMPLATES);
    routes[0].requirements[0].level = 3;
    const r = buildDirections(
      { ...input(), useSkills: true },
      routes,
      [
        { key: "computer", name: "计算机", level: 1 },
        { key: "python", name: "Python", level: 1 },
      ],
      "now",
      "id",
    );
    assert.equal(r.candidates[0].gaps.length, 1);
    assert.equal(r.candidates[0].met.length, 1);
    assert.equal(r.candidates[0].unknown.length, 0);
    f.generate({ ...input(), useSkills: true });
    const original = structuredClone(f.read().report!);
    const c = f.store.careers.read(f.user.id);
    const next = c.routes.map((r) => structuredClone(r.definition));
    next[0].requirements[0].skillKey = null;
    f.store.careers.save(f.user.id, {
      revision: c.revision,
      requestKey: randomUUID(),
      activeKeys: [],
      routes: next,
    });
    assert.equal(f.read().stale, true);
    assert.deepEqual(f.read().report, original);
    f.generate({ ...input(), useSkills: false });
    assert.equal(f.read().report!.snapshot.skills, null);
    assert.equal(f.read().report!.candidates[0].met.length, 0);
  } finally {
    f.close();
  }
});
test("recommendation and ordinary retries share a namespace without losing the latest report", () => {
  const f = fixture();
  try {
    const key = randomUUID();
    f.generate(input(), 0, key);
    const report = structuredClone(f.read().report!),
      c = f.store.careers.read(f.user.id),
      routes = c.routes.map((r) => r.definition);
    assert.throws(() =>
      f.store.careers.save(f.user.id, {
        revision: 0,
        requestKey: key,
        routes,
        activeKeys: [],
      }),
    );
    const ordinary = randomUUID();
    f.store.careers.save(f.user.id, {
      revision: c.revision,
      requestKey: ordinary,
      routes,
      activeKeys: ["programmer"],
    });
    f.store.careers.save(f.user.id, {
      revision: c.revision,
      requestKey: ordinary,
      routes,
      activeKeys: ["programmer"],
    });
    assert.deepEqual(f.read().report, report);
    assert.throws(() => f.generate(input(), f.read().revision, ordinary));
    const before = f.read().report!;
    const decision = randomUUID(),
      rev = f.read().revision;
    f.decide(before.id, "programmer", "saved", rev, decision);
    f.decide(before.id, "programmer", "saved", rev, decision);
    assert.equal(f.read().revision, rev + 1);
    assert.equal(f.read().report!.candidates[0].decision, "saved");
    f.decide(before.id, "programmer", "unreviewed");
    assert.equal(f.read().report!.candidates[0].decision, "unreviewed");
    const history = f.read().history;
    const originalVersion = history.find((h) => h.kind === "generate")!;
    assert.equal(
      f.store.careers.recommendations.read(f.user.id, originalVersion.revision)
        .report!.candidates[0].decision,
      "unreviewed",
    );
  } finally {
    f.close();
  }
});
test("encrypted restore and reopen preserve recommendation snapshots, decisions and original password without schema change", async () => {
  const { createBackup, restoreBackup } =
    await import("../server/recovery/service.ts");
  const f = fixture();
  try {
    f.generate();
    f.decide(f.read().report!.id, "programmer", "rejected");
    const before = f.store.exportData(f.user.id).tables,
      reopened = createStore(f.path);
    try {
      assert.equal(reopened.readiness().schemaVersion, 22);
      assert.deepEqual(reopened.exportData(f.user.id).tables, before);
    } finally {
      reopened.close();
    }
    const bundle = `artifacts/career-recommendations/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Directions-backup-2026");
    const restored = await restoreBackup(
        bundle,
        `artifacts/career-recommendations/restored-${randomUUID()}`,
        "Directions-backup-2026",
      ),
      store = createStore(restored.databasePath);
    try {
      assert.equal(store.authenticate("Directions-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, before);
      assert.equal(
        store.careers.recommendations.read(f.user.id).report!.candidates[0]
          .decision,
        "rejected",
      );
    } finally {
      store.close();
    }
  } finally {
    f.close();
  }
});
test("HTTP early directions preserve LV10 career editing gates, strict scope and no model calls", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture();
  let calls = 0;
  const server = createApp(f.store, {
    aiProvider: {
      status: () => ({
        configured: true,
        model: "test",
        region: "test",
        source: "test",
      }),
      chat: async () => {
        calls++;
        return "";
      },
      json: async () => {
        calls++;
        return {};
      },
    },
  }).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const addr = server.address();
  assert.ok(addr && typeof addr !== "string");
  const base = `http://127.0.0.1:${addr.port}/api/directions`,
    Cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const post = (body: unknown, extra: Record<string, string> = {}) =>
    fetch(base, {
      method: "POST",
      headers: { Cookie, "Content-Type": "application/json", ...extra },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await fetch(base, { headers: { Cookie } })).status, 200);
    assert.equal(
      (
        await fetch(base.replace("/directions", "/careers"), {
          headers: { Cookie },
        })
      ).status,
      403,
    );
    for (let i = 0; i < 75; i++) {
      const t = f.store.createTask(f.user.id, {
        title: `Isolated action ${i}`,
        type: "side",
        difficulty: "hard",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, t.id);
      f.store.archiveTask(f.user.id, t.id);
    }
    const r = await fetch(base, { headers: { Cookie } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const body = {
      revision: 0,
      requestKey: randomUUID(),
      consent: true,
      input: input(),
    };
    assert.equal(
      (await post(body, { Origin: "https://invalid.example" })).status,
      403,
    );
    for (const patch of [
      { interests: ["unknown"] },
      { activities: ["make", "make"] },
      { weeklyMinutes: -1 },
      { weeklyMinutes: 10081 },
      { targetKeys: ["nonexistent"] },
      { source: "ai" },
    ])
      assert.equal(
        (await post({ ...body, input: { ...body.input, ...patch } })).status,
        400,
      );
    assert.deepEqual(
      await Promise.all([post(body), post(body)]).then((a) =>
        a.map((r) => r.status),
      ),
      [200, 200],
    );
    assert.equal(f.read().revision, 1);
    assert.equal(
      (await fetch(base + "/0", { headers: { Cookie } })).status,
      400,
    );
    assert.equal(
      (await fetch(base + "/999", { headers: { Cookie } })).status,
      404,
    );
    assert.equal(calls, 0);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("custom route names do not infer interests, named targets retain unknowns and zero skill is an explicit gap", () => {
  const custom = {
    ...structuredClone(CAREER_TEMPLATES[0]),
    key: "custom_technology",
    origin: "custom" as const,
    name: "技术工程医生",
    requirements: [
      { key: "basic", name: "基础", level: 2, skillKey: "computer" },
    ],
  };
  const routes = [...CAREER_TEMPLATES, custom],
    a = input();
  assert.ok(
    !buildDirections(a, routes, null, "now", "id").candidates.some(
      (c) => c.key === custom.key,
    ),
  );
  const r = buildDirections(
    { ...a, targetKeys: [custom.key], useSkills: true },
    routes,
    [{ key: "computer", name: "计算机", level: 0 }],
    "now",
    "id",
  );
  const c = r.candidates.find((c) => c.key === custom.key)!;
  assert.match(c.basis[0], /本人/);
  assert.match(c.gaps[0], /0\/5/);
  assert.equal(c.unknown.length, 0);
});
test("decision rollback and generation limit preserve complete existing reports", () => {
  const f = fixture();
  try {
    f.generate();
    const report = f.read().report!,
      before = f.store.exportData(f.user.id).tables;
    f.db.exec(
      "CREATE TRIGGER decision_fault BEFORE INSERT ON career_versions BEGIN SELECT RAISE(ABORT,'decision fault'); END",
    );
    assert.throws(() => f.decide(report.id, "programmer"), /decision fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("DROP TRIGGER decision_fault");
    for (let i = 1; i < 50; i++) f.generate();
    assert.equal(
      f.read().history.filter((h) => h.kind === "generate").length,
      50,
    );
    assert.throws(() => f.generate(), /50/);
    assert.equal(
      f.read().history.filter((h) => h.kind === "generate").length,
      50,
    );
  } finally {
    f.close();
  }
});
