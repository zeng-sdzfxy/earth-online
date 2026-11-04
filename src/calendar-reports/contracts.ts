export type CalendarSelection =
  | { kind: "week" | "month"; anchor: string }
  | { kind: "custom"; start: string; end: string };
export interface CalendarWindow {
  selection: CalendarSelection;
  start: string;
  requestedEnd: string;
  end: string;
  timezone: string;
  today: string;
  days: number;
  requestedDays: number;
  partial: boolean;
}
export interface CalendarTask {
  id: string;
  title: string;
  attribute: string;
  scheduledDate: string | null;
  minutes: number;
  origin: string;
  archived: number;
  createdAt: string;
}
export interface CalendarCompletion {
  id: string;
  taskId: string;
  title: string;
  attribute: string;
  localDate: string;
  completedAt: string;
  revision: number;
  minutes: number;
}
export interface CalendarLedger {
  id: string;
  source: string;
  exp: number;
  coins: number;
  practice: number;
  attribute: string | null;
  localDate: string;
  createdAt: string;
  ruleVersion: number;
}
export interface CalendarObservation {
  id: string;
  attribute: string;
  score: number;
  source: string;
  savedAt: string;
  localDate: string;
  definitionVersion: number | null;
  definitionJson: string | null;
}
export interface CalendarSnapshot {
  ruleVersion: "calendar_facts_v1";
  window: CalendarWindow;
  cutoff: string;
  fingerprint: string;
  facts: {
    validCompletions: number;
    activeDays: number;
    scheduledTasks: number;
    plannedMinutes: number;
    netExp: number;
    netCoins: number;
    practiceByAttribute: Record<string, number>;
    observations: number;
  };
  activity: {
    date: string;
    completions: number;
    netExp: number;
    netCoins: number;
  }[];
  evidence: {
    tasks: CalendarTask[];
    completions: CalendarCompletion[];
    ledger: CalendarLedger[];
    observations: CalendarObservation[];
  };
  omittedUnknownTimes: { observations: number };
  limitations: string[];
}
export interface CalendarDocument {
  id: string;
  createdAt: string;
  snapshot: CalendarSnapshot;
}
export interface CalendarHistory {
  today: string;
  timezone: string;
  limit: 100;
  reports: { id: string; createdAt: string; window: CalendarWindow }[];
}
