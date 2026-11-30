import type { TalentGrade } from "../system/talent.ts";

export type PreviewGrade = TalentGrade;

export const PREVIEW_CHAPTERS = [
  {
    id: "after-the-rain",
    title: "雨夜初临",
    description: "穿过雨幕，拿下一个可交付版本。",
  },
  {
    id: "first-signal",
    title: "第一道讯号",
    description: "把第一次交付留下的经验，变成下一次的起点。",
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
  weekly: false,
};

export const PREVIEW_TITLE = {
  name: "夜航者",
  reason: "已完成一次夜间巡查",
} as const;

export interface PreviewCompletion {
  eventId: number;
  taskId: string;
  chapterId: string;
  title: string;
  at: string;
  exp: number;
  coins: number;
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
  entries: PreviewCompletion[];
  equippedTitle: string | null;
  nextTitle: string | null;
  powerId?: string;
  grade?: PreviewGrade;
}

export interface PreviewState {
  completions: Record<string, PreviewCompletion>;
  reports: PreviewReport[];
  awakenings: Record<string, PreviewAwakening>;
  chapterIndex: number;
  clue: "pending" | "accepted" | "rejected";
  titleEquipped: boolean;
  eventId: number;
}

export type PreviewAction =
  | { type: "task"; id: string; completed: boolean; at: string }
  | { type: "chapter"; id: string; at: string }
  | { type: "title"; equipped: boolean }
  | { type: "clue"; accepted: boolean }
  | {
      type: "awaken";
      scenario: string;
      powerId: string;
      grade: PreviewGrade;
      at: string;
    };

export function createPreviewState(): PreviewState {
  return {
    completions: {},
    reports: [],
    awakenings: {},
    chapterIndex: 0,
    clue: "pending",
    titleEquipped: false,
    eventId: 0,
  };
}

export function activeChapter(state: PreviewState) {
  return PREVIEW_CHAPTERS.at(state.chapterIndex);
}

export function availablePreviewTasks(
  state: PreviewState,
): readonly PreviewTask[] {
  const current = PREVIEW_CHAPTERS.slice(0, state.chapterIndex + 1);
  const tasks = PREVIEW_TASKS.filter((task) =>
    current.some(({ id }) => id === task.chapterId),
  );
  return state.clue === "accepted" ? [...tasks, PREVIEW_CLUE] : tasks;
}

function summarize(entries: PreviewCompletion[]) {
  return {
    actions: entries.length,
    days: new Set(entries.map((entry) => localDate.format(new Date(entry.at))))
      .size,
    exp: entries.reduce((total, entry) => total + entry.exp, 0),
    coins: entries.reduce((total, entry) => total + entry.coins, 0),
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
  return {
    exp: 120 + total.exp,
    coins: 36 + total.coins,
    completed: total.actions,
    available: availablePreviewTasks(state).length,
  };
}

export function reportChanged(state: PreviewState, report: PreviewReport) {
  return report.entries.some(
    (entry) => state.completions[entry.taskId]?.eventId !== entry.eventId,
  );
}

function saveReport(
  state: PreviewState,
  event: Pick<PreviewReport, "id" | "kind" | "title" | "at" | "nextTitle"> &
    Pick<PreviewReport, "powerId" | "grade">,
  entries: PreviewCompletion[],
): PreviewState {
  if (state.reports.some((report) => report.id === event.id)) return state;
  const report: PreviewReport = {
    ...event,
    ...summarize(entries),
    entries,
    equippedTitle: state.titleEquipped ? PREVIEW_TITLE.name : null,
  };
  return { ...state, reports: [...state.reports, report] };
}

export function previewProgress(
  state: PreviewState,
  action: PreviewAction,
): PreviewState {
  switch (action.type) {
    case "title":
      return state.titleEquipped === action.equipped
        ? state
        : { ...state, titleEquipped: action.equipped };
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
        return { ...state, completions };
      }
      const eventId = state.eventId + 1;
      completions[task.id] = {
        eventId,
        taskId: task.id,
        chapterId: task.chapterId,
        title: task.title,
        at: action.at,
        exp: task.exp,
        coins: task.coins,
      };
      const next = { ...state, completions, eventId };
      const week = PREVIEW_TASKS.filter((item) => item.weekly);
      if (
        !task.weekly ||
        !week.every((item) => Object.hasOwn(completions, item.id))
      )
        return next;
      return saveReport(
        next,
        {
          id: "week:opening",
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
      const settled = saveReport(
        next,
        {
          id: `chapter:${chapter.id}`,
          kind: "chapter",
          title: chapter.title,
          at: action.at,
          nextTitle: following?.title ?? null,
        },
        entries.filter((entry) => entry.chapterId === chapter.id),
      );
      return following
        ? settled
        : saveReport(
            settled,
            {
              id: "story:opening",
              kind: "story",
              title: "雨夜主线通关",
              at: action.at,
              nextTitle: null,
            },
            entries,
          );
    }
  }
}
