export type Theme = "a" | "b" | "c";
export type Group = "week" | "personal" | "action";
export type Effects = "full" | "lite" | "static";
export type Show = "awakening" | "level" | "achievement";
export interface Task {
  id: string;
  title: string;
  detail: string;
  group: Group;
  exp: number;
  coins: number;
  done: boolean;
  direction: string;
}
export interface Ability {
  key: string;
  name: string;
  score: number | null;
  practice: number;
  reason: string;
  region: "head" | "chest" | "arms" | "legs";
}
export interface Demo {
  tasks: Task[];
  abilities: Ability[];
}
export const THEMES = {
  a: {
    name: "万象觉醒",
    genre: "科幻 × 玄幻",
    en: "AWAKENING",
    subtitle: "凡人之躯，也有无限可能。",
    accent: "#7de9ff",
    second: "#b7a1ff",
  },
  b: {
    name: "超维核心",
    genre: "纯科幻系统",
    en: "NEXUS / OS",
    subtitle: "你的每一次行动，都在重写未来。",
    accent: "#80ffdf",
    second: "#77b5ff",
  },
  c: {
    name: "天命系统",
    genre: "玄幻 × 网游",
    en: "DESTINY",
    subtitle: "以日常为修行，以行动改天命。",
    accent: "#f0ce8a",
    second: "#c4abff",
  },
} as const;
export function parseTheme(value: string | null): Theme {
  return value === "b" || value === "c" ? value : "a";
}
export function createDemo(): Demo {
  return {
    abilities: [
      {
        key: "learning",
        name: "学习能力",
        score: 76,
        practice: 124,
        reason:
          "示例：能独立整理阅读框架，并用自己的话复述。本次练习经验不会直接增加真实能力分。",
        region: "head",
      },
      {
        key: "professional",
        name: "专业能力",
        score: 68,
        practice: 86,
        reason:
          "示例：已完成一个可运行的小项目，还需要积累复杂问题的处理经验。",
        region: "arms",
      },
      {
        key: "math",
        name: "数理能力",
        score: 0,
        practice: 12,
        reason:
          "示例：保留原始零分，零分与尚未评估分别展示，不用动画或随机数改写评分。",
        region: "head",
      },
      {
        key: "execution",
        name: "执行能力",
        score: 82,
        practice: 163,
        reason: "示例：本周能按计划开始行动并记录结果，后续评分仍需本人确认。",
        region: "arms",
      },
      {
        key: "fitness",
        name: "身体素质",
        score: 65,
        practice: 75,
        reason: "示例：保持规律步行，耐力仍有提升空间；不是健康诊断。",
        region: "legs",
      },
      {
        key: "social",
        name: "社交能力",
        score: 71,
        practice: 91,
        reason: "示例：能清楚表达需求，并在合作中主动反馈。",
        region: "chest",
      },
      {
        key: "emotional",
        name: "情绪调节",
        score: 73,
        practice: 108,
        reason: "示例：遇到压力会暂停、记录并调整。心性与韧性保留独立依据。",
        region: "chest",
      },
      {
        key: "decision",
        name: "决策能力",
        score: 69,
        practice: 63,
        reason: "示例：做决定前能比较选项，并区分已知事实和推测。",
        region: "head",
      },
      {
        key: "finance",
        name: "财务素养",
        score: null,
        practice: 0,
        reason:
          "示例：尚未评估。系统币不是现实货币，记账也不会自动增加此项评分。",
        region: "chest",
      },
    ],
    tasks: [
      {
        id: "reading",
        title: "读完一章书，留下自己的理解",
        detail:
          "阅读 25 分钟，用三句话整理核心观点，再记录一个想继续追问的问题。",
        group: "week",
        exp: 30,
        coins: 10,
        done: false,
        direction: "学习",
      },
      {
        id: "walk",
        title: "走出房间，和世界重新连接",
        detail: "步行 20 分钟，观察一件平时忽略的小事。按实际完成情况记录。",
        group: "week",
        exp: 15,
        coins: 5,
        done: false,
        direction: "身体",
      },
      {
        id: "project",
        title: "让一个想法变成可运行的作品",
        detail: "为个人项目完成一个能演示的小功能，记录验证结果。",
        group: "week",
        exp: 60,
        coins: 20,
        done: false,
        direction: "专业 / 执行",
      },
      {
        id: "journal",
        title: "今晚，留十分钟给自己",
        detail: "回顾今天一次有价值的行动，写下明天可以继续的一小步。",
        group: "personal",
        exp: 15,
        coins: 5,
        done: false,
        direction: "情绪",
      },
      {
        id: "action-demo",
        title: "整理桌面，为专注留出空间",
        detail: "示例已完成行动待确认；点击完成只结算本网页示例奖励。",
        group: "action",
        exp: 15,
        coins: 5,
        done: false,
        direction: "执行",
      },
    ],
  };
}
export function stats(state: Demo) {
  const done = state.tasks.filter((t) => t.done);
  const total = 270 + done.reduce((sum, t) => sum + t.exp, 0);
  return {
    level: 12 + Math.floor(total / 300),
    exp: total % 300,
    next: 300,
    coins: 860 + done.reduce((sum, t) => sum + t.coins, 0),
  };
}
export function completeTask(state: Demo, id: string): Demo {
  if (!state.tasks.some((t) => t.id === id && !t.done)) return state;
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === id ? { ...t, done: true } : t)),
  };
}
export function undoTask(state: Demo, id: string): Demo {
  if (!state.tasks.some((t) => t.id === id && t.done)) return state;
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === id ? { ...t, done: false } : t)),
  };
}
export function addTask(
  state: Demo,
  group: Group,
  title: string,
  id: string,
): Demo {
  if (!title.trim() || state.tasks.some((t) => t.id === id)) return state;
  return {
    ...state,
    tasks: [
      ...state.tasks,
      {
        id,
        title: title.trim().slice(0, 80),
        detail:
          "你在独立演示中添加的示例。关闭或恢复示例后清空，不写入正式资料。",
        group,
        exp: 15,
        coins: 5,
        done: false,
        direction: "自主成长",
      },
    ],
  };
}
