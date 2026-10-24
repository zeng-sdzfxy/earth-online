import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
import { GrowthReportService } from "../server/growth-report/service.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
function fixture() {
  const dir = "artifacts/phase2/test-" + randomUUID();
  mkdirSync(dir, { recursive: true });
  let now = new Date("2026-10-24T00:10:00Z");
  const path = dir + "/source.sqlite",
    clock = () => now,
    store = createStore(path, clock),
    user = store.createUser({
      nickname: "isolated",
      password: "original-password",
      timezone: "America/Los_Angeles",
      attributes: { learning: 0 },
    });
  for (let i = 0; i < 11; i++) {
    const t = store.createTask(user.id, {
      title: "task " + i,
      type: "side",
      attribute: "learning",
      difficulty: "normal",
    });
    store.completeTask(user.id, t.id);
  }
  return {
    store,
    user,
    dir,
    path,
    clock,
    setNow: (v: string) => (now = new Date(v)),
  };
}
const provider = {
  status: () => ({
    configured: true,
    region: "test",
    model: "mock",
    source: "test",
  }),
  chat: async () => "reply",
  json: async (_i: string, c: any) =>
    c.snapshot
      ? {
          summary: "待核实解读",
          observations: [
            { text: "有完成记录", refs: [c.snapshot.evidence[0].id] },
          ],
          nextSteps: ["核对下一步"],
          limitations: ["不代表能力测量"],
        }
      : { candidates: [] },
};
test("archive and report snapshots survive encrypted restore with original password and permanent memory", async () => {
  const f = fixture();
  let closed = false;
  try {
    f.store.system.message(f.user.id, "user", "archived original");
    f.store.conversations.archive(f.user.id, {
      revision: 1,
      requestKey: randomUUID(),
    });
    f.store.conversations.change(f.user.id, {
      revision: 2,
      personality: "rational",
    });
    f.store.system.message(f.user.id, "system", "current original", "ai");
    const m = f.store.memories.add(f.user.id, {
      content: "permanent",
      kind: "manual",
      sensitive: false,
    });
    f.store.memories.update(f.user.id, m.id, {
      action: "confirm",
      revision: m.revision,
      purposes: ["dialogue"],
      expiresAt: null,
    });
    const report = await new GrowthReportService(f.store, provider).generate(
      f.user.id,
      { days: 7, consent: true, requestKey: randomUUID() },
    );
    const expected = f.store.exportData(f.user.id);
    const bundle = f.dir + "/backup.eobackup";
    await createBackup(f.path, bundle, "isolated-backup-password");
    f.store.close();
    closed = true;
    const result = await restoreBackup(
      bundle,
      f.dir + "/restored",
      "isolated-backup-password",
    );
    const restored = createStore(result.databasePath, f.clock);
    try {
      assert.ok(restored.authenticate("original-password"));
      assert.deepEqual(restored.exportData(f.user.id), expected);
      assert.equal(
        restored.conversations.history(f.user.id, 0).items[0].content,
        "archived original",
      );
      assert.deepEqual(
        restored.growthReports.detail(f.user.id, report.id),
        report,
      );
      assert.equal(restored.memories.list(f.user.id)[0].expires_at, null);
    } finally {
      restored.close();
    }
  } finally {
    if (!closed) f.store.close();
  }
});
test("saved facts remain immutable after reversal and UTC/local calendar boundary is explicit", async () => {
  const f = fixture();
  try {
    const service = new GrowthReportService(f.store, provider);
    const first = await service.generate(f.user.id, {
      days: 1,
      consent: true,
      requestKey: randomUUID(),
    });
    assert.equal(first.snapshot.end, "2026-10-23");
    assert.equal(first.snapshot.start, "2026-10-23");
    assert.equal(first.snapshot.facts.netExp, 330);
    assert.equal(first.snapshot.facts.selfReports, 1);
    const task = f.store.dashboard(f.user.id).tasks[0];
    f.store.undoTask(f.user.id, task.id);
    const second = await service.generate(f.user.id, {
      days: 1,
      consent: true,
      requestKey: randomUUID(),
    });
    assert.equal(second.snapshot.facts.netExp, 300);
    assert.equal(second.snapshot.facts.validCompletions, 10);
    assert.equal(
      f.store.growthReports.detail(f.user.id, first.id).snapshot.facts.netExp,
      330,
    );
  } finally {
    f.store.close();
  }
});
test("history pagination preserves all original messages and never resumes archived context", () => {
  const f = fixture();
  try {
    for (let i = 0; i < 205; i++)
      f.store.system.message(f.user.id, "user", "message " + i);
    const a = f.store.conversations.history(f.user.id, 0),
      b = f.store.conversations.history(f.user.id, 0, a.nextCursor!),
      c = f.store.conversations.history(f.user.id, 0, b.nextCursor!);
    assert.equal(a.items.length + b.items.length + c.items.length, 205);
    assert.equal(c.items[0].content, "message 0");
    assert.equal(c.nextCursor, null);
    f.store.conversations.archive(f.user.id, {
      revision: 1,
      requestKey: randomUUID(),
    });
    f.store.system.message(f.user.id, "user", "current only");
    assert.deepEqual(
      f.store.memories
        .prompt(f.user.id, "dialogue")
        .recentMessages.map((m: any) => m.content),
      ["current only"],
    );
  } finally {
    f.store.close();
  }
});
test("archiving while a model reply is in flight rejects that reply and delayed memory extraction", async () => {
  const f = fixture();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const system = new SystemService(f.store, {
    ...provider,
    chat: async () => {
      await gate;
      return "late reply";
    },
  });
  const pending = system.command(f.user.id, "old request");
  try {
    f.store.conversations.archive(f.user.id, {
      revision: 1,
      requestKey: randomUUID(),
    });
    release();
    await assert.rejects(pending, /对话/);
    assert.equal(f.store.system.messages(f.user.id).length, 0);
    assert.ok(
      !f.store
        .exportData(f.user.id)
        .tables.system_messages.some((r: any) => r.content === "late reply"),
    );
  } finally {
    release();
    await pending.catch(() => {});
    f.store.close();
  }
});
test("archive transaction failure preserves generation history and original messages", () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    f.store.system.message(f.user.id, "user", "keep");
    db.exec(
      "CREATE TRIGGER fail_preferences BEFORE INSERT ON conversation_preferences BEGIN SELECT RAISE(ABORT,'synthetic fault'); END;",
    );
    assert.throws(() =>
      f.store.conversations.archive(f.user.id, {
        revision: 1,
        requestKey: randomUUID(),
      }),
    );
    assert.equal(f.store.conversations.preferences(f.user.id).generation, 0);
    assert.equal(f.store.conversations.archives(f.user.id).length, 0);
    assert.equal(f.store.system.messages(f.user.id)[0].content, "keep");
  } finally {
    db.close();
    f.store.close();
  }
});
test("report save failure is atomic and retries do not duplicate reports; model failure retains data", async () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    const input = { days: 7, consent: true, requestKey: randomUUID() },
      service = new GrowthReportService(f.store, provider);
    db.exec(
      "CREATE TRIGGER fail_report BEFORE INSERT ON growth_reports BEGIN SELECT RAISE(ABORT,'synthetic fault'); END;",
    );
    await assert.rejects(service.generate(f.user.id, input));
    assert.equal(f.store.growthReports.list(f.user.id).length, 0);
    db.exec("DROP TRIGGER fail_report");
    await service.generate(f.user.id, input);
    await service.generate(f.user.id, input);
    assert.equal(f.store.growthReports.list(f.user.id).length, 1);
    const bad = new GrowthReportService(f.store, {
      ...provider,
      json: async () => {
        throw Error("private upstream");
      },
    });
    await assert.rejects(
      bad.generate(f.user.id, { ...input, requestKey: randomUUID() }),
      (e) => !String(e).includes("private upstream"),
    );
    assert.equal(f.store.growthReports.list(f.user.id).length, 1);
  } finally {
    db.close();
    f.store.close();
  }
});
test("report daily limit rejects before model and empty later window never fabricates analysis", async () => {
  const f = fixture();
  let calls = 0;
  try {
    const counted = {
        ...provider,
        json: async (i: string, c: any) => {
          calls++;
          return provider.json(i, c);
        },
      },
      service = new GrowthReportService(f.store, counted);
    const first = await service.generate(f.user.id, {
      days: 7,
      consent: true,
      requestKey: randomUUID(),
    });
    for (let i = 0; i < 4; i++)
      await service.generate(f.user.id, {
        days: 7,
        consent: true,
        requestKey: randomUUID(),
      });
    assert.equal(calls, 5);
    await assert.rejects(
      service.generate(f.user.id, {
        days: 7,
        consent: true,
        requestKey: randomUUID(),
      }),
      /每日/,
    );
    assert.equal(calls, 5);
    assert.equal(
      (
        await service.generate(f.user.id, {
          days: 7,
          consent: true,
          requestKey: first.requestKey,
        })
      ).id,
      first.id,
    );
    f.setNow("2026-12-24T00:00:00Z");
    await assert.rejects(
      service.generate(f.user.id, {
        days: 1,
        consent: true,
        requestKey: randomUUID(),
      }),
      /暂无/,
    );
    assert.equal(calls, 5);
  } finally {
    f.store.close();
  }
});
test("more than 100 archives remain reachable without reusing old context", () => {
  const f = fixture();
  try {
    for (let i = 0; i < 101; i++) {
      const p = f.store.conversations.preferences(f.user.id);
      f.store.system.message(f.user.id, "user", "archive " + i);
      f.store.conversations.archive(f.user.id, {
        revision: p.revision,
        requestKey: randomUUID(),
      });
    }
    const a = f.store.conversations.archives(f.user.id),
      b = f.store.conversations.archives(
        f.user.id,
        Number(a.at(-1)!.generation),
      );
    assert.equal(a.length, 100);
    assert.equal(b.length, 1);
    assert.equal(b[0].generation, 0);
    assert.equal(
      f.store.conversations.history(f.user.id, 0).items[0].content,
      "archive 0",
    );
    assert.equal(f.store.system.messages(f.user.id).length, 0);
  } finally {
    f.store.close();
  }
});
test("tool grant restore and process reopening fail closed while result history remains readable", async () => {
  const f = fixture();
  let closed = false;
  try {
    const pending = f.store.toolRequests.propose(f.user.id, {
        requestKey: randomUUID(),
        tool: "growth_summary",
        args: { days: 7 },
        reason: "test",
        context: {},
      }),
      done = f.store.toolRequests.propose(f.user.id, {
        requestKey: randomUUID(),
        tool: "growth_summary",
        args: { days: 7 },
        reason: "test result",
        context: {},
      });
    f.store.toolRequests.begin(f.user.id, done.id, done.revision);
    f.store.toolRequests.complete(f.user.id, done.id, () => ({
      result: "retained",
    }));
    await createBackup(
      f.path,
      f.dir + "/tools.eobackup",
      "isolated-backup-password",
    );
    f.store.close();
    closed = true;
    const result = await restoreBackup(
        f.dir + "/tools.eobackup",
        f.dir + "/tools-restored",
        "isolated-backup-password",
      ),
      restored = createStore(result.databasePath, f.clock);
    try {
      assert.equal(
        restored.toolRequests.detail(f.user.id, pending.id).status,
        "expired",
      );
      assert.throws(() =>
        restored.toolRequests.begin(f.user.id, pending.id, pending.revision),
      );
      assert.deepEqual(
        restored.toolRequests.detail(f.user.id, done.id).result,
        { result: "retained" },
      );
      assert.equal(restored.toolRequests.events(f.user.id, done.id).length, 3);
    } finally {
      restored.close();
    }
  } finally {
    if (!closed) f.store.close();
  }
});
