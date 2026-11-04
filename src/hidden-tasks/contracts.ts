export interface HiddenTaskRule {
  key: string;
  version: 1;
  name: string;
  attribute: string;
  condition: string;
  title: string;
  minutes: 5;
  exp: 15;
  coins: 5;
}
export interface HiddenEvidence {
  window?: { start: string; end: string; days: number };
  completionId: string;
  completionRevision: number;
  taskId: string;
  title: string;
  attribute: string;
  type: string;
  origin: string;
  localDate: string;
  completedAt: string;
}
export interface HiddenSettings {
  enabled: boolean;
  ruleKeys: string[];
  days: 7 | 30 | 90;
  authorizationRevision: number;
}
export interface HiddenRecord {
  id: string;
  status: "pending" | "accepted" | "rejected";
  rule: HiddenTaskRule;
  evidence: HiddenEvidence;
  authorizationRevision: number;
  sourceCurrent: boolean;
  authorized: boolean;
  taskId: string | null;
  createdAt: string;
  decidedAt: string | null;
  reason: string;
  task: {
    scheduledDate: string | null;
    archived: boolean;
    completed: boolean;
  } | null;
}
export interface HiddenTaskState {
  revision: number;
  today: string;
  settings: HiddenSettings;
  rules: HiddenTaskRule[];
  budget: { available: number | null; used: number; remaining: number | null };
  records: HiddenRecord[];
  history: {
    revision: number;
    operation: unknown;
    result: unknown;
    createdAt: string;
  }[];
}
