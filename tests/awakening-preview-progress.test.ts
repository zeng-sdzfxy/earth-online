import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeChapter,
  createPreviewState,
  PREVIEW_CHAPTERS,
  PREVIEW_CLUE,
  PREVIEW_TASKS,
  PREVIEW_TITLE,
  previewProgress,
  previewStats,
  reportChanged,
  type PreviewState,
} from "../src/awakening-preview/progress.ts";

const firstDay = "2026-11-30T22:15:00+08:00";
const secondDay = "2026-12-01T00:15:00+08:00";
const [first, second] = PREVIEW_CHAPTERS;
const [task, otherTask] = PREVIEW_TASKS;

function complete(state: PreviewState, id: string, at = firstDay) {
  return previewProgress(state, { type: "task", id, completed: true, at });
}

test("task has one effective completion and reverses the exact reward", () => {
  const initial = createPreviewState();
  const done = complete(initial, task.id);
  assert.equal(previewStats(done).exp, previewStats(initial).exp + task.exp);
  assert.equal(
    previewStats(done).coins,
    previewStats(initial).coins + task.coins,
  );
  assert.equal(complete(done, task.id), done);
  assert.equal(complete(done, "unknown"), done);
  const reverted = previewProgress(done, {
    type: "task",
    id: task.id,
    completed: false,
    at: secondDay,
  });
  assert.deepEqual(previewStats(reverted), previewStats(initial));
});

test("chapters advance in order once and reports keep completion-time facts", () => {
  const state = complete(
    complete(createPreviewState(), task.id),
    otherTask.id,
    secondDay,
  );
  assert.equal(
    previewProgress(state, { type: "chapter", id: second.id, at: secondDay }),
    state,
  );
  const settled = previewProgress(state, {
    type: "chapter",
    id: first.id,
    at: secondDay,
  });
  assert.equal(activeChapter(settled)?.id, second.id);
  const report = settled.reports.find(({ kind }) => kind === "chapter")!;
  assert.equal(report.nextTitle, second.title);
  assert.equal(report.actions, 2);
  assert.equal(report.days, 2);
  assert.equal(report.exp, task.exp + otherTask.exp);
  assert.equal(reportChanged(settled, report), false);
  assert.equal(
    previewProgress(settled, { type: "chapter", id: first.id, at: secondDay }),
    settled,
  );

  const undone = previewProgress(settled, {
    type: "task",
    id: task.id,
    completed: false,
    at: secondDay,
  });
  const redone = complete(undone, task.id, secondDay);
  assert.equal(reportChanged(redone, report), true);
  assert.equal(
    redone.reports.find(({ id }) => id === report.id),
    report,
  );
  const finished = previewProgress(redone, {
    type: "chapter",
    id: second.id,
    at: secondDay,
  });
  assert.equal(activeChapter(finished), undefined);
  assert.equal(
    finished.reports.filter(({ kind }) => kind === "story").length,
    1,
  );
});

test("completing the weekly task set creates only one reusable report", () => {
  let state = createPreviewState();
  const weekly = PREVIEW_TASKS.filter((item) => item.weekly);
  for (const item of weekly) state = complete(state, item.id);
  assert.equal(state.reports.filter(({ kind }) => kind === "week").length, 1);
  const item = weekly[0];
  state = previewProgress(state, {
    type: "task",
    id: item.id,
    completed: false,
    at: secondDay,
  });
  state = complete(state, item.id, secondDay);
  const reports = state.reports.filter(({ kind }) => kind === "week");
  assert.equal(reports.length, 1);
  assert.equal(reportChanged(state, reports[0]), true);
});

test("a clue requires explicit acceptance and its decision is stable", () => {
  const initial = createPreviewState();
  assert.equal(complete(initial, PREVIEW_CLUE.id), initial);
  const declined = previewProgress(initial, { type: "clue", accepted: false });
  assert.equal(declined.clue, "rejected");
  assert.equal(
    previewProgress(declined, { type: "clue", accepted: true }),
    declined,
  );
  const accepted = previewProgress(initial, { type: "clue", accepted: true });
  assert.equal(accepted.clue, "accepted");
  const recorded = complete(accepted, PREVIEW_CLUE.id);
  assert.equal(
    previewStats(recorded).exp,
    previewStats(initial).exp + PREVIEW_CLUE.exp,
  );
});

test("earned title and awakening are captured at settlement and survive serialization", () => {
  const initial = createPreviewState();
  const state = previewProgress(initial, { type: "title", equipped: true });
  const awaken = {
    type: "awaken",
    scenario: "healing",
    powerId: "vital-reflow",
    grade: "A",
    at: firstDay,
  } as const;
  const awakened = previewProgress(state, awaken);
  const replayed = previewProgress(awakened, { ...awaken, grade: "S" });
  assert.equal(replayed, awakened);
  assert.equal(awakened.awakenings.healing.grade, "A");
  assert.equal(awakened.reports[0].equippedTitle, PREVIEW_TITLE.name);
  assert.deepEqual(JSON.parse(JSON.stringify(awakened)), awakened);
  const pending = previewProgress(awakened, {
    ...awaken,
    scenario: "pending",
    grade: "NONE",
  });
  assert.equal(pending.reports.length, 1);
  assert.equal(pending.awakenings.pending.grade, "NONE");
});
