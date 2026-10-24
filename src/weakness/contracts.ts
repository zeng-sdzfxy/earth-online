import type { QuestDraft } from "../system/contracts.ts";
export interface ScanEvidence {
  id: string;
  kind: string;
  date: string;
  description: string;
  data?: Record<string, unknown>;
}
export interface ScanSnapshot {
  days: number;
  start: string;
  end: string;
  timezone: string;
  cutoff: string;
  useMemory: boolean;
  evidence: ScanEvidence[];
  facts: Record<string, number>;
}
export interface ScanFinding {
  id: string;
  title: string;
  observation: string;
  refs: string[];
  alternatives: string[];
  suggestion: string;
}
export interface ScanResult {
  summary: string;
  limitations: string[];
  findings: ScanFinding[];
}
export interface ScanFeedback {
  findingId: string;
  state: "accepted" | "rejected";
  revision: number;
}
export interface ScanProposal {
  id: string;
  scanId: string;
  findingId: string;
  tasks: QuestDraft[];
  status: "pending" | "approved" | "rejected";
  revision: number;
  createdAt: string;
}
export interface WeaknessScan {
  id: string;
  requestKey: string;
  snapshot: ScanSnapshot;
  result: ScanResult;
  memoryToken: string | null;
  createdAt: string;
  feedback: ScanFeedback[];
  proposals: ScanProposal[];
}
