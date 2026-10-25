import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { usageText } = require("../desktop/pet/chat-view.js");
test("unknown prices never appear as zero; known partial estimates and reminders remain labelled", () => {
  const unknown = usageText({
    available: true,
    month: { calls: 1, priced: 0, unknown: 1, estimatedCny: 0 },
    monthlyReminderCny: null,
  });
  assert.match(unknown, /待确认/);
  assert.doesNotMatch(unknown, /¥0/);
  assert.match(unknown, /提醒金额未填写/);
  const known = usageText({
    available: true,
    month: { calls: 2, priced: 1, unknown: 1, estimatedCny: 0.25 },
    monthlyReminderCny: 0.1,
    reminderReached: true,
  });
  assert.match(known, /已知部分估算¥0.2500/);
  assert.match(known, /仍可继续使用/);
});
