export interface ResearchSource {
  title: string;
  url: string;
  claim: string;
  verification: "unverified" | "verified";
  basis: string;
}
export interface ResearchRecord {
  id: string;
  topic: string;
  date: string;
  sources: ResearchSource[];
  analysis: string;
  scope: string;
  limitations: string;
}
export interface ResearchSuggestion {
  id: string;
  researchId: string;
  title: string;
  proposal: string;
  value: string;
  cost: string;
  risk: string;
  decision: "pending" | "accepted" | "deferred" | "rejected";
  reason: string;
  development: "unplanned";
  installation: "not_installed";
}
export interface ResearchState {
  revision: number;
  records: ResearchRecord[];
  suggestions: ResearchSuggestion[];
}
export interface ResearchHistory {
  revision: number;
  createdAt: string;
  kind: string;
  title: string;
  decision?: ResearchSuggestion["decision"];
  reason?: string;
}
export const decisionLabels = {
  pending: "待评估",
  accepted: "已采纳 · 候选计划",
  deferred: "已暂缓",
  rejected: "已拒绝",
};
