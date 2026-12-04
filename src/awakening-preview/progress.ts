import type { TalentGrade } from "../system/talent.ts";

export type PreviewGrade = TalentGrade;
export type PresetPreviewLineId = "default" | "fieldwork";
export type PreviewLineId = PresetPreviewLineId | "custom";

interface CustomPreviewLine {
  goal: string;
  actions: readonly string[];
}

export interface PreviewChapter {
  id: string;
  title: string;
  description: string;
  artKey: string;
  sourceTask?: string;
}

export const PREVIEW_CHAPTERS = [
  {
    id: "after-the-rain",
    title: "雨夜初临",
    description: "穿过雨幕，拿下一个可交付版本。",
    artKey: "chapter-dawn",
  },
  {
    id: "first-signal",
    title: "第一道讯号",
    description: "把第一次交付留下的经验，变成下一次的起点。",
    artKey: "first-signal",
  },
] as const;

const FIELDWORK_CHAPTERS = [
  {
    id: "field-station",
    title: "启程观测站",
    description: "抵达城外观测站，建立一份可以复核的环境记录。",
    artKey: "field-station",
  },
  {
    id: "valley-echo",
    title: "山谷回声",
    description: "沿着雨后山谷的回声，复核观测站发现的异常。",
    artKey: "valley-echo",
  },
] as const;

export interface PreviewTask {
  id: string;
  chapterId: string;
  title: string;
  description: string;
  minutes: number;
  exp: number;
  coins: number;
  fragments: number;
  weekly: boolean;
}

export const PREVIEW_TASKS: readonly PreviewTask[] = [
  {
    id: "prototype",
    chapterId: PREVIEW_CHAPTERS[0].id,
    title: "完成可交付原型",
    description: "把一件能实际使用的东西交到第一位体验者手里。",
    minutes: 25,
    exp: 30,
    coins: 10,
    fragments: 0,
    weekly: true,
  },
  {
    id: "feedback",
    chapterId: PREVIEW_CHAPTERS[0].id,
    title: "记录第一条反馈",
    description: "找出一个体验中的卡点，写下一个可以当天动手的修改。",
    minutes: 10,
    exp: 20,
    coins: 5,
    fragments: 0,
    weekly: true,
  },
  {
    id: "deliver",
    chapterId: PREVIEW_CHAPTERS[1].id,
    title: "交付改进后的版本",
    description: "确认上一章发现的问题已经解决，再交给体验者。",
    minutes: 20,
    exp: 35,
    coins: 12,
    fragments: 1,
    weekly: false,
  },
];

export const PREVIEW_CLUE: PreviewTask = {
  id: "unmarked-signal",
  chapterId: PREVIEW_CHAPTERS[0].id,
  title: "追踪未标记的讯号",
  description: "回看一处曾经卡住的步骤，找出值得保留的操作捷径。",
  minutes: 5,
  exp: 15,
  coins: 4,
  fragments: 1,
  weekly: false,
};

const FIELDWORK_TASKS: readonly PreviewTask[] = [
  {
    id: "calibrate-receiver",
    chapterId: FIELDWORK_CHAPTERS[0].id,
    title: "校准观测站接收器",
    description: "用三段基准讯号检查接收器，把校准结果写进观测表。",
    minutes: 25,
    exp: 30,
    coins: 10,
    fragments: 0,
    weekly: true,
  },
  {
    id: "plot-streamline",
    chapterId: FIELDWORK_CHAPTERS[0].id,
    title: "画出河道观测图",
    description: "标出两个容易复查的地标，记录沿途的水位特征。",
    minutes: 10,
    exp: 20,
    coins: 5,
    fragments: 0,
    weekly: true,
  },
  {
    id: "compare-valley-echo",
    chapterId: FIELDWORK_CHAPTERS[1].id,
    title: "完成回声对照记录",
    description: "比较两个采样点的观测结果，记下需要下次复核的异常。",
    minutes: 20,
    exp: 35,
    coins: 12,
    fragments: 1,
    weekly: false,
  },
];

const FIELDWORK_CLUE: PreviewTask = {
  id: "trace-unlogged-echo",
  chapterId: FIELDWORK_CHAPTERS[0].id,
  title: "复查一段未标注回声",
  description: "从观测样本里找出回声出现的位置，标记到地图上。",
  minutes: 5,
  exp: 15,
  coins: 4,
  fragments: 1,
  weekly: false,
};

const LINES = {
  default: {
    chapters: PREVIEW_CHAPTERS,
    tasks: PREVIEW_TASKS,
    clue: PREVIEW_CLUE,
    reportKey: "opening",
    storyTitle: "雨夜主线通关",
  },
  fieldwork: {
    chapters: FIELDWORK_CHAPTERS,
    tasks: FIELDWORK_TASKS,
    clue: FIELDWORK_CLUE,
    reportKey: "fieldwork",
    storyTitle: "山谷观测主线通关",
  },
} as const;

function customArtKey(goal: string, task: string, completed: string[] = []) {
  return `custom:v1:${encodeURIComponent(JSON.stringify({ goal, task, completed }))}`;
}

function customChapterHeading(task: string) {
  const match = /^(梳理|复盘|绘制|完成)\s*(.+)$/.exec(task);
  if (!match) return task;
  const [, verb, object] = match;
  if (verb === "完成") return object;
  if (verb === "绘制" && object.length > 1 && object.endsWith("图")) {
    return `${object.slice(0, -1)}成图`;
  }
  return `${object}${verb}`;
}

export function customChapterTitles(actions: readonly string[]) {
  const usedTitles = new Set<string>();
  return actions.map((action, index) => {
    const task = action.trim();
    if (!task) return "";
    const heading = customChapterHeading(task);
    let title = heading;
    let suffix = index + 1;
    while (usedTitles.has(title)) title = `${heading} · 第 ${suffix++} 章`;
    usedTitles.add(title);
    return title;
  });
}

function previewLine(state: Pick<PreviewState, "lineId" | "custom">) {
  if (state.lineId !== "custom") return LINES[state.lineId];
  if (!state.custom) return LINES.default;
  const { goal, actions } = state.custom;
  const titles = customChapterTitles(actions);
  const chapters = actions.map((sourceTask, index) => ({
    id: `custom-${index + 1}`,
    title: titles[index],
    description: `主线目标：${goal}`,
    artKey: customArtKey(goal, sourceTask),
    sourceTask,
  }));
  const tasks: PreviewTask[] = chapters.map((chapter, index) => ({
    id: `custom-task-${index + 1}`,
    chapterId: chapter.id,
    title: chapter.sourceTask,
    description: chapter.description,
    minutes: 15,
    exp: 30,
    coins: 10,
    fragments: 0,
    weekly: false,
  }));
  return {
    chapters,
    tasks,
    clue: {
      ...PREVIEW_CLUE,
      id: "custom-reflection",
      chapterId: chapters[0].id,
      title: "记录一条幕后线索",
      description: "为你的主线写下一条值得复用的经验。",
    },
    reportKey: "custom",
    storyTitle: `${goal} · 主线通关`,
  };
}

interface PreviewTitle {
  id: string;
  name: string;
  reason: string;
  effect: string;
  unlock: "starter" | "chapter" | "awakening";
  scope: "all" | "weekly" | "clue" | "later-chapter";
  reward: {
    expRate?: number;
    exp?: number;
    coins?: number;
    fragments?: number;
  };
}

export const PREVIEW_TITLES: readonly PreviewTitle[] = [
  {
    id: "night-voyager",
    name: "夜航者",
    reason: "已完成一次夜间巡查",
    effect: "所有任务 EXP +10%（向下取整）",
    unlock: "starter",
    scope: "all",
    reward: { expRate: 10 },
  },
  {
    id: "quartermaster",
    name: "补给官",
    reason: "已完成新人补给训练",
    effect: "每项周任务额外获得 3 系统币",
    unlock: "starter",
    scope: "weekly",
    reward: { coins: 3 },
  },
  {
    id: "signal-hunter",
    name: "讯号猎手",
    reason: "已识别一处异常讯号",
    effect: "每项幕后支线额外获得 1 信号碎片",
    unlock: "starter",
    scope: "clue",
    reward: { fragments: 1 },
  },
  {
    id: "chapter-walker",
    name: "续章者",
    reason: "完成第一章后解锁",
    effect: "后续章节的每项任务额外获得 5 EXP",
    unlock: "chapter",
    scope: "later-chapter",
    reward: { exp: 5 },
  },
  {
    id: "resonant",
    name: "共鸣者",
    reason: "首次成功觉醒后解锁",
    effect: "每项任务额外获得 1 信号碎片",
    unlock: "awakening",
    scope: "all",
    reward: { fragments: 1 },
  },
];

export const PREVIEW_TITLE = PREVIEW_TITLES[0];

const LEVEL_EXP = [120, 145, 170, 195, 220] as const;
const STARTING_COINS = 36;

interface PreviewBonus {
  titleId: string;
  title: string;
  exp: number;
  coins: number;
  fragments: number;
}

export interface PreviewPayout {
  exp: number;
  coins: number;
  fragments: number;
  bonuses: PreviewBonus[];
}

export interface PreviewCompletion extends PreviewPayout {
  eventId: number;
  taskId: string;
  chapterId: string;
  title: string;
  at: string;
}

export interface PreviewAwakening {
  powerId: string;
  grade: PreviewGrade;
  at: string;
}

export interface PreviewReport {
  id: string;
  kind: "chapter" | "story" | "week" | "awakening";
  title: string;
  at: string;
  actions: number;
  days: number;
  exp: number;
  coins: number;
  fragments: number;
  entries: PreviewCompletion[];
  equippedTitle: string | null;
  equippedTitles: string[];
  nextTitle: string | null;
  artKey?: string;
  powerId?: string;
  grade?: PreviewGrade;
}

export interface PreviewState {
  lineId: PreviewLineId;
  custom?: CustomPreviewLine;
  completions: Record<string, PreviewCompletion>;
  payouts: Record<string, PreviewPayout>;
  reports: PreviewReport[];
  awakenings: Record<string, PreviewAwakening>;
  chapterIndex: number;
  clue: "pending" | "accepted" | "rejected";
  equippedTitleIds: string[];
  eventId: number;
}

export type PreviewAction =
  | { type: "task"; id: string; completed: boolean; at: string }
  | { type: "chapter"; id: string; at: string }
  | { type: "title"; id?: string; equipped: boolean }
  | { type: "clue"; accepted: boolean }
  | {
      type: "awaken";
      scenario: string;
      powerId: string;
      grade: PreviewGrade;
      at: string;
    };

export function createPreviewState(
  lineId: PresetPreviewLineId = "default",
): PreviewState {
  return {
    lineId,
    completions: {},
    payouts: {},
    reports: [],
    awakenings: {},
    chapterIndex: 0,
    clue: "pending",
    equippedTitleIds: [],
    eventId: 0,
  };
}

function normalizeCustomLine(
  goal: unknown,
  actions: unknown,
): CustomPreviewLine | null {
  if (
    typeof goal !== "string" ||
    !goal.trim() ||
    !Array.isArray(actions) ||
    actions.length < 2 ||
    actions.length > 5
  )
    return null;
  const trimmed = Array.from(actions, (action: unknown) =>
    typeof action === "string" ? action.trim() : "",
  );
  if (
    trimmed.some((action) => !action) ||
    new Set(trimmed).size !== trimmed.length
  )
    return null;
  return { goal: goal.trim(), actions: trimmed };
}

export function createCustomPreviewState(
  goal: string,
  actions: readonly string[],
): PreviewState {
  const custom = normalizeCustomLine(goal, actions);
  if (!custom) throw new RangeError("请填写主线目标和 2 至 5 条不同的任务");
  return { ...createPreviewState(), lineId: "custom", custom };
}

type SavedCompletion = Omit<PreviewCompletion, "fragments" | "bonuses"> &
  Partial<Pick<PreviewPayout, "fragments" | "bonuses">>;
type SavedReport = Omit<
  PreviewReport,
  "entries" | "fragments" | "equippedTitles"
> &
  Partial<Pick<PreviewReport, "fragments" | "equippedTitles">> & {
    entries: SavedCompletion[];
  };
type SavedPreview = Omit<
  PreviewState,
  | "lineId"
  | "custom"
  | "completions"
  | "reports"
  | "payouts"
  | "equippedTitleIds"
> & {
  lineId?: unknown;
  custom?: { goal?: unknown; actions?: unknown };
  completions: Record<string, SavedCompletion>;
  reports: SavedReport[];
  payouts?: Record<string, PreviewPayout>;
  equippedTitleIds?: string[];
  titleEquipped?: boolean;
};

function payoutOf({
  exp,
  coins,
  fragments = 0,
  bonuses = [],
}: Partial<PreviewPayout> &
  Pick<PreviewPayout, "exp" | "coins">): PreviewPayout {
  return { exp, coins, fragments, bonuses };
}

export function restorePreviewState(saved: unknown): PreviewState {
  if (!saved || typeof saved !== "object") return createPreviewState();
  const old = saved as SavedPreview;
  const custom =
    old.lineId === "custom"
      ? normalizeCustomLine(old.custom?.goal, old.custom?.actions)
      : null;
  if (old.lineId === "custom" && !custom) return createPreviewState();
  const initial: PreviewState = custom
    ? { ...createPreviewState(), lineId: "custom", custom }
    : createPreviewState(old.lineId === "fieldwork" ? "fieldwork" : "default");
  const line = previewLine(initial);
  if (
    !Number.isInteger(old.chapterIndex) ||
    old.chapterIndex < 0 ||
    old.chapterIndex > line.chapters.length ||
    !Number.isInteger(old.eventId) ||
    old.eventId < 0 ||
    !old.completions ||
    typeof old.completions !== "object" ||
    !old.awakenings ||
    typeof old.awakenings !== "object" ||
    !Array.isArray(old.reports) ||
    !["pending", "accepted", "rejected"].includes(old.clue)
  )
    return initial;
  const payouts = { ...old.payouts };
  const completions = Object.fromEntries(
    Object.entries(old.completions).map(([id, value]) => {
      payouts[id] ??= payoutOf(value);
      return [id, { ...value, ...payouts[id] }];
    }),
  );
  const reports = old.reports.map((report) => {
    const chapter =
      report.kind === "chapter"
        ? line.chapters.find((chapter) => report.id === `chapter:${chapter.id}`)
        : report.kind === "story"
          ? line.chapters.at(-1)
          : undefined;
    const artKey =
      report.artKey ??
      (chapter && chapterReportArt(initial, chapter, report.entries));
    const entries = report.entries.map((value) => {
      const payout = payoutOf(value);
      payouts[value.taskId] ??= payout;
      return { ...value, ...payout };
    });
    return {
      ...report,
      ...(artKey === undefined ? {} : { artKey }),
      entries,
      fragments: report.fragments ?? 0,
      equippedTitles:
        report.equippedTitles ??
        (report.equippedTitle ? [report.equippedTitle] : []),
    };
  });
  const equippedTitleIds = Array.isArray(old.equippedTitleIds)
    ? old.equippedTitleIds
    : old.titleEquipped
      ? [PREVIEW_TITLE.id]
      : [];
  const restored: PreviewState = {
    ...initial,
    completions,
    payouts,
    reports,
    awakenings: old.awakenings,
    chapterIndex: old.chapterIndex,
    clue: old.clue,
    eventId: old.eventId,
    equippedTitleIds: [],
  };
  const unlocked = previewTitles(restored)
    .filter((title) => title.unlocked)
    .map(({ id }) => id);
  restored.equippedTitleIds = [...new Set(equippedTitleIds)]
    .filter((id) => unlocked.includes(id))
    .slice(0, previewStats(restored).titleSlots);
  return restored;
}

export function activeChapter(state: PreviewState) {
  return previewChapters(state).at(state.chapterIndex);
}

export function previewChapters(
  state: PreviewState,
): readonly PreviewChapter[] {
  return previewLine(state).chapters;
}

export function previewClue(state: PreviewState): PreviewTask {
  return previewLine(state).clue;
}

export function availablePreviewTasks(
  state: PreviewState,
): readonly PreviewTask[] {
  const current = previewChapters(state).slice(0, state.chapterIndex + 1);
  const tasks = previewLine(state).tasks.filter((task) =>
    current.some(({ id }) => id === task.chapterId),
  );
  return state.clue === "accepted" ? [...tasks, previewClue(state)] : tasks;
}

function summarize(entries: PreviewCompletion[]) {
  return {
    actions: entries.length,
    days: new Set(entries.map((entry) => localDate.format(new Date(entry.at))))
      .size,
    exp: entries.reduce((total, entry) => total + entry.exp, 0),
    coins: entries.reduce((total, entry) => total + entry.coins, 0),
    fragments: entries.reduce((total, entry) => total + entry.fragments, 0),
  };
}

const localDate = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function previewStats(state: PreviewState) {
  const total = summarize(Object.values(state.completions));
  const exp = LEVEL_EXP[0] + total.exp;
  const level = LEVEL_EXP.filter((threshold) => exp >= threshold).length;
  return {
    exp,
    coins: STARTING_COINS + total.coins,
    fragments: total.fragments,
    completed: total.actions,
    available: availablePreviewTasks(state).length,
    level,
    titleSlots: level,
    nextLevelExp: level < LEVEL_EXP.length ? LEVEL_EXP[level] : null,
  };
}

export function previewTitles(state: PreviewState) {
  const hasAwakened = Object.values(state.awakenings).some(
    ({ grade }) => grade !== "NONE",
  );
  return PREVIEW_TITLES.map((title) => ({
    ...title,
    unlocked:
      title.unlock === "starter" ||
      (title.unlock === "chapter" && state.chapterIndex > 0) ||
      (title.unlock === "awakening" && hasAwakened),
    equipped: state.equippedTitleIds.includes(title.id),
  }));
}

export function previewTaskReward(
  state: PreviewState,
  task: PreviewTask,
): PreviewPayout {
  if (Object.hasOwn(state.payouts, task.id)) return state.payouts[task.id];
  const bonuses = previewTitles(state)
    .filter(
      (title) =>
        title.unlocked &&
        title.equipped &&
        (title.scope === "all" ||
          (title.scope === "weekly" && task.weekly) ||
          (title.scope === "clue" && task.id === previewClue(state).id) ||
          (title.scope === "later-chapter" &&
            previewChapters(state)
              .slice(1)
              .some(({ id }) => id === task.chapterId))),
    )
    .map(({ id, name, reward }) => ({
      titleId: id,
      title: name,
      exp:
        (reward.exp ?? 0) +
        Math.floor((task.exp * (reward.expRate ?? 0)) / 100),
      coins: reward.coins ?? 0,
      fragments: reward.fragments ?? 0,
    }));
  return bonuses.reduce<PreviewPayout>(
    (total, bonus) => ({
      exp: total.exp + bonus.exp,
      coins: total.coins + bonus.coins,
      fragments: total.fragments + bonus.fragments,
      bonuses,
    }),
    { ...payoutOf(task), bonuses },
  );
}

export function reportChanged(state: PreviewState, report: PreviewReport) {
  return report.entries.some(
    (entry) => state.completions[entry.taskId]?.eventId !== entry.eventId,
  );
}

function chapterReportArt(
  state: PreviewState,
  chapter: PreviewChapter,
  entries: readonly { title: string }[],
) {
  return state.custom && chapter.sourceTask
    ? customArtKey(
        state.custom.goal,
        chapter.sourceTask,
        entries.map(({ title }) => title),
      )
    : chapter.artKey;
}

function saveReport(
  state: PreviewState,
  event: Pick<PreviewReport, "id" | "kind" | "title" | "at" | "nextTitle"> &
    Pick<PreviewReport, "artKey" | "powerId" | "grade">,
  entries: PreviewCompletion[],
): PreviewState {
  if (state.reports.some((report) => report.id === event.id)) return state;
  const equippedTitles = state.equippedTitleIds.flatMap((id) => {
    const title = PREVIEW_TITLES.find((item) => item.id === id);
    return title ? [title.name] : [];
  });
  const report: PreviewReport = {
    ...event,
    ...summarize(entries),
    entries,
    equippedTitle: equippedTitles[0] ?? null,
    equippedTitles,
  };
  return { ...state, reports: [...state.reports, report] };
}

export function previewProgress(
  state: PreviewState,
  action: PreviewAction,
): PreviewState {
  switch (action.type) {
    case "title": {
      const title = previewTitles(state).find(
        ({ id }) => id === (action.id ?? PREVIEW_TITLE.id),
      );
      if (!title?.unlocked || title.equipped === action.equipped) return state;
      const equippedTitleIds = state.equippedTitleIds;
      if (
        action.equipped &&
        equippedTitleIds.length >= previewStats(state).titleSlots
      )
        return state;
      return {
        ...state,
        equippedTitleIds: action.equipped
          ? [...equippedTitleIds, title.id]
          : equippedTitleIds.filter((id) => id !== title.id),
      };
    }
    case "clue":
      return state.clue === "pending"
        ? { ...state, clue: action.accepted ? "accepted" : "rejected" }
        : state;
    case "awaken": {
      if (Object.hasOwn(state.awakenings, action.scenario)) return state;
      const { scenario, powerId, grade, at } = action;
      const next = {
        ...state,
        awakenings: { ...state.awakenings, [scenario]: { powerId, grade, at } },
      };
      if (grade === "NONE") return next;
      return saveReport(
        next,
        {
          id: `awakening:${scenario}`,
          kind: "awakening",
          title: "异能觉醒",
          at,
          nextTitle: null,
          powerId,
          grade,
        },
        [],
      );
    }
    case "task": {
      const task = availablePreviewTasks(state).find(
        ({ id }) => id === action.id,
      );
      if (
        !task ||
        Object.hasOwn(state.completions, task.id) === action.completed
      )
        return state;
      const completions = { ...state.completions };
      if (!action.completed) {
        delete completions[task.id];
        const next = { ...state, completions };
        return {
          ...next,
          equippedTitleIds: state.equippedTitleIds.slice(
            0,
            previewStats(next).titleSlots,
          ),
        };
      }
      const eventId = state.eventId + 1;
      const payout = previewTaskReward(state, task);
      completions[task.id] = {
        ...payout,
        eventId,
        taskId: task.id,
        chapterId: task.chapterId,
        title: task.title,
        at: action.at,
      };
      const next = {
        ...state,
        completions,
        eventId,
        payouts: { ...state.payouts, [task.id]: payout },
      };
      const line = previewLine(state);
      const week = line.tasks.filter((item) => item.weekly);
      if (
        !task.weekly ||
        !week.every((item) => Object.hasOwn(completions, item.id))
      )
        return next;
      return saveReport(
        next,
        {
          id: `week:${line.reportKey}`,
          kind: "week",
          title: "本周任务结算",
          at: action.at,
          nextTitle: null,
        },
        week.map((item) => completions[item.id]),
      );
    }
    case "chapter": {
      const chapter = activeChapter(state);
      if (chapter?.id !== action.id) return state;
      const next = { ...state, chapterIndex: state.chapterIndex + 1 };
      const following = activeChapter(next);
      const entries = Object.values(state.completions);
      const chapterEntries = entries.filter(
        (entry) => entry.chapterId === chapter.id,
      );
      const line = previewLine(state);
      const settled = saveReport(
        next,
        {
          id: `chapter:${chapter.id}`,
          kind: "chapter",
          title: chapter.title,
          at: action.at,
          nextTitle: following?.title ?? null,
          artKey: chapterReportArt(state, chapter, chapterEntries),
        },
        chapterEntries,
      );
      return following
        ? settled
        : saveReport(
            settled,
            {
              id: `story:${line.reportKey}`,
              kind: "story",
              title: line.storyTitle,
              at: action.at,
              nextTitle: null,
              artKey: chapterReportArt(state, chapter, entries),
            },
            entries,
          );
    }
  }
}
