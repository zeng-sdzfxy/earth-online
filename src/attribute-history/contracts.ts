export type HistoryMethod =
  | "self_report"
  | "ai_initial_v1"
  | "ai_followup_v2"
  | "ai_action_v1"
  | "legacy";
export interface HistoryRecord {
  definition?: import("../attributes/contracts.ts").AttributeDefinition | null;
  comparisonKey?: string | null;
  id: string;
  score: number;
  source: string;
  savedAt: string;
  observedAt: null;
  localDate: string | null;
  method: HistoryMethod;
  comparable: boolean;
  methodBasis: string;
  methodChanged: boolean;
}
export interface AssessmentArchive {
  id: string;
  source: string;
  savedAt: string | null;
  linkedObservationId: null;
  score: number | null;
  reason: string | null;
  answers: unknown;
  error: string | null;
}
export interface AttributeHistory {
  attribute: string;
  window: string;
  start: string | null;
  end: string;
  timezone: string;
  cutoff: string;
  records: HistoryRecord[];
  archives: AssessmentArchive[];
}
export const METHOD_LABELS: Record<HistoryMethod, string> = {
  self_report: "本人自评 · 主观输入口径",
  ai_initial_v1: "AI初评 · 来源版本v1",
  ai_followup_v2: "AI后续评估 · 来源版本v2",
  ai_action_v1: "行动依据AI估计 · 本人确认v1",
  legacy: "旧记录 · 方法不明",
};
