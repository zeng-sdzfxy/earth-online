import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createDemo,
  completeTask,
  undoTask,
  addTask,
  stats,
  parseTheme,
} from "../src/system-lab/state.ts";

test("demo starts close to a level boundary without inventing ability scores", () => {
  const state = createDemo();
  assert.deepEqual(stats(state), {
    level: 12,
    exp: 270,
    next: 300,
    coins: 860,
  });
  assert.equal(state.abilities.length, 9);
  assert.equal(state.abilities.find((a) => a.key === "math")?.score, 0);
  assert.equal(state.abilities.find((a) => a.key === "finance")?.score, null);
});
test("completion is idempotent and undo restores every reward across a level", () => {
  const initial = createDemo();
  const completed = completeTask(initial, "reading");
  assert.equal(stats(completed).level, 13);
  assert.equal(stats(completed).coins, 870);
  assert.deepEqual(completeTask(completed, "reading"), completed);
  assert.deepEqual(stats(undoTask(completed, "reading")), stats(initial));
  assert.deepEqual(initial.tasks.find((t) => t.id === "reading")?.done, false);
});
test("unknown task and repeated undo have no side effects", () => {
  const state = createDemo();
  assert.equal(completeTask(state, "unknown"), state);
  assert.equal(undoTask(state, "reading"), state);
});
test("personal and action forms create separate demo tasks and reject empty input", () => {
  const state = createDemo();
  assert.equal(addTask(state, "personal", "  ", "a"), state);
  const personal = addTask(state, "personal", " 练习书法 ", "a");
  const action = addTask(personal, "action", "完成散步", "b");
  assert.equal(action.tasks.at(-2)?.title, "练习书法");
  assert.equal(action.tasks.at(-1)?.group, "action");
  assert.equal(action.tasks.at(-1)?.done, false);
  assert.equal(stats(action).coins, 860);
});
test("demo reset produces independent fixtures", () => {
  const a = createDemo();
  const b = createDemo();
  a.tasks[0].title = "changed";
  assert.notEqual(a.tasks[0].title, b.tasks[0].title);
});
test("shareable theme accepts only known variants", () => {
  assert.equal(parseTheme("c"), "c");
  assert.equal(parseTheme("anything"), "a");
  assert.equal(parseTheme(null), "a");
});
