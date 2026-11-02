export interface MonitorRun {
  id: string;
  status: "running" | "success" | "failed" | "cancelled";
  trigger: "manual" | "scheduled";
  period: string;
  startedAt: string;
  finishedAt: string | null;
  newCount: number;
  error: string;
  leaseUntil: string;
}
export interface ResearchNotification {
  id: string;
  kind: "releases" | "failure";
  message: string;
  createdAt: string;
  readAt: string | null;
}
export interface MonitorState {
  revision: number;
  enabled: boolean;
  sources: string[];
  timezone: string;
  schedule: string;
  runs: MonitorRun[];
  notifications: ResearchNotification[];
  catalog: { key: string; name: string; repo: string; scope: string }[];
}
