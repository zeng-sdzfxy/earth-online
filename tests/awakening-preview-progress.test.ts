import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeChapter,
  availablePreviewTasks,
  createCustomPreviewState,
  createPreviewState,
  PREVIEW_CHAPTERS,
  PREVIEW_CLUE,
  PREVIEW_TASKS,
  PREVIEW_TITLE,
  PREVIEW_TITLES,
  previewChapters,
  previewClue,
  previewProgress,
  previewStats,
  previewTaskReward,
  previewTitles,
  reportChanged,
  restorePreviewState,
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

test("earned titles occupy level-gated slots and alter only applicable rewards", () => {
  const [night, logistics, clue, chapter, resonance] = PREVIEW_TITLES;
  const equip = (state: PreviewState, id: string) =>
    previewProgress(state, { type: "title", id, equipped: true });
  let state = createPreviewState();
  assert.equal(previewStats(state).level, 1);
  assert.equal(previewStats(state).titleSlots, 1);
  assert.equal(equip(state, chapter.id), state);
  state = equip(state, night.id);
  assert.equal(equip(state, logistics.id), state);
  assert.equal(previewTaskReward(state, task).exp, task.exp + 3);
  state = complete(state, task.id);
  assert.equal(previewStats(state).titleSlots, 2);
  state = equip(state, logistics.id);
  assert.equal(previewTaskReward(state, otherTask).coins, otherTask.coins + 3);
  assert.equal(
    previewTaskReward(state, PREVIEW_CLUE).coins,
    PREVIEW_CLUE.coins,
  );
  state = complete(state, otherTask.id);
  assert.equal(previewStats(state).titleSlots, 3);
  state = equip(state, clue.id);
  state = previewProgress(state, { type: "clue", accepted: true });
  const beforeClue = previewStats(state).fragments;
  state = complete(state, PREVIEW_CLUE.id);
  assert.equal(
    previewStats(state).fragments,
    beforeClue + PREVIEW_CLUE.fragments + 1,
  );
  state = previewProgress(state, {
    type: "chapter",
    id: first.id,
    at: firstDay,
  });
  assert.equal(
    previewTitles(state).find(({ id }) => id === chapter.id)?.unlocked,
    true,
  );
  state = previewProgress(state, {
    type: "awaken",
    scenario: "healing",
    powerId: "vital-reflow",
    grade: "S",
    at: firstDay,
  });
  state = complete(state, PREVIEW_TASKS[2].id);
  assert.equal(previewStats(state).titleSlots, 5);
  state = equip(equip(state, chapter.id), resonance.id);
  assert.equal(state.equippedTitleIds.length, 5);
  assert.equal(
    previewProgress(state, { type: "title", id: "unknown", equipped: true }),
    state,
  );

  state = previewProgress(state, {
    type: "task",
    id: PREVIEW_TASKS[2].id,
    completed: false,
    at: secondDay,
  });
  assert.equal(previewStats(state).titleSlots, 3);
  assert.deepEqual(state.equippedTitleIds, [night.id, logistics.id, clue.id]);
  assert.equal(
    previewTitles(state).find(({ id }) => id === resonance.id)?.unlocked,
    true,
  );
});

test("first payout remains authoritative across title swaps, undo, reload and redo", () => {
  const [night, logistics] = PREVIEW_TITLES;
  let state = createPreviewState();
  state = previewProgress(state, {
    type: "title",
    id: night.id,
    equipped: true,
  });
  state = complete(state, task.id);
  const paid = previewTaskReward(state, task);
  assert.equal(paid.exp, task.exp + 3);
  state = previewProgress(state, {
    type: "task",
    id: task.id,
    completed: false,
    at: secondDay,
  });
  assert.equal(previewStats(state).exp, 120);
  state = previewProgress(state, {
    type: "title",
    id: night.id,
    equipped: false,
  });
  state = previewProgress(state, {
    type: "title",
    id: logistics.id,
    equipped: true,
  });
  const restored = restorePreviewState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(previewTaskReward(restored, task), paid);
  const redone = complete(restored, task.id, secondDay);
  assert.equal(previewStats(redone).exp, 120 + paid.exp);
  assert.equal(previewStats(redone).coins, 36 + paid.coins);
  assert.equal(complete(redone, task.id), redone);
});

test("older stored runs keep earned payouts, titles and settled report facts", () => {
  const initial = createPreviewState();
  const old = complete(initial, task.id);
  const settled = previewProgress(old, {
    type: "chapter",
    id: first.id,
    at: firstDay,
  });
  const legacy = JSON.parse(JSON.stringify(settled));
  delete legacy.equippedTitleIds;
  delete legacy.lineId;
  delete legacy.payouts;
  delete legacy.completions[task.id].fragments;
  delete legacy.completions[task.id].bonuses;
  delete legacy.reports[0].fragments;
  delete legacy.reports[0].equippedTitles;
  delete legacy.reports[0].artKey;
  legacy.titleEquipped = true;
  legacy.reports[0].equippedTitle = PREVIEW_TITLE.name;
  const restored = restorePreviewState(legacy);
  assert.deepEqual(restored.equippedTitleIds, [PREVIEW_TITLE.id]);
  assert.equal(restored.lineId, "default");
  assert.equal(previewTaskReward(restored, task).exp, task.exp);
  assert.equal(previewTaskReward(restored, task).fragments, 0);
  assert.deepEqual(restored.reports[0].equippedTitles, [PREVIEW_TITLE.name]);
  assert.equal(restored.reports[0].exp, task.exp);
  assert.equal(restored.reports[0].artKey, "chapter-dawn");
  assert.deepEqual(restorePreviewState(null), initial);
});

test("fieldwork follows its own route, tasks, and exact saved report artwork", () => {
  const initial = createPreviewState("fieldwork");
  const [station, valley] = previewChapters(initial);
  assert.deepEqual([station.title, valley.title], ["启程观测站", "山谷回声"]);
  assert.equal(activeChapter(initial)?.id, station.id);
  assert.equal(complete(initial, task.id), initial);
  assert.equal(
    previewProgress(initial, { type: "chapter", id: first.id, at: firstDay }),
    initial,
  );
  assert.equal(
    previewProgress(initial, { type: "chapter", id: valley.id, at: firstDay }),
    initial,
  );

  const fieldWeekly = availablePreviewTasks(initial).filter(
    (item) => item.weekly,
  );
  assert.equal(fieldWeekly.length, 2);
  assert.ok(fieldWeekly.every((item) => item.chapterId === station.id));
  let state = fieldWeekly.reduce(
    (run, item) => complete(run, item.id),
    initial,
  );
  assert.equal(state.reports[0].id, "week:fieldwork");
  assert.deepEqual(
    state.reports[0].entries.map((entry) => entry.taskId),
    fieldWeekly.map((item) => item.id),
  );
  state = previewProgress(state, { type: "clue", accepted: true });
  const clue = previewClue(state);
  assert.notEqual(clue.id, PREVIEW_CLUE.id);
  assert.equal(clue.chapterId, station.id);
  state = previewProgress(state, {
    type: "title",
    id: "signal-hunter",
    equipped: true,
  });
  assert.equal(previewTaskReward(state, clue).fragments, clue.fragments + 1);
  assert.equal(complete(state, PREVIEW_CLUE.id), state);
  state = complete(state, clue.id);

  state = previewProgress(state, {
    type: "chapter",
    id: station.id,
    at: firstDay,
  });
  assert.equal(activeChapter(state)?.id, valley.id);
  const firstReport = state.reports.find(
    (report) => report.id === `chapter:${station.id}`,
  )!;
  assert.equal(firstReport.artKey, "field-station");
  assert.equal(firstReport.nextTitle, "山谷回声");
  assert.equal(firstReport.entries.length, 3);
  state = previewProgress(state, {
    type: "title",
    id: "chapter-walker",
    equipped: true,
  });
  const valleyTask = availablePreviewTasks(state).find(
    (item) => item.chapterId === valley.id,
  )!;
  assert.equal(previewTaskReward(state, valleyTask).exp, valleyTask.exp + 5);
  state = complete(state, valleyTask.id, secondDay);
  state = previewProgress(state, {
    type: "chapter",
    id: valley.id,
    at: secondDay,
  });
  assert.equal(activeChapter(state), undefined);
  assert.equal(
    state.reports.find((report) => report.id === `chapter:${valley.id}`)
      ?.artKey,
    "valley-echo",
  );
  assert.equal(
    state.reports.find((report) => report.id === "story:fieldwork")?.entries
      .length,
    4,
  );
  assert.deepEqual(
    restorePreviewState(JSON.parse(JSON.stringify(state))),
    state,
  );
  assert.equal(createPreviewState().chapterIndex, 0);
  assert.equal(activeChapter(createPreviewState())?.id, first.id);
});

test("custom line uses the supplied actions and freezes artwork inputs at settlement", () => {
  const goal = "完成社区阅读分享";
  const actions = ["整理三条核心观点", "做一次十分钟排练", "记录一条听众反馈"];
  const initial = createCustomPreviewState(
    ` ${goal} `,
    actions.map((action) => ` ${action} `),
  );
  assert.equal(initial.lineId, "custom");
  assert.deepEqual(initial.custom, { goal, actions });
  assert.deepEqual(
    previewChapters(initial).map(({ title }) => title),
    actions,
  );
  const [first, second, third] = previewChapters(initial);

  const [firstTask] = availablePreviewTasks(initial);
  assert.equal(firstTask.title, actions[0]);
  assert.equal(
    previewProgress(initial, { type: "chapter", id: third.id, at: firstDay }),
    initial,
  );
  const completed = complete(initial, firstTask.id);
  const firstClear = previewProgress(completed, {
    type: "chapter",
    id: first.id,
    at: firstDay,
  });
  const report = firstClear.reports[0];
  assert.equal(report.nextTitle, second.title);
  assert.equal(report.entries[0].title, actions[0]);
  assert.ok(report.artKey?.startsWith("custom:v1:"));
  assert.deepEqual(
    JSON.parse(decodeURIComponent(report.artKey!.slice("custom:v1:".length))),
    {
      goal,
      task: actions[0],
      completed: [actions[0]],
    },
  );

  const undone = previewProgress(firstClear, {
    type: "task",
    id: firstTask.id,
    completed: false,
    at: secondDay,
  });
  assert.equal(reportChanged(undone, report), true);
  assert.equal(undone.reports[0].artKey, report.artKey);
  const resumed = restorePreviewState(JSON.parse(JSON.stringify(undone)));
  assert.equal(activeChapter(resumed)?.id, second.id);
  assert.deepEqual(resumed, undone);
  const secondTask = availablePreviewTasks(resumed).find(
    (item) => item.chapterId === second.id,
  )!;
  const secondClear = previewProgress(complete(resumed, secondTask.id), {
    type: "chapter",
    id: second.id,
    at: secondDay,
  });
  const thirdTask = availablePreviewTasks(secondClear).find(
    (item) => item.chapterId === third.id,
  )!;
  const finished = previewProgress(complete(secondClear, thirdTask.id), {
    type: "chapter",
    id: third.id,
    at: secondDay,
  });
  const story = finished.reports.find((item) => item.id === "story:custom")!;
  assert.match(story.title, /完成社区阅读分享/);
  assert.deepEqual(
    JSON.parse(decodeURIComponent(story.artKey!.slice("custom:v1:".length))),
    {
      goal,
      task: actions[2],
      completed: actions.slice(1),
    },
  );
  assert.deepEqual(
    restorePreviewState(JSON.parse(JSON.stringify(finished))),
    finished,
  );
});

test("custom line bounds and rejects empty or duplicate user-authored actions", () => {
  assert.throws(() => createCustomPreviewState(" ", ["一", "二"]), RangeError);
  assert.throws(() => createCustomPreviewState("目标", ["一"]), RangeError);
  assert.throws(
    () => createCustomPreviewState("目标", ["一", " "]),
    RangeError,
  );
  assert.throws(
    () => createCustomPreviewState("目标", ["一", " 一 "]),
    RangeError,
  );
  assert.throws(
    () =>
      createCustomPreviewState("目标", ["一", "二", "三", "四", "五", "六"]),
    RangeError,
  );
  const state = createCustomPreviewState("目标", [
    "一",
    "二",
    "三",
    "四",
    "五",
  ]);
  assert.equal(previewChapters(state).length, 5);
  assert.equal(
    restorePreviewState({
      ...state,
      custom: { goal: "目标", actions: [null, "一"] },
    }).lineId,
    "default",
  );
});

test("custom titles preserve context, distinguish collisions and retain original tasks", () => {
  const actions = [
    "梳理文献",
    "绘制数据图",
    "完成耐力跑",
    "复盘配速",
    "文献梳理",
  ];
  const state = createCustomPreviewState("研究和训练", actions);
  const chapters = previewChapters(state);
  assert.deepEqual(
    chapters.map(({ title }) => title),
    ["文献梳理", "数据成图", "耐力跑", "配速复盘", "文献梳理 · 第 5 章"],
  );
  const first = availablePreviewTasks(state)[0];
  assert.equal(first.title, actions[0]);
  const cleared = previewProgress(complete(state, first.id), {
    type: "chapter",
    id: chapters[0].id,
    at: firstDay,
  });
  const report = cleared.reports[0];
  assert.equal(report.title, "文献梳理");
  assert.equal(report.nextTitle, "数据成图");
  assert.equal(
    JSON.parse(decodeURIComponent(report.artKey!.slice("custom:v1:".length)))
      .task,
    "梳理文献",
  );
  assert.equal(
    JSON.parse(
      decodeURIComponent(chapters[1].artKey.slice("custom:v1:".length)),
    ).task,
    "绘制数据图",
  );
  assert.equal(
    availablePreviewTasks(cleared).find(
      ({ chapterId }) => chapterId === chapters[1].id,
    )?.title,
    "绘制数据图",
  );
});
