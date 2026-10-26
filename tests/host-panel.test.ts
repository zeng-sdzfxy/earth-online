import { test } from "node:test";
import assert from "node:assert/strict";
import {
  coreTalents,
  hostVerdict,
  scanFrame,
} from "../src/system/host-panel.ts";

test("nine displayed talents retain original assessment and merge emotional evidence without rewriting it", () => {
  const input = Object.fromEntries(
    [
      "learning",
      "professional",
      "math",
      "language",
      "execution",
      "fitness",
      "social",
      "emotional",
      "decision",
      "finance",
      "mindset",
    ].map((key, i) => [key, { score: 40 + i * 5, reason: key + " evidence" }]),
  );
  const snapshot = structuredClone(input);
  const talents = coreTalents(input);
  assert.equal(talents.length, 9);
  assert.deepEqual(
    talents.map((x) => x.name),
    [
      "学习能力",
      "专业能力",
      "数理逻辑",
      "执行力",
      "身体素质",
      "社交能力",
      "情绪心性",
      "决策能力",
      "财务素养",
    ],
  );
  assert.equal(talents[6].score, 83);
  assert.match(talents[6].reason, /emotional evidence/);
  assert.match(talents[6].reason, /mindset evidence/);
  assert.match(talents[0].reason, /language evidence/);
  assert.equal(talents[2].region, "head");
  assert.equal(talents[6].region, "chest");
  assert.equal(talents[3].region, "limbs");
  assert.deepEqual(input, snapshot);
});

test("missing and invalid scores remain unknown and cannot manufacture a rating", () => {
  const talents = coreTalents({
    learning: { score: 101, reason: "bad" },
    emotional: { score: 80, reason: "one only" },
  });
  assert.equal(talents[0].score, null);
  assert.equal(talents[6].score, null);
  assert.equal(hostVerdict(talents).grade, "待评估");
  assert.ok(talents.every((x) => !Number.isNaN(x.score)));
});

test("verdict references actual relative strengths and weaknesses", () => {
  const input = Object.fromEntries(
    [
      "learning",
      "professional",
      "math",
      "language",
      "execution",
      "fitness",
      "social",
      "emotional",
      "decision",
      "finance",
      "mindset",
    ].map((key) => [
      key,
      { score: key === "math" ? 45 : 84, reason: "evidence" },
    ]),
  );
  const verdict = hostVerdict(coreTalents(input));
  assert.equal(verdict.grade, "良");
  assert.match(verdict.comment, /数理逻辑/);
  assert.match(verdict.comment, /学习能力/);
});

test("single scan waits 800ms, travels downward once, then settles; reduced motion completes immediately", () => {
  assert.equal(scanFrame(799).phase, "intro");
  assert.equal(scanFrame(800).phase, "scanning");
  assert.ok(scanFrame(850).height > scanFrame(3000).height);
  assert.equal(scanFrame(4000).phase, "complete");
  assert.equal(scanFrame(5600).phase, "idle");
  assert.equal(scanFrame(90000).height, -1.6);
  assert.equal(scanFrame(0, true).phase, "idle");
  assert.equal(scanFrame(0, true).progress, 1);
});
