export type InterestHorizon = "try" | "sustain" | "decline" | null;
export interface InterestAnswers {
  domains: Record<
    string,
    { preference: number | null; horizon: InterestHorizon }
  >;
  activities: string[];
  weeklyMinutes: number | null;
  sessionMinutes: number | null;
}
export interface InterestResult {
  methodVersion: "exploration_v1";
  generatedAt: string;
  source: string;
  limitations: string;
  tags: {
    domain: string;
    label: string;
    preference: number | null;
    horizon: InterestHorizon;
  }[];
  candidates: {
    domain: string;
    title: string;
    activity: string;
    minutes: number;
    basis: string;
    route: string;
    observe: string;
  }[];
  remainingMinutes: number | null;
  explanation: string;
}
export interface InterestRecord {
  id: string;
  status: "draft" | "confirmed" | "superseded" | "withdrawn";
  catalogVersion: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}
export interface InterestCatalog {
  version: 1;
  title: string;
  source: string;
  domains: { key: string; label: string; example: string }[];
  activities: { key: string; label: string; instruction: string }[];
}
export interface InterestState {
  revision: number;
  currentId: string | null;
  records: InterestRecord[];
  catalog: InterestCatalog;
}
export interface InterestDetail {
  record: InterestRecord;
  versions: {
    version: number;
    answers: InterestAnswers;
    result: InterestResult;
    catalog: InterestCatalog;
    createdAt: string;
  }[];
}
