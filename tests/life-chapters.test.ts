import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";

test("life chapters use posted task rewards once and keep the saved report after undo", () => {
  const store = createStore(":memory:", () => new Date("2026-12-04T04:00:00Z"));
  try {
    const { id } = store.createUser({
      nickname: "章节宿主",
      password: "test-password-123",
      timezone: "Asia/Shanghai",
      attributes: {},
    });
    const input = {
      key: randomUUID(),
      goal: "完成论文",
      actions: ["梳理文献", "绘制数据图"],
    };
    const line = store.lifeChapters.create(id, input);
    assert.deepEqual(store.lifeChapters.create(id, input), line);
    assert.throws(() =>
      store.lifeChapters.create(id, { ...input, goal: "其他目标" }),
    );
    const [first, second] = store.lifeChapters.read(id).lines[0].chapters;
    assert.equal(first.title, "文献梳理");
    assert.equal(second.title, "数据成图");
    assert.throws(() => store.lifeChapters.settle(id, first.id, randomUUID()));
    const task = store.createTask(id, {
      title: "梳理本周论文文献",
      type: "main",
      difficulty: "normal",
      attribute: "learning",
    });
    store.completeTask(id, task.id);
    const candidate = store.lifeChapters.read(id).eligible[0];
    const balance = store.dashboard(id).stats;
    assert.throws(() => store.lifeChapters.settle(id, second.id, candidate.id));
    const report = store.lifeChapters.settle(id, first.id, candidate.id);
    assert.equal(report.exp, candidate.exp);
    assert.equal(report.coins, candidate.coins);
    assert.equal(report.nextTitle, "数据成图");
    assert.deepEqual(
      store.lifeChapters.settle(id, first.id, candidate.id),
      report,
    );
    assert.throws(() => store.lifeChapters.settle(id, second.id, candidate.id));
    assert.deepEqual(store.dashboard(id).stats, balance);
    store.undoTask(id, task.id);
    const saved = store.lifeChapters.read(id).lines[0].chapters[0];
    assert.deepEqual(saved.report, report);
    assert.ok(saved.changed);
  } finally {
    store.close();
  }
});
