import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  ReminderSchedule,
  HOUR,
  reminderText,
  validateSnapshot,
} = require("../desktop/pet/reminders.cjs");
const now = Date.parse("2026-10-25T02:00:00Z");
const context = {
  enabled: true,
  connected: true,
  visible: true,
  resting: false,
  dnd: false,
  speaking: false,
  timezone: "Asia/Shanghai",
};
const snapshot = (at: number) => ({
  today: "2026-10-25",
  timezone: "Asia/Shanghai",
  asOf: new Date(at).toISOString(),
  pending: [
    { id: "a", title: "学习十分钟" },
    { id: "b", title: "整理笔记" },
  ],
});
test("startup and resume wait a full interval without replaying missed slots", () => {
  const schedule = new ReminderSchedule(now);
  assert.equal(schedule.ready(now, context), false);
  assert.equal(schedule.ready(now + HOUR, context), true);
  schedule.reset(now + 3 * HOUR);
  assert.equal(schedule.ready(now + 3 * HOUR, context), false);
  assert.equal(schedule.ready(now + 4 * HOUR, context), true);
});
test("quiet hours use the account timezone and exclude 22:00", () => {
  for (const [hour, allowed] of [
    [7, false],
    [8, true],
    [21, true],
    [22, false],
  ] as const) {
    const at = Date.parse(
      `2026-10-25T${String(hour).padStart(2, "0")}:00:00+08:00`,
    );
    const schedule = new ReminderSchedule(at - HOUR);
    assert.equal(schedule.ready(at, context), allowed);
  }
});
test("disabled, disconnected, hidden, resting, DND and speaking all suppress proactive delivery", () => {
  for (const change of [
    { enabled: false },
    { connected: false },
    { visible: false },
    { resting: true },
    { dnd: true },
    { speaking: true },
  ]) {
    assert.equal(
      new ReminderSchedule(now - HOUR).ready(now, { ...context, ...change }),
      false,
    );
  }
});
test("one task per day, one reminder per hour, history survives a scheduler restart", () => {
  const schedule = new ReminderSchedule(now - HOUR);
  assert.equal(schedule.pick(snapshot(now), now)?.id, "a");
  schedule.mark("a", "2026-10-25", now);
  assert.equal(schedule.ready(now + HOUR - 1, context), false);
  assert.equal(schedule.pick(snapshot(now + HOUR), now + HOUR)?.id, "b");
  const restarted = new ReminderSchedule(now + HOUR, schedule.history());
  assert.equal(restarted.ready(now + HOUR, context), false);
  assert.equal(
    restarted.pick(snapshot(now + 2 * HOUR), now + 2 * HOUR)?.id,
    "b",
  );
  restarted.mark("b", "2026-10-25", now + 2 * HOUR);
  assert.equal(restarted.pick(snapshot(now + 3 * HOUR), now + 3 * HOUR), null);
  assert.equal(JSON.stringify(restarted.history()).includes("学习"), false);
});
test("stale or wrong-day snapshots never produce task claims", () => {
  const schedule = new ReminderSchedule(now - HOUR);
  assert.equal(schedule.pick(snapshot(now - 60001), now), null);
  assert.equal(
    schedule.pick({ ...snapshot(now), today: "2026-10-24" }, now),
    null,
  );
  assert.equal(schedule.pick({ ...snapshot(now), pending: [] }, now), null);
});
test("strict snapshot projection rejects malformed and expanded inputs", () => {
  assert.deepEqual(validateSnapshot(snapshot(now)), snapshot(now));
  for (const data of [
    null,
    { ...snapshot(now), timezone: "invalid" },
    { ...snapshot(now), pending: [{ id: "x", title: "x".repeat(161) }] },
    { ...snapshot(now), chat: ["private"] },
  ])
    assert.throws(() => validateSnapshot(data));
});
test("task speech is bounded plain text and does not interpret shell or markup", () => {
  const text = reminderText({ id: "x", title: "<b>$(whoami) `task`</b>" });
  assert.match(text, /主人/);
  assert.match(text, /whoami/);
  assert.ok(text.length <= 240);
});
