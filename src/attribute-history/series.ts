import type { HistoryRecord } from "./contracts.ts";
// Operate on unfiltered records so a hidden method cannot be bridged.
export function comparableLinks(
  records: HistoryRecord[],
): [HistoryRecord, HistoryRecord][] {
  return records.slice(1).flatMap((current, index) => {
    const previous = records[index];
    return previous.comparable &&
      current.comparable &&
      previous.method === current.method &&
      previous.comparisonKey === current.comparisonKey
      ? [[previous, current] as [HistoryRecord, HistoryRecord]]
      : [];
  });
}
