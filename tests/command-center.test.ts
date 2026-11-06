import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readableAssessmentReason } from "../src/system/assessment-copy.ts";
import { PersonalOverview } from "../src/system/PersonalOverview.tsx";
import { createStore } from "../server/store.ts";
import { CHOICE_QUESTIONS } from "../src/system/questionnaire.ts";
test("assessment copy translates stored questionnaire field names while retaining factual content and technical names", () => {
  const raw =
    "written中你从零借助教程和AI完成Web应用上线；但learning_3选“直接照搬原答案”，learning_2为2，说明独立内化程度有限。";
  const text = readableAssessmentReason(raw);
  assert.ok(!/written|learning_[23]/.test(text));
  assert.ok(text.includes("经历问答"));
  assert.ok(text.includes("方法迁移"));
  assert.ok(text.includes("知识复述"));
  assert.ok(text.includes("为2"));
  assert.ok(text.includes("AI"));
  assert.ok(text.includes("Web"));
  assert.ok(text.includes("独立内化程度有限"));
  assert.equal(
    raw,
    "written中你从零借助教程和AI完成Web应用上线；但learning_3选“直接照搬原答案”，learning_2为2，说明独立内化程度有限。",
  );
});
test("all known choice identifiers become Chinese labels and formatting remains idempotent", () => {
  const text = readableAssessmentReason(
    CHOICE_QUESTIONS.map((q) => q.id).join("，"),
  );
  for (const q of CHOICE_QUESTIONS) assert.ok(!text.includes(q.id));
  assert.equal(readableAssessmentReason(text), text);
  assert.equal(
    readableAssessmentReason("React、AI、Web、learning_rate 不应被改写。"),
    "React、AI、Web、learning_rate 不应被改写。",
  );
});
test("identity and ability sections can be composed without duplicate names or scores and do not mutate stored data", () => {
  const store = createStore(":memory:", () => new Date("2026-11-05T04:00:00Z"));
  try {
    const user = store.createUser({
      nickname: "指挥中心测试",
      password: "Center-fixture-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    });
    const data = store.dashboard(user.id);
    const before = store.exportData(user.id);
    const identity = renderToStaticMarkup(
      createElement(PersonalOverview, {
        data,
        profile: null,
        section: "identity",
      }),
    );
    const abilities = renderToStaticMarkup(
      createElement(PersonalOverview, {
        data,
        profile: null,
        section: "abilities",
      }),
    );
    assert.ok(identity.includes("个人档案"));
    assert.ok(identity.includes("指挥中心测试"));
    assert.ok(identity.includes("个人称号"));
    assert.ok(identity.includes("系统币"));
    assert.ok(!identity.includes("data-attribute="));
    assert.equal((abilities.match(/data-attribute=/g) ?? []).length, 9);
    assert.ok(!abilities.includes("commander-profile"));
    assert.deepEqual(store.exportData(user.id), before);
  } finally {
    store.close();
  }
});
