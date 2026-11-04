import { ATTRIBUTES } from "../src/shared.ts";
import express from "express";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/weekly-actions/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
let now = new Date();
const store = createStore(dir + "/test.sqlite", () => now),
  user = store.createUser({
    nickname: "个人日程 · 隔离账号",
    password: "Weekly-preview-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 42 },
  }),
  db = new DatabaseSync(dir + "/test.sqlite");
const goalId = randomUUID();
db.prepare(
  "INSERT INTO goals(id,user_id,title,description,target_date,created_at) VALUES(?,?,?,'仅隔离验证','',?)",
).run(goalId, user.id, "合成主线", now.toISOString());
const answers = {
  scales: {},
  direction: "合成探索",
  background: "合成背景",
  interests: "合成兴趣",
  constraints: "仅隔离验证",
  availableMinutes: 30,
  sleepHours: 7,
};
const assessment = {
  summary: "合成初始档案，不代表本人",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score: 42, reason: "合成" }]),
  ),
  talent: {
    name: "合成线索",
    description: "合成",
    attribute: "learning",
    strength: 0,
  },
  route: {
    title: "合成主线",
    description: "仅隔离验证",
    horizon: "未来",
    steps: ["合成练习"],
  },
};
const talent = {
  ruleVersion: 2,
  name: "合成NONE",
  description: "合成",
  attribute: "learning",
  analysis: 0,
  lottery: 0,
  quality: 0,
  rank: "NONE",
  bonusPercent: 0,
};
db.prepare(
  "INSERT INTO system_profiles(user_id,answers_json,assessment_json,talent_json,route_status,goal_id,updated_at) VALUES(?,?,?,?,'approved',?,?)",
).run(
  user.id,
  JSON.stringify(answers),
  JSON.stringify(assessment),
  JSON.stringify(talent),
  goalId,
  now.toISOString(),
);
const mainApp = createApp(store, {
  aiProvider: {
    status: () => ({
      configured: true,
      model: "isolated-mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "隔离演示，不调用外部模型",
    json: async (instruction) =>
      instruction.includes("tasks:[")
        ? {
            tasks: [
              {
                title: "合成周练习",
                difficulty: "easy",
                attribute: "learning",
                minutes: 30,
                reason: "本周练习依据",
              },
            ],
          }
        : instruction.includes("changes:")
          ? {
              changes: [
                {
                  attribute: "learning",
                  score: 43,
                  reason: "具体行动表现改进",
                  limitations: "本人合成自述，不是客观测量",
                },
              ],
            }
          : {
              difficulty: "normal",
              reason: "合成独立完成结果充分",
              duplicateTaskId: null,
            },
  },
});
const app = express();
app.use(express.json());
app.post("/test/day", (req, res) => {
  now = new Date(String(req.body.day) + "T04:00:00Z");
  res.json({ day: now.toISOString() });
});
app.use(mainApp);
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
writeFileSync(
  "artifacts/weekly-actions/runtime.json",
  JSON.stringify(
    { pid: process.pid, dir, url: "http://127.0.0.1:3175/#tasks" },
    null,
    2,
  ),
);
const server = app.listen(3175, "127.0.0.1", () =>
  console.log(`Bug tickets isolated http://127.0.0.1:3175/#tasks; ${dir}`),
);
process.on("SIGTERM", () =>
  server.close(() => {
    db.close();
    store.close();
    process.exit(0);
  }),
);
