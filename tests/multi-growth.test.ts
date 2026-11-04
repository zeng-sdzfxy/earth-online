import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
function fixture(
  attributes: Record<string, number> = { learning: 40, professional: 35 },
) {
  mkdirSync("artifacts/multi-growth", { recursive: true });
  const path = `artifacts/multi-growth/${randomUUID()}.sqlite`;
  let now = new Date("2026-11-04T04:00Z");
  const store = createStore(path, () => now),
    user = store.createUser({
      nickname: "Multi test",
      password: "Multi-test-2026",
      timezone: "Asia/Shanghai",
      attributes,
    }),
    db = new DatabaseSync(path);
  const task = () =>
    store.createTask(user.id, {
      title: "多向练习",
      type: "side",
      difficulty: "normal",
      attribute: "learning",
    });
  const provider = (value: unknown) => ({
    status: () => ({
      configured: true,
      model: "synthetic",
      region: "test",
      source: "test",
    }),
    json: async () => value,
    chat: async () => "",
  });
  return {
    path,
    store,
    user,
    db,
    task,
    provider,
    day: (day: string) => (now = new Date(day + "T04:00Z")),
    close: () => {
      db.close();
      store.close();
    },
  };
}
test("multi growth conserves total practice and posts EXP/coins only once through undo/recomplete", () => {
  const f = fixture();
  try {
    const t = f.task();
    f.store.growth.save(f.user.id, t.id, {
      points: { learning: 10, professional: 20 },
    });
    f.store.completeTask(f.user.id, t.id);
    f.store.completeTask(f.user.id, t.id);
    const d = f.store.dashboard(f.user.id);
    assert.equal(d.stats.exp, 30);
    assert.equal(d.stats.coins, 10);
    assert.equal(d.attributes.find((a) => a.key === "learning")!.practice, 10);
    assert.equal(
      d.attributes.find((a) => a.key === "professional")!.practice,
      20,
    );
    assert.equal(
      f.db.prepare("SELECT SUM(practice) n FROM ledger").get()!.n,
      30,
    );
    f.store.undoTask(f.user.id, t.id);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    assert.equal(
      f.db.prepare("SELECT SUM(practice) n FROM ledger").get()!.n,
      0,
    );
    assert.throws(() =>
      f.store.growth.save(f.user.id, t.id, { points: { learning: 30 } }),
    );
    f.store.completeTask(f.user.id, t.id);
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === "professional")!.practice,
      20,
    );
  } finally {
    f.close();
  }
});
test("allocations reject wrong total unknown dimensions fractions empty and negative values atomically", () => {
  const f = fixture();
  try {
    const t = f.task();
    for (const points of [
      { learning: 31 },
      { learning: 10, professional: 19 },
      { learning: 29, other: 1 },
      { learning: 29.5, professional: 0.5 },
      {},
      { learning: -1, professional: 31 },
    ])
      assert.throws(() => f.store.growth.save(f.user.id, t.id, { points }));
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM task_growth_versions").get()!.n,
      0,
    );
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
  } finally {
    f.close();
  }
});
test("AI action distribution can be overridden manually without increasing reward and expands ability evidence", async () => {
  const f = fixture();
  try {
    const p = await f.store.actions.generate(
      f.user.id,
      {
        kind: "action",
        requestKey: randomUUID(),
        title: "学习并完成专业项目",
        day: "2026-11-04",
        minutes: 30,
        result: "独立完成设计与程序，检查输出",
        attribute: "learning",
        attributes: ["learning", "professional"],
        distinct: true,
      },
      f.provider({
        difficulty: "normal",
        reason: "具体表现依据",
        duplicateTaskId: null,
        allocation: { learning: 10, professional: 20 },
      }),
    );
    f.store.actions.decide(f.user.id, p.id, true, {
      points: { learning: 15, professional: 15 },
    });
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 30);
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === "professional")!.practice,
      15,
    );
    const c = f.store.actions.read(f.user.id).completions[0];
    const a = await f.store.actions.generate(
      f.user.id,
      { kind: "ability", requestKey: randomUUID(), completionIds: [c.id] },
      f.provider({
        changes: [
          {
            attribute: "professional",
            score: 36,
            reason: "专业成果依据",
            limitations: "本人自述，有限",
          },
        ],
      }),
    );
    f.store.actions.decide(f.user.id, a.id, true);
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === "professional")!.score,
      36,
    );
  } finally {
    f.close();
  }
});
test("AI allocation failures do not silently average and a valid suggestion preserves provenance", async () => {
  const f = fixture();
  try {
    const input = {
      kind: "allocation",
      requestKey: randomUUID(),
      title: "设计与学习",
      minutes: 30,
      total: 30,
      attributes: ["learning", "professional"],
      description: "完成具体项目",
    };
    await assert.rejects(
      f.store.actions.generate(
        f.user.id,
        input,
        f.provider({
          points: { learning: 30, professional: 30 },
          reason: "无效",
        }),
      ),
    );
    const p = await f.store.actions.generate(
      f.user.id,
      { ...input, requestKey: randomUUID() },
      f.provider({
        points: { learning: 10, professional: 20 },
        reason: "专业实践更多",
      }),
    );
    const t = f.task();
    f.store.growth.save(f.user.id, t.id, {
      points: { learning: 10, professional: 20 },
      proposalId: p.id,
    });
    assert.equal(f.store.growth.read(f.user.id, t.id).source, "ai");
  } finally {
    f.close();
  }
});
test("past action retains zero practice while half rewards remain unchanged", async () => {
  const f = fixture();
  try {
    f.day("2026-11-06");
    const p = await f.store.actions.generate(
      f.user.id,
      {
        kind: "action",
        requestKey: randomUUID(),
        title: "过去多向行动",
        day: "2026-11-04",
        minutes: 30,
        result: "完成设计和学习，检查结果",
        attribute: "learning",
        attributes: ["learning", "professional"],
        distinct: true,
      },
      f.provider({
        difficulty: "normal",
        reason: "具体依据",
        duplicateTaskId: null,
        allocation: { learning: 0, professional: 0 },
      }),
    );
    f.store.actions.decide(f.user.id, p.id, true);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 15);
    assert.equal(
      f.db.prepare("SELECT SUM(practice) n FROM ledger").get()!.n,
      0,
    );
  } finally {
    f.close();
  }
});

test("stale task edit refuses to overwrite newer allocation and spending coins makes multi undo atomic", () => {
  const f = fixture();
  try {
    const t = f.task();
    f.store.growth.save(f.user.id, t.id, {
      points: { learning: 10, professional: 20 },
      expectedVersion: 0,
    });
    assert.throws(() =>
      f.store.growth.save(f.user.id, t.id, {
        points: { learning: 15, professional: 15 },
        expectedVersion: 0,
      }),
    );
    f.store.completeTask(f.user.id, t.id);
    const r = f.store.createReward(f.user.id, { title: "合成兑换", cost: 10 });
    f.store.redeem(f.user.id, r.id, randomUUID());
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() => f.store.undoTask(f.user.id, t.id));
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === "professional")!.practice,
      20,
    );
  } finally {
    f.close();
  }
});
test("personal series multi allocation changes only future instances and invalid action confirmation rolls back", async () => {
  const f = fixture();
  try {
    const id = randomUUID(),
      config = {
        title: "多向日程",
        type: "daily",
        difficulty: "normal",
        attribute: "learning",
        minutes: 30,
        goalId: null,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        dates: [],
        paused: false,
        growth: { points: { learning: 10, professional: 20 } },
      };
    f.store.personal.write(f.user.id, {
      revision: 0,
      requestKey: randomUUID(),
      operation: { kind: "save", id, config },
    });
    f.store.personal.tick(f.user.id);
    const t = f.store.personal.read(f.user.id).tasks[0];
    f.store.personal.write(f.user.id, {
      revision: 1,
      requestKey: randomUUID(),
      operation: {
        kind: "save",
        id,
        config: {
          ...config,
          growth: { points: { learning: 15, professional: 15 } },
        },
      },
    });
    f.store.personal.tick(f.user.id);
    assert.equal(f.store.growth.read(f.user.id, t.id).points.professional, 20);
    f.day("2026-11-05");
    f.store.personal.tick(f.user.id);
    const next = f.store.personal
      .read(f.user.id)
      .tasks.find((t) => t.scheduled_date === "2026-11-05")!;
    assert.equal(
      f.store.growth.read(f.user.id, next.id).points.professional,
      15,
    );
    const p = await f.store.actions.generate(
      f.user.id,
      {
        kind: "action",
        requestKey: randomUUID(),
        title: "另一项真实行动",
        day: "2026-11-05",
        minutes: 30,
        result: "有具体结果的独立练习",
        attribute: "learning",
        attributes: ["learning", "professional"],
        distinct: true,
      },
      f.provider({
        difficulty: "normal",
        reason: "具体依据",
        duplicateTaskId: null,
        allocation: { learning: 10, professional: 20 },
      }),
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(() =>
      f.store.actions.decide(f.user.id, p.id, true, {
        points: { learning: 30, professional: 30 },
      }),
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("multi growth persists across encrypted restore with original account password", async () => {
  const { createBackup, restoreBackup } =
    await import("../server/recovery/service.ts");
  const f = fixture();
  try {
    const t = f.task();
    f.store.growth.save(f.user.id, t.id, {
      points: { learning: 0, professional: 30 },
    });
    f.store.completeTask(f.user.id, t.id);
    f.store.undoTask(f.user.id, t.id);
    f.store.completeTask(f.user.id, t.id);
    const before = f.store.exportData(f.user.id).tables;
    const bundle = f.path + ".eobackup";
    await createBackup(f.path, bundle, "Synthetic-backup-2026");
    const restored = await restoreBackup(
      bundle,
      f.path + "-restored",
      "Synthetic-backup-2026",
    );
    const other = createStore(
      restored.databasePath,
      () => new Date("2026-11-04T04:00Z"),
    );
    try {
      assert.equal(other.authenticate("Multi-test-2026")!.id, f.user.id);
      assert.deepEqual(other.exportData(f.user.id).tables, before);
      assert.equal(
        other
          .dashboard(f.user.id)
          .attributes.find((a) => a.key === "professional")!.practice,
        30,
      );
    } finally {
      other.close();
    }
  } finally {
    f.close();
  }
});

test("an involved direction without a score baseline cannot receive an invented ability update", async () => {
  const f = fixture({ learning: 40 });
  try {
    const t = f.task();
    f.store.growth.save(f.user.id, t.id, {
      points: { learning: 10, professional: 20 },
    });
    f.store.completeTask(f.user.id, t.id);
    const c = f.store.actions.read(f.user.id).completions[0];
    await assert.rejects(
      f.store.actions.generate(
        f.user.id,
        { kind: "ability", requestKey: randomUUID(), completionIds: [c.id] },
        f.provider({
          changes: [
            {
              attribute: "professional",
              score: 43,
              reason: "方向虽选中但无原始评分",
              limitations: "不能虚构基线",
            },
          ],
        }),
      ),
    );
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === "professional")!.score,
      null,
    );
    assert.equal(
      f.store
        .dashboard(f.user.id)
        .attributes.find((a) => a.key === "professional")!.practice,
      20,
    );
  } finally {
    f.close();
  }
});
