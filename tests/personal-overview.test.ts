import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createStore } from "../server/store.ts";
import { PersonalOverview } from "../src/system/PersonalOverview.tsx";
import { ATTRIBUTES } from "../src/shared.ts";
import type { SystemProfile } from "../src/system/contracts.ts";
function fixture() {
  const store = createStore(":memory:", () => new Date("2026-11-04T04:00:00Z"));
  const user = store.createUser({
    nickname: "面板验证",
    password: "Overview-isolated-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 0, language: 67 },
  });
  return { store, user, data: store.dashboard(user.id) };
}
test("personal overview shows nine main cards while retaining grouped values, zeros and unknown scores", () => {
  const f = fixture();
  try {
    const html = renderToStaticMarkup(
      createElement(PersonalOverview, { data: f.data, profile: null }),
    );
    for (const a of ATTRIBUTES) assert.ok(html.includes(a.name), a.name);
    assert.equal((html.match(/data-attribute=/g) ?? []).length, 9);
    assert.match(
      html,
      /data-attribute="learning"[\s\S]*?当前能力<\/span><strong>0<\//,
    );
    assert.ok(html.includes("未评估"));
    assert.ok(html.includes("练习经验"));
  } finally {
    f.store.close();
  }
});
test("initial assessment and latest score remain separate and rendering never rewrites account data", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id);
    const profile = {
      assessment: {
        attributes: { learning: { score: 82, reason: "旧调查依据" } },
      },
      talent: { name: "持续探索" },
      routeStatus: "approved",
    } as unknown as SystemProfile;
    const html = renderToStaticMarkup(
      createElement(PersonalOverview, { data: f.data, profile }),
    );
    assert.match(html, /初始评估<[^>]*>82<\//);
    assert.match(html, /当前能力<\/span><strong>0<\//);
    assert.ok(html.includes("旧调查依据"));
    assert.ok(html.includes("持续探索"));
    assert.deepEqual(f.store.exportData(f.user.id), before);
  } finally {
    f.store.close();
  }
});
test("fresh registration exposes initialization without inventing initial values", () => {
  const f = fixture();
  try {
    const html = renderToStaticMarkup(
      createElement(PersonalOverview, { data: f.data, profile: null }),
    );
    assert.ok(html.includes('href="#system"'));
    assert.ok(html.includes("填写初始调查"));
    assert.ok(!html.includes("初始评估</span><strong>50"));
  } finally {
    f.store.close();
  }
});

test("personal overview exposes real balance, earned honors, title and awakening without inventing awards", () => {
  const f = fixture();
  try {
    f.data.stats.coins = 127;
    f.data.achievements = [
      {
        key: "earned",
        name: "七日同行",
        kind: "count",
        description: "已获得的合成荣誉",
        target: 7,
        progress: 7,
        unlocked: true,
        unlockedAt: "2026-11-04",
      },
      {
        key: "locked",
        name: "未获得的称号",
        kind: "count",
        description: "未获得",
        target: 30,
        progress: 7,
        unlocked: false,
        unlockedAt: null,
      },
    ];
    const profile = {
      assessment: null,
      talent: {
        name: "坚心行者",
        rank: "B",
        bonusPercent: 5,
        description: "持续行动的合成天赋",
      },
    } as unknown as SystemProfile;
    const html = renderToStaticMarkup(
      createElement(PersonalOverview, { data: f.data, profile }),
    );
    assert.ok(html.includes("127"));
    assert.ok(html.includes("个人称号"));
    assert.ok(html.includes("七日同行"));
    assert.ok(html.includes("坚心行者"));
    assert.ok(html.includes("已获成就"));
    assert.ok(!html.includes("未获得的称号"));
  } finally {
    f.store.close();
  }
});

test("language and resilience remain separately recorded subitems without changing or averaging main scores", () => {
  const f = fixture();
  try {
    const before = f.store.exportData(f.user.id);
    const html = renderToStaticMarkup(
      createElement(PersonalOverview, { data: f.data, profile: null }),
    );
    assert.equal((html.match(/data-subattribute=/g) ?? []).length, 2);
    assert.ok(html.includes('data-subattribute="language"'));
    assert.ok(html.includes('data-subattribute="mindset"'));
    assert.ok(!html.includes('data-attribute="language"'));
    assert.ok(!html.includes('data-attribute="mindset"'));
    assert.match(html, /data-subattribute="language"[\s\S]*?67/);
    assert.match(
      html,
      /data-attribute="learning"[\s\S]*?当前能力<\/span><strong>0<\//,
    );
    assert.deepEqual(f.store.exportData(f.user.id), before);
  } finally {
    f.store.close();
  }
});
