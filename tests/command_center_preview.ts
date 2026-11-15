import { ATTRIBUTES } from "../src/shared.ts";
import express from "express";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const regression = process.argv.includes("--regression");
const port = Number(process.env.PREVIEW_PORT ?? (regression ? 3185 : 3184));
const dist = resolve(process.env.PREVIEW_DIST ?? "dist");
const dir = `artifacts/command-center/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
let now = new Date("2026-11-04T04:00:00Z");
const store = createStore(dir + "/test.sqlite", () => now),
  user = store.createUser({
    nickname: "林同学 · 隔离预览",
    password: "CommandCenter-preview-2026",
    timezone: "Asia/Shanghai",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, !regression && a.key === "math" ? 0 : 42]),
    ),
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
    ATTRIBUTES.map((a) => [
      a.key,
      {
        score: 42,
        reason:
          "written中你借助教程和AI完成Web应用；learning_3选先找共同结构，learning_2为2，仍需实践验证。",
      },
    ]),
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
  name: "天赋尚未觉醒",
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
// Synthetic level and balance only; never open the formal database.
for (let i = 0; !regression && i < 30; i++) {
  const task = store.createTask(user.id, {
    title: `隔离已完成练习${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  store.archiveTask(user.id, task.id);
}
store.createTask(user.id, {
  title: "读完一章书，整理一页笔记",
  type: "side",
  difficulty: "normal",
  attribute: "learning",
});
store.createTask(user.id, {
  title: "散步二十分钟",
  type: "side",
  difficulty: "easy",
  attribute: "fitness",
});
const mainApp = createApp(store, {
  aiProvider: {
    status: () => ({
      configured: true,
      model: "isolated-mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "隔离演示，不调用外部模型",
    json: async (instruction, context) => {
      const c = context as {
        attributes?: string[];
        selectedAttributes?: string[];
        total?: number;
        practiceTotal?: number | string;
      };
      const keys = c.attributes ?? c.selectedAttributes ?? ["learning"],
        total = c.total ?? (c.practiceTotal === 0 ? 0 : 30);
      const points = Object.fromEntries(
        keys.map((k, i) => [
          k,
          keys.length === 1
            ? total
            : i === keys.length - 1
              ? total - Math.floor(total / 3) * (keys.length - 1)
              : Math.floor(total / 3),
        ]),
      );
      if (instruction.includes("tasks:["))
        return {
          tasks: [
            {
              title: "合成多向周任务",
              difficulty: "normal",
              attribute: "learning",
              minutes: 30,
              reason: "合成学习和专业练习",
              growth: { points: { learning: 10, professional: 20 } },
            },
          ],
        };
      if (instruction.includes("changes:"))
        return {
          changes: [
            {
              attribute: "professional",
              score: 43,
              reason: "具体专业成果改进",
              limitations: "合成自述，非标准化测量",
            },
          ],
        };
      if (instruction.includes("只返回{points:"))
        return { points, reason: "专业实践比学习投入更多，仅合成建议" };
      return {
        difficulty: "normal",
        reason: "合成独立成果，专业实践更多",
        duplicateTaskId: null,
        allocation: points,
      };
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
app.get("/", (_req, res) =>
  res
    .type("html")
    .send(
      readFileSync(resolve(dist, "index.html"), "utf8").replace(
        "<body>",
        '<body><div style="position:fixed;bottom:6px;right:10px;z-index:9999;padding:5px 9px;background:#e3f0e8;color:#285d4f;border:1px solid #91b6a6;font:11px sans-serif;pointer-events:none">隔离预览 · 示例账号，不读取正式数据</div>',
      ),
    ),
);
app.use(express.static(dist));
app.get("/{*path}", (_req, res) => res.sendFile(resolve(dist, "index.html")));
writeFileSync(
  `artifacts/command-center/${port}-runtime.json`,
  JSON.stringify(
    { pid: process.pid, dir, url: `http://127.0.0.1:${port}/#dashboard` },
    null,
    2,
  ),
);
const server = app.listen(port, "127.0.0.1", () =>
  console.log(
    `Green interface isolated http://127.0.0.1:${port}/#dashboard; ${dir}`,
  ),
);
process.on("SIGTERM", () =>
  server.close(() => {
    db.close();
    store.close();
    process.exit(0);
  }),
);
