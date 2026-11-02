import { test } from "node:test";
import assert from "node:assert/strict";
import { comparableLinks } from "../src/attribute-history/series.ts";
import type { HistoryRecord } from "../src/attribute-history/contracts.ts";
const row = (
  id: string,
  method: HistoryRecord["method"],
  comparable: boolean,
) =>
  ({
    id,
    method,
    comparable,
    score: 0,
    savedAt: "2026-11-01T00:00:00Z",
    source: method,
    localDate: "2026-11-01",
    observedAt: null,
    methodBasis: "",
    methodChanged: false,
  }) satisfies HistoryRecord;
test("trend links only adjacent comparable self reports and never bridges filtered methods", () => {
  const records = [
    row("a", "self_report", true),
    row("b", "self_report", true),
    row("c", "ai_initial_v1", false),
    row("d", "self_report", true),
    row("e", "legacy", false),
    row("f", "self_report", true),
    row("g", "self_report", true),
  ];
  assert.deepEqual(
    comparableLinks(records).map(([a, b]) => [a.id, b.id]),
    [
      ["a", "b"],
      ["f", "g"],
    ],
  );
});
