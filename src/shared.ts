export const ATTRIBUTES = [
  { key: "learning", name: "学习能力", short: "学习" },
  { key: "professional", name: "专业能力", short: "专业" },
  { key: "math", name: "数理能力", short: "数理" },
  { key: "language", name: "语言能力", short: "语言" },
  { key: "execution", name: "执行力", short: "执行" },
  { key: "fitness", name: "身体素质", short: "体能" },
  { key: "social", name: "社交能力", short: "社交" },
  { key: "emotional", name: "情绪管理", short: "情绪" },
  { key: "decision", name: "决策能力", short: "决策" },
  { key: "finance", name: "财务素养", short: "财务" },
  { key: "mindset", name: "心性与韧性", short: "韧性" },
] as const;
export type AttributeKey = (typeof ATTRIBUTES)[number]["key"];
export type TaskType = "main" | "side" | "daily";
export type Difficulty = "easy" | "normal" | "hard";
export const REWARDS = {
  easy: { exp: 15, coins: 5 },
  normal: { exp: 30, coins: 10 },
  hard: { exp: 60, coins: 20 },
} as const;
export const TASK_LABELS = { main: "主线", side: "支线", daily: "日常" };
export const DIFFICULTY_LABELS = {
  easy: "轻量 · 15 EXP",
  normal: "标准 · 30 EXP",
  hard: "挑战 · 60 EXP",
};
export interface User {
  id: string;
  nickname: string;
  timezone: string;
  created_at: string;
}
export interface Goal {
  id: string;
  title: string;
  description: string;
  target_date: string;
  status: string;
  total: number;
  done: number;
}
export interface Task {
  origin?: string;
  scheduled_date?: string | null;
  rationale?: string;
  minutes?: number;
  id: string;
  title: string;
  type: TaskType;
  difficulty: Difficulty;
  attribute: string;
  goal_id: string | null;
  created_at: string;
  completed: boolean;
  exp: number;
  coins: number;
}
export interface Attribute {
  definitionVersion?: number;
  active?: boolean;
  builtin?: boolean;
  unit?: string;
  method?: string;
  description?: string;
  key: string;
  name: string;
  short: string;
  score: number | null;
  practice: number;
  previous: number | null;
  assessedAt: string | null;
}
export interface Achievement {
  kind: "count" | "streak";
  key: string;
  name: string;
  description: string;
  target: number;
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
}
export interface Reward {
  id: string;
  title: string;
  cost: number;
}
export interface Redemption {
  id: string;
  title: string;
  cost: number;
  created_at: string;
}
export interface SkillDefinition {
  key: string;
  name: string;
  description: string;
  prerequisites: string[];
}
export interface Skill extends SkillDefinition {
  level: number;
  available: boolean;
}
export interface DayActivity {
  date: string;
  count: number;
  exp: number;
}
export interface Dashboard {
  features: ReturnType<typeof import("./system/contracts.ts").featureAccess>;
  user: User;
  today: string;
  stats: {
    exp: number;
    coins: number;
    level: number;
    levelExp: number;
    nextLevelExp: number;
    totalCompleted: number;
    todayCompleted: number;
    streak: number;
    longestStreak: number;
    lastActionDate: string | null;
  };
  tasks: Task[];
  goals: Goal[];
  attributes: Attribute[];
  achievements: Achievement[];
  rewards: Reward[];
  redemptions: Redemption[];
  activity: DayActivity[];
  skills: Skill[];
  skillTreeRevision: number;
  feedback: {
    id: string;
    content: string;
    type: string;
    status: string;
    created_at: string;
  }[];
}
