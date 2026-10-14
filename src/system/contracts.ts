export const FEATURE_LEVELS = {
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
