import type { CareerDefinition } from "./contracts.ts";
export const directionInterests = [
  { key: "technology", label: "技术制作" },
  { key: "writing", label: "阅读写作" },
  { key: "arts", label: "艺术表达" },
  { key: "outdoors", label: "运动户外" },
  { key: "nature", label: "自然观察" },
  { key: "social", label: "交流协作" },
  { key: "health", label: "医学健康学习" },
] as const;
export const directionActivities = [
  { key: "learn", label: "了解与阅读" },
  { key: "make", label: "动手尝试" },
  { key: "express", label: "记录与表达" },
  { key: "collaborate", label: "交流与协作" },
] as const;
export interface DirectionInput {
  interests: string[];
  activities: string[];
  targetKeys: string[];
  weeklyMinutes: number | null;
  constraints: string;
  useSkills: boolean;
}
export type DirectionSkill = { key: string; name: string; level: number };
export type DirectionDecision = "unreviewed" | "saved" | "rejected";
export interface DirectionCandidate {
  key: string;
  name: string;
  basis: string[];
  met: string[];
  gaps: string[];
  unknown: string[];
  questions: string[];
  minutes: number | null;
  exploration: string;
  decision: DirectionDecision;
  reason: string;
  decidedAt: string | null;
}
export interface DirectionReport {
  id: string;
  generatedAt: string;
  methodVersion: "direction_v1";
  source: string;
  limitations: string;
  input: DirectionInput;
  snapshot: { routes: CareerDefinition[]; skills: DirectionSkill[] | null };
  candidates: DirectionCandidate[];
  remainingMinutes: number | null;
  explanation: string;
}
export interface DirectionPersisted {
  recommendation?: DirectionReport;
  recommendationOperation?: { kind: "generate" | "decide"; hash: string };
}
export interface DirectionState {
  routes: Pick<CareerDefinition, "key" | "name">[];
  revision: number;
  viewRevision: number | null;
  report: DirectionReport | null;
  stale: boolean;
  staleReasons: string[];
  history: {
    revision: number;
    reportId: string;
    generatedAt: string;
    createdAt: string;
    kind: "generate" | "decide";
  }[];
}
