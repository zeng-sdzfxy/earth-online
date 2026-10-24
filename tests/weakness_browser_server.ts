import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { SystemService } from "../server/system/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
const dir = `artifacts/a005/browser-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
let now = new Date();
const path = dir + "/test.sqlite",
  store = createStore(path, () => now),
  user = store.createUser({
    nickname: "扫描验收",
    password: "Weakness-preview-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 45 },
  });
let configured = true;
const provider = {
  status: () => ({
    configured,
    region: "test",
    model: "isolated",
    source: "test",
  }),
  chat: async () => "unused",
  json: async (instruction: string, context: unknown) => {
    await new Promise((r) => setTimeout(r, 350));
    if (instruction.includes("tasks"))
      return {
        tasks: [
          {
            title: "十分钟复习",
            attribute: "learning",
            difficulty: "easy",
            minutes: 10,
            rationale: "先尝试缩小计划范围，再看是否更容易坚持（模拟）",
          },
        ],
      };
    const snapshot = (context as any).snapshot;
    return {
      summary: "尝试一次小范围调整，不能把有限记录解释为永久弱点（模拟）。",
      limitations: [
        "计划时长不是实际耗时，完成时间不是学习时段。",
        "自评和授权推断不等于客观测量。",
      ],
      findings: [
        {
          id: "finding-1",
          title: "试着缩小今日行动范围",
          observation: "目前记录有限，可以把更小的行动作为一次验证（模拟）。",
          refs: [snapshot.evidence[0].id],
          alternatives: [
            "近期其他安排可能影响完成情况。",
            "任务难度与时间预估也可能不匹配。",
          ],
          suggestion: "尝试十分钟复习，再观察是否适合自己（模拟）。",
        },
      ],
    };
  },
};
store.system.saveAnswers(user.id, {
  scales: {},
  direction: "学习",
  background: "基础",
  interests: "",
  constraints: "保持休息",
  availableMinutes: 45,
  sleepHours: 8,
});
store.system.saveAssessment(user.id, {
  summary: "模拟",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "模拟" }]),
  ),
  talent: {
    name: "模拟",
    description: "模拟",
    attribute: "learning",
    strength: 60,
  },
  route: {
    title: "稳定学习",
    description: "保留原主线",
    horizon: "三个月",
    steps: ["学习", "实践"],
  },
});
const system = new SystemService(store, provider, () => 60);
system.awaken(user.id);
system.approveRoute(user.id);
const day = store.dashboard(user.id).today;
store.issueQuests(
  user.id,
  [
    {
      title: "已完成行动",
      attribute: "learning",
      difficulty: "easy",
      minutes: 10,
      rationale: "模拟原行动",
    },
    {
      title: "原今日未完成行动",
      attribute: "learning",
      difficulty: "easy",
      minutes: 15,
      rationale: "模拟原计划",
    },
  ],
  day,
  "",
  store.system.profile(user.id).goalId ?? undefined,
);
store.completeTask(
  user.id,
  store.dashboard(user.id).tasks.find((t) => t.title === "已完成行动")!.id,
);
const app = createApp(store, { aiProvider: provider });
function unlock() {
  const db = new DatabaseSync(path);
  if (!db.prepare("SELECT id FROM ledger WHERE source='fixture:lv3'").get())
    db.prepare(
      "INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES(?,?,?,300,0,?,?)",
    ).run(randomUUID(), user.id, "fixture:lv3", day, now.toISOString());
  db.close();
}
app.post("/_test/unlock", (_req, res) => {
  unlock();
  res.json({ ok: true });
});
app.post("/_test/change", (_req, res) => {
  store.createTask(user.id, {
    title: "新出现的行动",
    type: "side",
    attribute: "learning",
    difficulty: "easy",
  });
  res.json({ ok: true });
});
app.post("/_test/model/off", (_req, res) => {
  configured = false;
  res.json({ ok: true });
});
if (process.argv.includes("--preview")) {
  unlock();
  app.get("/", (_req, res) =>
    res
      .type("html")
      .send(
        readFileSync(resolve("dist/index.html"), "utf8").replace(
          "<body>",
          '<body><div style="position:fixed;bottom:12px;right:12px;z-index:9999;padding:10px 16px;background:#30261b;color:#ffe0a6;border:1px solid #a2834b;border-radius:8px;font:12px sans-serif">独立模拟演示 · 不调用真实模型 · 与正式账号无关</div>',
        ),
      ),
  );
}
app.use(express.static(resolve("dist")));
app.listen(3118, "127.0.0.1", () =>
  console.log("Isolated weakness preview 3118"),
);
