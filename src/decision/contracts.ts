export interface DecisionInput {
  question: string;
  options: { id: string; title: string; description: string }[];
  constraints: string;
  horizon: string;
  values: string;
}
export interface DecisionResult {
  summary: string;
  assumptions: string[];
  unknowns: string[];
  options: {
    optionId: string;
    advantages: string[];
    disadvantages: string[];
    risks: string[];
    longTermImpact: string[];
  }[];
  recommendation: {
    optionId: string | null;
    conditions: string[];
    reason: string;
    nextSteps: string[];
  };
}
export interface DecisionVersion {
  id: string;
  decisionId: string;
  version: number;
  requestKey: string;
  input: DecisionInput;
  result: DecisionResult;
  model: string;
  createdAt: string;
}
export interface DecisionSummary {
  id: string;
  question: string;
  version: number;
  createdAt: string;
}
export interface DecisionDetail {
  decisionId: string;
  versions: DecisionVersion[];
}
