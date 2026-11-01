import { shiftDate } from "../domain/rules.ts";

// Persisted local dates are the facts; never reinterpret old timestamps in a new zone.
export function actionStreak(dates: Iterable<string>, today: string) {
  const days = [...new Set(dates)]
    .filter(
      (day) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        day <= today &&
        Number.isFinite(Date.parse(`${day}T12:00:00Z`)) &&
        new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day,
    )
    .sort();
  let run = 0,
    longestStreak = 0,
    previous: string | null = null;
  for (const day of days) {
    run = previous && shiftDate(previous, 1) === day ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }
  const lastActionDate = days.at(-1) ?? null;
  const streak =
    lastActionDate === today || lastActionDate === shiftDate(today, -1)
      ? run
      : 0;
  return { streak, longestStreak, lastActionDate };
}
