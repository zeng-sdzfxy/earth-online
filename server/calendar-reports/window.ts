import { z } from "zod";
import { dateInZone, shiftDate } from "../domain/rules.ts";
import { DomainError } from "../domain/error.ts";
import type { CalendarWindow } from "../../src/calendar-reports/contracts.ts";
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const n = Date.parse(s + "T12:00:00Z");
    return (
      Number.isFinite(n) &&
      new Date(n).toISOString().slice(0, 10) === s &&
      s >= "0001-01-01"
    );
  }, "日期不存在");
export const calendarSelection = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("week"), anchor: day }).strict(),
  z.object({ kind: z.literal("month"), anchor: day }).strict(),
  z.object({ kind: z.literal("custom"), start: day, end: day }).strict(),
]);
const span = (start: string, end: string) =>
  Math.round(
    (Date.parse(end + "T12:00:00Z") - Date.parse(start + "T12:00:00Z")) /
      86400000,
  ) + 1;
export function resolveCalendarWindow(
  raw: unknown,
  timezone: string,
  now: Date,
): CalendarWindow {
  const selection = calendarSelection.parse(raw),
    today = dateInZone(now, timezone);
  let start: string, requestedEnd: string;
  if (selection.kind === "custom") {
    start = selection.start;
    requestedEnd = selection.end;
    if (start > requestedEnd || requestedEnd > today)
      throw new DomainError("自选日期须起止有序且不晚于当地今天");
  } else {
    if (selection.anchor > today)
      throw new DomainError("周期参考日期不能晚于当地今天");
    if (selection.kind === "week") {
      const weekday = new Date(selection.anchor + "T12:00:00Z").getUTCDay();
      start = shiftDate(selection.anchor, -((weekday + 6) % 7));
      requestedEnd = shiftDate(start, 6);
    } else {
      start = selection.anchor.slice(0, 7) + "-01";
      const end = new Date(start + "T12:00:00Z");
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      requestedEnd = end.toISOString().slice(0, 10);
    }
  }
  const requestedDays = span(start, requestedEnd);
  if (requestedDays > 366) throw new DomainError("报告窗口最多366个当地日");
  const end = requestedEnd > today ? today : requestedEnd;
  return {
    selection,
    start,
    requestedEnd,
    end,
    timezone,
    today,
    days: span(start, end),
    requestedDays,
    partial: requestedEnd > today,
  };
}
