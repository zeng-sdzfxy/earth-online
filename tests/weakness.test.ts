import { test } from "node:test";

test("changed reality constraints invalidate a concrete pending candidate", async () => {
  const f = fixture();
  try {
    const s = await f.service.scan(f.user.id, {
        days: 30,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      p = await f.service.prepare(f.user.id, {
        scanId: s.id,
        findingId: "finding-1",
        revision: 0,
        requestKey: randomUUID(),
      });
    const answers = f.store.system.profile(f.user.id).answers!;
    f.store.system.saveAnswers(f.user.id, {
      ...answers,
      constraints: "New reality constraint",
    });
    assert.throws(() => f.service.approve(f.user.id, p.id, 1), /变化/);
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
  } finally {
    f.store.close();
  }
});

test("empty or oversized windows do not call the model or silently truncate evidence", async () => {
  const empty = fixture(false);
  try {
    await assert.rejects(
      empty.service.scan(empty.user.id, {
        days: 7,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      /暂无/,
    );
    assert.equal(empty.calls(), 0);
  } finally {
    empty.store.close();
  }
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    const insert = db.prepare(
      "INSERT INTO tasks(id,user_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,minutes) VALUES(?,?,?,'daily','easy','learning',20,0,'2026-10-24T00:00:00.000Z','system','2026-10-24',5)",
    );
    db.exec("BEGIN");
    for (let i = 0; i < 501; i++)
      insert.run(randomUUID(), f.user.id, `Synthetic ${i}`);
    db.exec("COMMIT");
    await assert.rejects(
      f.service.scan(f.user.id, {
        days: 7,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      /记录过多/,
    );
    assert.equal(f.calls(), 0);
    assert.equal(f.store.weaknesses.list(f.user.id).length, 0);
  } finally {
    db.close();
    f.store.close();
  }
});
test("bad candidate budgets and duplicate titles leave feedback unaccepted and can be retried", async () => {
  const f = fixture();
  try {
    const s = await f.service.scan(f.user.id, {
        days: 30,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      body = {
        scanId: s.id,
        findingId: "finding-1",
        revision: 0,
        requestKey: randomUUID(),
      },
      draft = {
        title: "A small action",
        attribute: "learning",
        difficulty: "easy",
        minutes: 10,
        rationale: "Limited scope",
      };
    for (const tasks of [[{ ...draft, minutes: 120 }], [draft, draft]]) {
      f.provider.json = async () => ({ tasks });
      await assert.rejects(f.service.prepare(f.user.id, body), /计划限制/);
      assert.equal(
        f.store.weaknesses.detail(f.user.id, s.id).feedback.length,
        0,
      );
      assert.equal(
        f.store.weaknesses.detail(f.user.id, s.id).proposals.length,
        0,
      );
    }
    f.provider.json = async () => ({ tasks: [draft] });
    assert.equal((await f.service.prepare(f.user.id, body)).status, "pending");
  } finally {
    f.store.close();
  }
});
test("daily scan and candidate limits preserve cached retries and prevent additional model calls", async () => {
  const f = fixture();
  try {
    const body = {
        days: 30,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      },
      first = await f.service.scan(f.user.id, body);
    for (let i = 1; i < 5; i++)
      await f.service.scan(f.user.id, { ...body, requestKey: randomUUID() });
    let count = f.calls();
    await assert.rejects(
      f.service.scan(f.user.id, { ...body, requestKey: randomUUID() }),
      /5次/,
    );
    assert.deepEqual(await f.service.scan(f.user.id, body), first);
    assert.equal(f.calls(), count);
    for (let i = 0; i < 5; i++) {
      const p = await f.service.prepare(f.user.id, {
        scanId: first.id,
        findingId: "finding-1",
        revision: i,
        requestKey: randomUUID(),
      });
      f.service.rejectProposal(f.user.id, p.id, 1);
    }
    count = f.calls();
    await assert.rejects(
      f.service.prepare(f.user.id, {
        scanId: first.id,
        findingId: "finding-1",
        revision: 5,
        requestKey: randomUUID(),
      }),
      /5个/,
    );
    assert.equal(f.calls(), count);
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
  } finally {
    f.store.close();
  }
});
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { WeaknessService } from "../server/weakness/service.ts";
import { SystemService } from "../server/system/service.ts";
import type { AIProvider } from "../server/system/bailian.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import { createApp } from "../server/app.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";

test("window snapshot respects local boundaries, reversals, canceled schedules and self-report provenance", () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    const make = (title: string) =>
      f.store.createTask(f.user.id, {
        title,
        type: "side",
        difficulty: "easy",
        attribute: "learning",
      });
    const old = make("outside"),
      inside = make("inside"),
      past = make("past"),
      canceled = make("canceled"),
      done = make("done"),
      today = make("today");
    db.prepare("UPDATE tasks SET created_at=? WHERE id=?").run(
      "2026-10-17T15:59:59.000Z",
      old.id,
    );
    db.prepare("UPDATE tasks SET created_at=? WHERE id=?").run(
      "2026-10-17T16:00:00.000Z",
      inside.id,
    );
    for (const id of [past.id, canceled.id, done.id])
      db.prepare(
        "UPDATE tasks SET origin='system',scheduled_date='2026-10-23',archived=? WHERE id=?",
      ).run(id === past.id ? 0 : 1, id);
    db.prepare(
      "UPDATE tasks SET origin='system',scheduled_date='2026-10-24' WHERE id=?",
    ).run(today.id);
    db.prepare(
      "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
    ).run(
      randomUUID(),
      f.user.id,
      done.id,
      "2026-10-23",
      "2026-10-23",
      "2026-10-23T04:00:00.000Z",
    );
    const reversed = make("reversed");
    f.store.completeTask(f.user.id, reversed.id);
    f.store.undoTask(f.user.id, reversed.id);
    const source = f.store.weaknesses.capture(f.user.id, 7, false, []);
    assert.equal(source.start, "2026-10-18");
    assert.ok(!source.evidence.some((e) => e.id === `task:${old.id}`));
    assert.ok(source.evidence.some((e) => e.id === `task:${inside.id}`));
    assert.equal(source.facts.validCompletions, 1);
    assert.equal(source.facts.eligiblePastScheduled, 2);
    assert.equal(source.facts.completedPastScheduled, 1);
    assert.equal(source.facts.uncompletedPastScheduled, 1);
    assert.equal(source.facts.selfReports, 1);
    assert.ok(
      !source.evidence.some(
        (e) => e.description === "reversed" && e.kind === "completion",
      ),
    );
  } finally {
    db.close();
    f.store.close();
  }
});
test("approval rollback keeps candidate pending and is safe to retry after publication fault", async () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    const scan = await f.service.scan(f.user.id, {
        days: 30,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      p = await f.service.prepare(f.user.id, {
        scanId: scan.id,
        findingId: "finding-1",
        revision: 0,
        requestKey: randomUUID(),
      });
    db.exec(
      "CREATE TABLE test_weakness_fault(active INTEGER); INSERT INTO test_weakness_fault VALUES(1); CREATE TRIGGER weakness_decide_fault BEFORE UPDATE ON weakness_proposals WHEN NEW.status='approved' AND (SELECT active FROM test_weakness_fault)=1 BEGIN SELECT RAISE(ABORT,'synthetic proposal fault'); END;",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.service.approve(f.user.id, p.id, 1));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(
      f.store.weaknesses.proposal(f.user.id, p.id).status,
      "pending",
    );
    db.exec("UPDATE test_weakness_fault SET active=0");
    assert.equal(f.service.approve(f.user.id, p.id, 1).status, "approved");
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 1);
  } finally {
    db.close();
    f.store.close();
  }
});
test("memory expiry and day changes invalidate pending adjustments without changing tasks", async () => {
  const f = fixture();
  try {
    const m = f.store.memories.add(f.user.id, {
      content: "Temporary constraint",
    });
    f.store.memories.update(f.user.id, m.id, {
      revision: 1,
      action: "confirm",
      purposes: ["weakness"],
      expiresAt: "2026-10-25T00:00:00Z",
    });
    const s = await f.service.scan(f.user.id, {
        days: 7,
        useMemory: true,
        consent: true,
        requestKey: randomUUID(),
      }),
      p = await f.service.prepare(f.user.id, {
        scanId: s.id,
        findingId: "finding-1",
        revision: 0,
        requestKey: randomUUID(),
      });
    f.advance();
    assert.throws(() => f.service.approve(f.user.id, p.id, 1), /授权|有效期/);
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
  } finally {
    f.store.close();
  }
});
test("concurrent generation and changed feedback reject late candidates and release failure locks", async () => {
  const f = fixture();
  let release!: () => void;
  try {
    const s = await f.service.scan(f.user.id, {
      days: 30,
      useMemory: false,
      consent: true,
      requestKey: randomUUID(),
    });
    f.provider.json = async () => {
      await new Promise<void>((r) => (release = r));
      return {
        tasks: [
          {
            title: "Late action",
            attribute: "learning",
            difficulty: "easy",
            minutes: 10,
            rationale: "Small",
          },
        ],
      };
    };
    const pending = f.service.prepare(f.user.id, {
      scanId: s.id,
      findingId: "finding-1",
      revision: 0,
      requestKey: randomUUID(),
    });
    await assert.rejects(
      f.service.scan(f.user.id, {
        days: 7,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      /正在/,
    );
    f.service.rejectFinding(f.user.id, s.id, "finding-1", 0);
    release();
    await assert.rejects(pending, /状态/);
    assert.equal(
      f.store.weaknesses.detail(f.user.id, s.id).proposals.length,
      0,
    );
  } finally {
    f.store.close();
  }
});
test("HTTP scans enforce authentication, LV3, consent, same origin and feedback revisions", async () => {
  const f = fixture(),
    audit: unknown[] = [];
  const server = createApp(f.store, {
    aiProvider: f.provider,
    audit: (e) => audit.push(e),
  }).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`,
    request = (
      path: string,
      body?: unknown,
      headers: Record<string, string> = {},
    ) =>
      fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/json",
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
  try {
    assert.equal((await fetch(base + "/weaknesses")).status, 401);
    const body = {
      days: 30,
      useMemory: false,
      consent: true,
      requestKey: randomUUID(),
    };
    assert.equal(
      (
        await request("/weaknesses/scan", body, {
          Origin: "https://other.invalid",
        })
      ).status,
      403,
    );
    assert.equal(
      (await request("/weaknesses/scan", { ...body, consent: false })).status,
      400,
    );
    const scan = await (await request("/weaknesses/scan", body)).json();
    assert.ok(scan.id);
    assert.equal((await request(`/weaknesses/${randomUUID()}`)).status, 404);
    assert.equal(
      (
        await request(`/weaknesses/${scan.id}/findings/finding-1/reject`, {
          revision: 0,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await request(`/weaknesses/${scan.id}/findings/finding-1/reject`, {
          revision: 0,
        })
      ).status,
      409,
    );
    const exportData = await (await request("/export")).json();
    assert.equal(exportData.tables.weakness_scans.length, 1);
    assert.ok(!JSON.stringify(audit).includes("Limited observations"));
    const db = new DatabaseSync(f.path);
    db.exec("UPDATE ledger SET exp=0 WHERE source='fixture:level3'");
    db.close();
    assert.equal((await request("/weaknesses")).status, 403);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    f.store.close();
  }
});
test("scan evidence, pending consent and permanent memory survive restart and encrypted restore", async () => {
  const f = fixture(),
    m = f.store.memories.add(f.user.id, { content: "Permanent limit" });
  f.store.memories.update(f.user.id, m.id, {
    revision: 1,
    action: "confirm",
    purposes: ["weakness"],
    expiresAt: null,
  });
  const s = await f.service.scan(f.user.id, {
    days: 90,
    useMemory: true,
    consent: true,
    requestKey: randomUUID(),
  });
  await f.service.prepare(f.user.id, {
    scanId: s.id,
    findingId: "finding-1",
    revision: 0,
    requestKey: randomUUID(),
  });
  const expected = f.store.weaknesses.detail(f.user.id, s.id);
  f.store.close();
  const reopened = createStore(f.path, () => new Date("2026-10-24T04:00:00Z"));
  try {
    assert.deepEqual(reopened.weaknesses.detail(f.user.id, s.id), expected);
    const bundle = f.path + ".eobackup";
    assert.equal(
      (await createBackup(f.path, bundle, "isolated-backup-password"))
        .schemaVersion,
      23,
    );
    const result = await restoreBackup(
        bundle,
        f.path + "-restored",
        "isolated-backup-password",
      ),
      restored = createStore(
        result.databasePath,
        () => new Date("2026-10-24T04:00:00Z"),
      );
    try {
      assert.deepEqual(restored.weaknesses.detail(f.user.id, s.id), expected);
      assert.equal(restored.memories.list(f.user.id)[0].expires_at, null);
      assert.equal(restored.authenticate("isolated-password")?.id, f.user.id);
    } finally {
      restored.close();
    }
  } finally {
    reopened.close();
  }
});
function fixture(withObservation = true) {
  let now = new Date("2026-10-24T04:00:00Z");
  const dir = `artifacts/a005/test-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const path = dir + "/source.sqlite",
    store = createStore(path, () => now),
    user = store.createUser({
      nickname: "scan-test",
      password: "isolated-password",
      timezone: "Asia/Shanghai",
      attributes: withObservation ? { learning: 40 } : {},
    });
  const db = new DatabaseSync(path);
  db.prepare(
    "INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES(?,?,?,300,0,?,?)",
  ).run(
    randomUUID(),
    user.id,
    "fixture:level3",
    "2026-10-24",
    now.toISOString(),
  );
  db.close();
  store.system.saveAnswers(user.id, {
    scales: {},
    direction: "Study",
    background: "Beginner",
    interests: "",
    constraints: "Limited time",
    availableMinutes: 30,
    sleepHours: 8,
  });
  store.system.saveAssessment(user.id, {
    summary: "Synthetic",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "Synthetic" }]),
    ),
    talent: {
      name: "Synthetic",
      description: "Synthetic",
      attribute: "learning",
      strength: 60,
    },
    route: {
      title: "Learn steadily",
      description: "Small steps",
      horizon: "Three months",
      steps: ["Study", "Practice"],
    },
  });
  const contexts: any[] = [];
  let calls = 0;
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    chat: async () => "",
    json: async (i, c) => {
      calls++;
      contexts.push(c);
      if (i.includes("tasks"))
        return {
          tasks: [
            {
              title: "Small revised action",
              attribute: "learning",
              difficulty: "easy",
              minutes: 10,
              rationale: "Keep scope small",
            },
          ],
        };
      const snapshot = (c as any).snapshot;
      return {
        summary: "Limited observations",
        limitations: ["Planned minutes are not measured time"],
        findings: [
          {
            id: "finding-1",
            title: "Try smaller scope",
            observation: "A hypothesis about the provided records",
            refs: [snapshot.evidence[0].id],
            alternatives: ["Other priorities may explain this"],
            suggestion: "Try one small action",
          },
        ],
      };
    },
  };
  const system = new SystemService(store, provider, () => 60);
  system.awaken(user.id);
  system.approveRoute(user.id);
  return {
    store,
    user,
    path,
    provider,
    contexts,
    calls: () => calls,
    service: new WeaknessService(store, provider),
    advance: () => {
      now = new Date(now.getTime() + 86400000);
    },
  };
}
test("scan requires consent, uses scoped evidence, preserves history and idempotently retries", async () => {
  const f = fixture();
  try {
    const input = {
      days: 30,
      useMemory: false,
      consent: true,
      requestKey: randomUUID(),
    };
    await assert.rejects(
      f.service.scan(f.user.id, { ...input, consent: false }),
    );
    assert.equal(f.calls(), 0);
    const before = f.store.exportData(f.user.id).tables;
    const report = await f.service.scan(f.user.id, input);
    assert.equal(report.snapshot.days, 30);
    assert.ok(
      report.snapshot.evidence.every((e: any) => !e.id.startsWith("memory:")),
    );
    assert.deepEqual(await f.service.scan(f.user.id, input), report);
    assert.equal(f.calls(), 1);
    await assert.rejects(
      f.service.scan(f.user.id, { ...input, days: 7 }),
      /请求标识/,
    );
    const after = f.store.exportData(f.user.id).tables;
    for (const key of Object.keys(before).filter(
      (k) => !k.startsWith("weakness_"),
    ))
      assert.deepEqual(after[key], before[key]);
  } finally {
    f.store.close();
  }
});
test("suggestion creates a reviewable candidate, approval is atomic and repeats only once", async () => {
  const f = fixture();
  try {
    const report = await f.service.scan(f.user.id, {
        days: 30,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      before = f.store.dashboard(f.user.id);
    const proposal = await f.service.prepare(f.user.id, {
      scanId: report.id,
      findingId: "finding-1",
      revision: 0,
      requestKey: randomUUID(),
    });
    assert.equal(proposal.status, "pending");
    assert.equal(
      f.store.dashboard(f.user.id).tasks.length,
      before.tasks.length,
    );
    const approved = f.service.approve(f.user.id, proposal.id, 1);
    assert.equal(approved.status, "approved");
    const tasks = f.store.dashboard(f.user.id).tasks;
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].title, "Small revised action");
    assert.equal(
      f.service.approve(f.user.id, proposal.id, 1).status,
      "approved",
    );
    assert.deepEqual(f.store.dashboard(f.user.id).tasks, tasks);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, before.stats.exp);
    const fields = (goals: typeof before.goals) =>
      goals.map(({ total: _total, done: _done, ...goal }) => goal);
    assert.deepEqual(
      fields(f.store.dashboard(f.user.id).goals),
      fields(before.goals),
    );
  } finally {
    f.store.close();
  }
});
test("weakness memory needs its own purpose and withdrawal blocks pending proposals", async () => {
  const f = fixture();
  try {
    const memory = f.store.memories.add(f.user.id, {
      content: "Private preference",
      kind: "inference",
    });
    let current = f.store.memories.update(f.user.id, memory.id, {
      revision: 1,
      action: "confirm",
      purposes: ["dialogue"],
      expiresAt: null,
    });
    const report = await f.service.scan(f.user.id, {
      days: 30,
      useMemory: true,
      consent: true,
      requestKey: randomUUID(),
    });
    assert.ok(!JSON.stringify(f.contexts[0]).includes("Private preference"));
    current = f.store.memories.update(f.user.id, memory.id, {
      revision: current.revision,
      action: "confirm",
      purposes: ["weakness"],
      expiresAt: null,
    });
    const next = await f.service.scan(f.user.id, {
      days: 30,
      useMemory: true,
      consent: true,
      requestKey: randomUUID(),
    });
    assert.ok(
      next.snapshot.evidence.some((e: any) => e.id === `memory:${memory.id}`),
    );
    const proposal = await f.service.prepare(f.user.id, {
      scanId: next.id,
      findingId: "finding-1",
      revision: 0,
      requestKey: randomUUID(),
    });
    f.store.memories.remove(f.user.id, memory.id, current.revision);
    assert.throws(
      () => f.service.approve(f.user.id, proposal.id, 1),
      /授权|有效期/,
    );
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
    assert.ok(report.id !== next.id);
  } finally {
    f.store.close();
  }
});
test("stale task state and malformed evidence do not apply or save partial results", async () => {
  const f = fixture();
  try {
    const report = await f.service.scan(f.user.id, {
        days: 7,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      proposal = await f.service.prepare(f.user.id, {
        scanId: report.id,
        findingId: "finding-1",
        revision: 0,
        requestKey: randomUUID(),
      });
    f.store.createTask(f.user.id, {
      title: "Another real action",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    assert.throws(
      () => f.service.approve(f.user.id, proposal.id, 1),
      /今日|变化/,
    );
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 1);
    f.provider.json = async () => ({
      summary: "Invalid",
      limitations: ["Unknown"],
      findings: [
        {
          id: "finding-1",
          title: "Unsupported",
          observation: "Unknown",
          refs: ["invented"],
          alternatives: ["Unknown"],
          suggestion: "Unknown",
        },
      ],
    });
    await assert.rejects(
      f.service.scan(f.user.id, {
        days: 7,
        useMemory: false,
        consent: true,
        requestKey: randomUUID(),
      }),
      /证据/,
    );
    assert.equal(f.store.weaknesses.list(f.user.id).length, 1);
  } finally {
    f.store.close();
  }
});
