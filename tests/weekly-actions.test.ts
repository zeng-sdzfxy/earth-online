import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createStore } from "../server/store.ts";
function f() {
  mkdirSync("artifacts/weekly-actions", { recursive: true });
  let now = new Date("2026-11-04T04:00Z");
  const path = `artifacts/weekly-actions/${randomUUID()}.sqlite`;
  const store = createStore(path, () => now),
    u = store.createUser({
      nickname: "Actions",
      password: "Actions-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 40 },
    });
  const provider = (result: unknown) => ({
    status: () => ({
      configured: true,
      model: "synthetic",
      region: "test",
      source: "test",
    }),
    json: async () => result,
    chat: async () => "",
  });
  return {
    path,
    store,
    u,
    provider,
    setDay: (d: string) => (now = new Date(d + "T04:00Z")),
    close: () => store.close(),
  };
}
test("weekly tasks can be completed through Sunday once, next week refuses reward and preserves history", async () => {
  const x = f();
  try {
    x.store.actions.preferences(x.u.id, { minutes: 120, enabled: true });
    const r = await x.store.actions.generate(
      x.u.id,
      { kind: "week", requestKey: randomUUID() },
      x.provider({
        tasks: [
          {
            title: "本周练习",
            difficulty: "easy",
            attribute: "learning",
            minutes: 30,
            reason: "合成依据",
          },
        ],
      }),
    );
    x.store.actions.decide(x.u.id, r.id, true);
    const task = x.store.actions.read(x.u.id).tasks[0];
    x.setDay("2026-11-08");
    x.store.completeTask(x.u.id, task.id);
    x.store.completeTask(x.u.id, task.id);
    assert.equal(x.store.dashboard(x.u.id).stats.exp, 15);
    x.setDay("2026-11-09");
    assert.throws(() => x.store.completeTask(x.u.id, task.id));
    assert.equal(x.store.dashboard(x.u.id).stats.exp, 15);
  } finally {
    x.close();
  }
});
test("independent action AI review awards once, ability proposal changes no score until confirmed", async () => {
  const x = f();
  try {
    const a = await x.store.actions.generate(
      x.u.id,
      {
        kind: "action",
        requestKey: randomUUID(),
        title: "完成真实练习",
        day: "2026-11-04",
        minutes: 30,
        result: "独立写出一个可运行的练习程序，检查输出",
        attribute: "learning",
        distinct: true,
      },
      x.provider({
        difficulty: "normal",
        reason: "完成质量依据",
        duplicateTaskId: null,
      }),
    );
    x.store.actions.decide(x.u.id, a.id, true);
    x.store.actions.decide(x.u.id, a.id, true);
    assert.equal(x.store.dashboard(x.u.id).stats.exp, 30);
    const c = x.store.actions.read(x.u.id).completions[0];
    const p = await x.store.actions.generate(
      x.u.id,
      { kind: "ability", requestKey: randomUUID(), completionIds: [c.id] },
      x.provider({
        changes: [
          {
            attribute: "learning",
            score: 42,
            reason: "具体表现改进",
            limitations: "本人自述，非标准化测量",
          },
        ],
      }),
    );
    assert.equal(
      x.store.dashboard(x.u.id).attributes.find((a) => a.key === "learning")!
        .score,
      40,
    );
    x.store.actions.decide(x.u.id, p.id, true);
    x.store.actions.decide(x.u.id, p.id, true);
    assert.equal(
      x.store.dashboard(x.u.id).attributes.find((a) => a.key === "learning")!
        .score,
      42,
    );
  } finally {
    x.close();
  }
});
test("stale baseline or reversed evidence blocks ability confirmation and rejection never changes scores", async () => {
  const x = f();
  try {
    const t = x.store.createTask(x.u.id, {
      title: "合成行动",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    x.store.completeTask(x.u.id, t.id);
    const c = x.store.actions.read(x.u.id).completions[0];
    const p = await x.store.actions.generate(
      x.u.id,
      { kind: "ability", requestKey: randomUUID(), completionIds: [c.id] },
      x.provider({
        changes: [
          {
            attribute: "learning",
            score: 41,
            reason: "依据",
            limitations: "有限",
          },
        ],
      }),
    );
    x.store.assess(x.u.id, { learning: 43 });
    assert.throws(() => x.store.actions.decide(x.u.id, p.id, true));
    x.store.actions.decide(x.u.id, p.id, false);
    assert.equal(
      x.store.dashboard(x.u.id).attributes.find((a) => a.key === "learning")!
        .score,
      43,
    );
  } finally {
    x.close();
  }
});
test("AI failures and invalid rewards never write ledger or observations", async () => {
  const x = f();
  try {
    await assert.rejects(
      x.store.actions.generate(
        x.u.id,
        {
          kind: "action",
          requestKey: randomUUID(),
          title: "行动",
          day: "2026-11-04",
          minutes: 10,
          result: "真实具体结果说明",
          attribute: "learning",
          distinct: true,
        },
        x.provider({ difficulty: "unlimited", exp: 999999, reason: "bad" }),
      ),
    );
    assert.equal(x.store.dashboard(x.u.id).stats.exp, 0);
    assert.equal(x.store.actions.read(x.u.id).proposals[0].status, "failed");
  } finally {
    x.close();
  }
});

test("late independent action retains actual entry time and receives only half reward", async () => {
  const x = f();
  try {
    x.setDay("2026-11-06");
    const a = await x.store.actions.generate(
      x.u.id,
      {
        kind: "action",
        requestKey: randomUUID(),
        title: "前天完成的独立练习",
        day: "2026-11-04",
        minutes: 30,
        result: "完成具体结果及独立检查",
        attribute: "learning",
        distinct: true,
      },
      x.provider({
        difficulty: "easy",
        reason: "具体完成依据",
        duplicateTaskId: null,
      }),
    );
    x.store.actions.decide(x.u.id, a.id, true);
    assert.equal(x.store.dashboard(x.u.id).stats.exp, 7);
    assert.equal(x.store.dashboard(x.u.id).stats.coins, 2);
    const tables = x.store.exportData(x.u.id).tables;
    assert.equal(
      (tables.tasks[0] as { created_at: string }).created_at,
      "2026-11-06T04:00:00.000Z",
    );
    assert.equal(
      (tables.completions[0] as { local_date: string }).local_date,
      "2026-11-04",
    );
  } finally {
    x.close();
  }
});
test("reversed evidence blocks confirmation, duplicate model result cannot mint rewards", async () => {
  const x = f();
  try {
    const t = x.store.createTask(x.u.id, {
      title: "原行动",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    x.store.completeTask(x.u.id, t.id);
    const c = x.store.actions.read(x.u.id).completions[0],
      p = await x.store.actions.generate(
        x.u.id,
        { kind: "ability", requestKey: randomUUID(), completionIds: [c.id] },
        x.provider({
          changes: [
            {
              attribute: "learning",
              score: 42,
              reason: "行动依据",
              limitations: "非标准化",
            },
          ],
        }),
      );
    x.store.undoTask(x.u.id, t.id);
    assert.throws(() => x.store.actions.decide(x.u.id, p.id, true));
    const a = await x.store.actions.generate(
      x.u.id,
      {
        kind: "action",
        requestKey: randomUUID(),
        title: "换个名称的同一行动",
        day: "2026-11-04",
        minutes: 30,
        result: "这是原任务相同的行动内容",
        attribute: "learning",
        distinct: true,
      },
      x.provider({
        difficulty: "normal",
        reason: "重复原行动",
        duplicateTaskId: t.id,
      }),
    );
    assert.throws(() => x.store.actions.decide(x.u.id, a.id, true));
    assert.equal(x.store.dashboard(x.u.id).stats.exp, 0);
  } finally {
    x.close();
  }
});

test("weekly tasks stay on dashboard midweek and independent action decisions survive encrypted recovery", async () => {
  const { createBackup, restoreBackup } =
    await import("../server/recovery/service.ts");
  const x = f();
  try {
    x.store.actions.preferences(x.u.id, { minutes: 60, enabled: true });
    const w = await x.store.actions.generate(
      x.u.id,
      { kind: "week", requestKey: randomUUID() },
      x.provider({
        tasks: [
          {
            title: "保留整周行动",
            difficulty: "easy",
            attribute: "learning",
            minutes: 10,
            reason: "本周目标",
          },
        ],
      }),
    );
    x.store.actions.decide(x.u.id, w.id, true);
    x.setDay("2026-11-06");
    assert.ok(
      x.store.dashboard(x.u.id).tasks.some((t) => t.title === "保留整周行动"),
    );
    const key = randomUUID(),
      input = {
        kind: "action",
        requestKey: key,
        title: "备份用独立行动",
        day: "2026-11-06",
        minutes: 10,
        result: "具体完成结果，已检查",
        attribute: "learning",
        distinct: true,
      };
    const p = await x.store.actions.generate(
      x.u.id,
      input,
      x.provider({
        difficulty: "easy",
        reason: "具体结果",
        duplicateTaskId: null,
      }),
    );
    assert.equal(
      (await x.store.actions.generate(x.u.id, input, x.provider({}))).id,
      p.id,
    );
    x.store.actions.decide(x.u.id, p.id, true);
    const before = x.store.exportData(x.u.id).tables;
    const path = `artifacts/weekly-actions/restore-${randomUUID()}`;
    const source = (x as unknown as { path: string }).path;
    const bundle = path + ".eobackup";
    await createBackup(source, bundle, "Synthetic-backup-2026");
    const restored = await restoreBackup(bundle, path, "Synthetic-backup-2026");
    const other = createStore(
      restored.databasePath,
      () => new Date("2026-11-06T04:00Z"),
    );
    try {
      assert.equal(other.authenticate("Actions-test-2026")!.id, x.u.id);
      assert.deepEqual(other.exportData(x.u.id).tables, before);
    } finally {
      other.close();
    }
  } finally {
    x.close();
  }
});
