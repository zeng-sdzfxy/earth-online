import type { AttributeKey } from "../shared.ts";
export interface EventOffer {
  key: string;
  title: string;
  kind: "explore" | "challenge" | "rest";
  description: string;
  attribute: AttributeKey;
  minutes: 5;
  exp: 15;
  coins: 5;
}
export interface RandomEventRecord {
  id: string;
  status: "pending" | "accepted" | "rejected";
  localDate: string;
  nextEligibleDay: string;
  offer: EventOffer;
  source: {
    algorithm: "node:crypto.randomInt";
    version: 1;
    index: number;
    catalog: EventOffer[];
    timezone: string;
    intervalDays: 1 | 3 | 7;
  };
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  taskId: string | null;
  decidedAt: string | null;
  reason: string;
  task: {
    scheduledDate: string | null;
    archived: boolean;
    completed: boolean;
  } | null;
}
export interface RandomEventState {
  revision: number;
  today: string;
  now: string;
  settings: { enabled: boolean; intervalDays: 1 | 3 | 7 };
  nextEligibleDay: string | null;
  budget: { available: number | null; used: number; remaining: number | null };
  records: RandomEventRecord[];
  history: {
    revision: number;
    operation: unknown;
    result: unknown;
    createdAt: string;
  }[];
}
