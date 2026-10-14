export const FEATURE_LEVELS = {
  system: 1,
  dashboard: 1,
  tasks: 1,
  goals: 1,
  settings: 1,
  feedback: 1,
  growth: 3,
  reports: 3,
  achievements: 3,
  rewards: 5,
  skills: 10,
  decision: 20,
} as const;
export type FeatureKey = keyof typeof FEATURE_LEVELS;
export function featureAccess(level: number) {
  return Object.fromEntries(
    Object.entries(FEATURE_LEVELS).map(([key, requiredLevel]) => [
      key,
      { requiredLevel, unlocked: level >= requiredLevel },
    ]),
  ) as Record<FeatureKey, { requiredLevel: number; unlocked: boolean }>;
}

export interface InterviewAnswers {
  scales: Record<string, number>;
  direction: string;
  background: string;
  interests: string;
  constraints: string;
  availableMinutes: number;
  sleepHours: number;
}
export interface InitialAssessment {
  summary: string;
  attributes: Record<string, { score: number; reason: string }>;
  talent: {
    name: string;
    description: string;
    attribute: string;
    strength: number;
  };
  route: {
    title: string;
    description: string;
    horizon: string;
    steps: string[];
  };
}
export interface Awakening {
  name: string;
  description: string;
  attribute: string;
  analysis: number;
  lottery: number;
  quality: number;
  rank: string;
  bonusPercent: number;
}
export interface SystemProfile {
  routeProposalId: string;
  answers: InterviewAnswers | null;
  assessment: InitialAssessment | null;
  talent: Awakening | null;
  routeStatus: string;
  goalId: string | null;
}
export interface QuestDraft {
  title: string;
  attribute: string;
  difficulty: "easy" | "normal" | "hard";
  minutes: number;
  rationale: string;
}
export interface SystemState {
  profile: SystemProfile;
  ai: { configured: boolean; region: string; model: string; source: string };
  messages: { id: string; role: string; content: string; created_at: string }[];
}
