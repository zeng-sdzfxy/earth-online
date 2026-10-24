import type { ReactNode } from "react";
import type { Dashboard, User } from "../shared.ts";
export interface PageProps {
  data: Dashboard;
  stats: Dashboard["stats"];
  user: User;
  busy: boolean;
  sectionTitle: (
    title: string,
    description: string,
    action?: ReactNode,
  ) => ReactNode;
  dateTime: (date: string) => string;
  mutate: (path: string, body: unknown, message: string) => Promise<boolean>;
  openAssessment: () => void;
  setModal: (kind: "reward" | "assessment" | null) => void;
  period: number;
  setPeriod: (period: number) => void;
  navigate: (page: "system") => void;
  logout: () => Promise<void>;
}
