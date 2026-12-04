import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { SystemService, interviewSchema } from "../server/system/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import {
  CHOICE_QUESTIONS,
  QUICK_CHOICE_QUESTIONS,
  WRITTEN_QUESTIONS,
} from "../src/system/questionnaire.ts";
import { gradeFromRoll } from "../src/system/talent.ts";
const answers = {
  questionnaireVersion: 2,
  scales: Object.fromEntries(ATTRIBUTES.map((a) => [a.key, 2])),
  choices: Object.fromEntries(CHOICE_QUESTIONS.map((q) => [q.id, 2])),
  written: Object.fromEntries(
    WRITTEN_QUESTIONS.map((q) => [
      q.id,
      "我最近完成了一项具体练习，先拆分步骤，再记录结果并反思困难。",
    ]),
  ),
  direction: "学习编程",
  background: "初学者",
  interests: "软件",
  constraints: "",
  availableMinutes: 30,
  sleepHours: 7,
};
const assessment = {
  summary: "测试",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "测试依据" }]),
  ),
  talent: {
    name: "循序探索者",
    description: "通过小项目积累专业能力",
    attribute: "professional",
    strength: 80,
  },
  route: {
    title: "完成项目",
    description: "建立作品",
    horizon: "三个月",
    steps: ["学习基础", "完成项目"],
  },
};
async function fixture(roll: number) {
  let now = new Date("2026-10-14T01:00:00Z");
  const store = createStore(":memory:", () => now);
  const user = store.createUser({
    nickname: "宿主",
    password: "test-password-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  let draws = 0;
  const service = new SystemService(
    store,
    {
      status: () => ({
        configured: true,
        region: "beijing",
        model: "test",
        source: "test",
      }),
      json: async () => assessment,
      chat: async () => "",
    },
    () => {
      draws++;
      return roll;
    },
    () => now,
  );
  await service.assess(user.id, answers);
  return {
    store,
    user,
    service,
    draws: () => draws,
    nextDay: () => {
      now = new Date(now.getTime() + 86400000);
    },
  };
}
test("v2 interview requires 33 scenario choices and eleven detailed answers; drafts do not invent evidence", () => {
  assert.equal(CHOICE_QUESTIONS.length, 33);
  assert.equal(WRITTEN_QUESTIONS.length, 11);
  assert.ok(interviewSchema.safeParse(answers).success);
  assert.ok(
    interviewSchema.safeParse({ ...answers, scales: undefined }).success,
  );
  assert.equal(
    interviewSchema.safeParse({ ...answers, written: {} }).success,
    false,
  );
  assert.equal(
    interviewSchema.safeParse({ ...answers, choices: {} }).success,
    false,
  );
  assert.equal(
    interviewSchema.safeParse({
      ...answers,
      written: { ...answers.written, learning: "好" },
    }).success,
    false,
  );
});
test("v3 starts with two choices per ability and accepts optional follow-up evidence", () => {
  assert.equal(QUICK_CHOICE_QUESTIONS.length, 22);
  const choices = Object.fromEntries(
    QUICK_CHOICE_QUESTIONS.map((q) => [q.id, 4]),
  );
  for (const { key } of ATTRIBUTES)
    assert.equal(
      QUICK_CHOICE_QUESTIONS.filter((q) => q.attribute === key).length,
      2,
    );
  const quick = {
    ...answers,
    questionnaireVersion: 3,
    choices,
    written: undefined,
  };
  assert.ok(interviewSchema.safeParse(quick).success);
  assert.ok(
    interviewSchema.safeParse({
      ...quick,
      written: { learning: "做了一次练习" },
    }).success,
  );
  assert.ok(
    !interviewSchema.safeParse({ ...quick, written: { unknown: "跨维度内容" } })
      .success,
  );
  assert.ok(
    !interviewSchema.safeParse({ ...quick, choices: answers.choices }).success,
  );
  delete choices[QUICK_CHOICE_QUESTIONS[0].id];
  assert.ok(!interviewSchema.safeParse(quick).success);
});
test("grade probabilities have exact 50/25/14/7/3/1 weights and higher grades are rarer", () => {
  const counts: Record<string, number> = {};
  for (let i = 0; i < 10000; i++) {
    const g = gradeFromRoll(i / 100);
    counts[g] = (counts[g] ?? 0) + 1;
  }
  assert.deepEqual(counts, {
    NONE: 5000,
    D: 2500,
    C: 1400,
    B: 700,
    A: 300,
    S: 100,
  });
  assert.throws(() => gradeFromRoll(100));
});
test("no-talent result persists, does not reroll and still allows route approval", async () => {
  const f = await fixture(20);
  const first = f.service.awaken(f.user.id);
  assert.equal(first.rank, "NONE");
  assert.equal(first.bonusPercent, 0);
  assert.deepEqual(f.service.awaken(f.user.id), first);
  assert.equal(f.draws(), 1);
  f.service.approveRoute(f.user.id);
  assert.equal(f.store.dashboard(f.user.id).goals.length, 1);
  f.store.close();
});
test("special challenge advances once per local day; duplicate request cannot advance twice; foreign proof rejected", async () => {
  const f = await fixture(20);
  f.service.awaken(f.user.id);
  const challenge = f.service.startTalentChallenge(f.user.id);
  assert.equal(f.service.startTalentChallenge(f.user.id).id, challenge.id);
  assert.throws(() =>
    f.service.recordTalentStep(
      f.user.id,
      "foreign",
      "这是一份足够长的测试行动记录，包含具体过程与结果。",
    ),
  );
  for (let i = 0; i < 3; i++) {
    f.service.recordTalentStep(
      f.user.id,
      challenge.id,
      "我完成了二十分钟的专业练习，保存作品并总结了一个具体问题。",
    );
    f.service.recordTalentStep(
      f.user.id,
      challenge.id,
      "相同日期重试不能增加进度，也不能重复发放天赋奖励。",
    );
    if (i < 2) f.nextDay();
  }
  assert.equal(f.service.state(f.user.id).profile.talent?.rank, "D");
  assert.equal(f.service.state(f.user.id).profile.talent?.bonusPercent, 2);
  assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
  assert.equal(
    f.service.state(f.user.id).profile.talentGrowth?.completedSteps,
    3,
  );
  assert.equal(
    f.store.exportData(f.user.id).tables.talent_challenge_steps.length,
    3,
  );
  f.store.close();
});
test("S rank rejects further upgrade and grade affects new reward snapshots only", async () => {
  const f = await fixture(99.5);
  f.service.awaken(f.user.id);
  assert.equal(f.service.state(f.user.id).profile.talent?.rank, "S");
  assert.throws(() => f.service.startTalentChallenge(f.user.id), /最高/);
  f.service.approveRoute(f.user.id);
  f.store.issueQuests(
    f.user.id,
    [
      {
        title: "练习",
        attribute: "professional",
        difficulty: "normal",
        minutes: 10,
        rationale: "测试",
      },
    ],
    f.store.dashboard(f.user.id).today,
    "",
  );
  assert.equal(f.store.dashboard(f.user.id).tasks[0].exp, 34);
  f.store.close();
});

test("D through S upgrades preserve original draw and issued rewards; each new stage has higher effort", async () => {
  const f = await fixture(60);
  f.service.awaken(f.user.id);
  f.service.approveRoute(f.user.id);
  f.store.issueQuests(
    f.user.id,
    [
      {
        title: "原任务",
        attribute: "professional",
        difficulty: "hard",
        minutes: 10,
        rationale: "测试",
      },
    ],
    f.store.dashboard(f.user.id).today,
    "",
  );
  const original = f.store.dashboard(f.user.id).tasks[0];
  assert.equal(original.exp, 61);
  for (const [target, required] of [
    ["C", 5],
    ["B", 8],
    ["A", 12],
    ["S", 20],
  ] as const) {
    const challenge = f.service.startTalentChallenge(f.user.id);
    assert.equal(challenge.requiredSteps, required);
    for (let i = 0; i < required; i++) {
      f.service.recordTalentStep(
        f.user.id,
        challenge.id,
        "我完成了一次有过程和作品的专业练习，并记录结果和改进方法。",
      );
      f.nextDay();
    }
    assert.equal(f.service.state(f.user.id).profile.talent?.rank, target);
  }
  const exported = f.store.exportData(f.user.id).tables as Record<
    string,
    Record<string, unknown>[]
  >;
  assert.equal(
    JSON.parse(String(exported.system_profiles[0].talent_json)).rank,
    "D",
  );
  assert.equal(f.draws(), 1);
  assert.equal(exported.tasks.find((t) => t.id === original.id)?.exp, 61);
  assert.equal(exported.talent_challenge_steps.length, 45);
  f.store.close();
});
test("supplemental assessment and draft preserve original answers, talent, goal and initial scores", async () => {
  const f = await fixture(60);
  f.service.awaken(f.user.id);
  f.service.approveRoute(f.user.id);
  const before = f.store.exportData(f.user.id).tables
    .system_profiles[0] as Record<string, unknown>;
  const updated = {
    ...answers,
    background: "新的学习经历，补充了最近的实际作品和困难",
  };
  f.service.saveDraft(f.user.id, updated);
  await f.service.assess(f.user.id, updated, true);
  await f.service.assess(f.user.id, updated, true);
  const after = f.store.exportData(f.user.id).tables as Record<
    string,
    Record<string, unknown>[]
  >;
  assert.equal(after.system_profiles[0].answers_json, before.answers_json);
  assert.equal(
    after.system_profiles[0].assessment_json,
    before.assessment_json,
  );
  assert.equal(after.system_profiles[0].talent_json, before.talent_json);
  assert.equal(after.goals.length, 1);
  assert.equal(after.assessment_revisions.length, 1);
  assert.equal(after.observations.length, 22);
  f.store.close();
});
