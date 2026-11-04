import { ATTRIBUTES } from "../src/shared.ts";
import express from "express";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/calendar-reports/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
let now = new Date();
const store = createStore(dir + "/test.sqlite", () => now),
  user = store.createUser({
    nickname: "日历报告 · 隔离LV3",
    password: "CalendarReports-preview-2026",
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
db.prepare(
  "INSERT INTO ledger(id,user_id,source,exp,local_date,created_at) VALUES(?,?,?,300,'2020-01-01','2020-01-01T00:00:00Z')",
).run(randomUUID(), user.id, randomUUID());
const task = store.createTask(user.id, {
  title: "合成日历行动",
  type: "side",
  difficulty: "easy",
  attribute: "learning",
});
store.completeTask(user.id, task.id);
const sources: Record<string, string> = {};
const mainApp = createApp(store, {
  aiProvider: {
    status: () => ({
      configured: true,
      model: "isolated-mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "隔离演示，不调用外部模型",
    json: async () => ({}),
  },
});
const app = express();
app.use("/api/fixture", express.json(), (req, res, next) => {
  const token =
    /(?:^|;\s*)earth_session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
  if (!store.sessionUser(token))
    return res.status(401).json({ error: "Fixture login required" });
  if (req.headers.origin && req.headers.origin !== "http://127.0.0.1:3172")
    return res.status(403).json({ error: "Fixture same origin required" });
  next();
});
// Fixture-only controls, absent from the production app and bound to its UUID store.
app.post("/api/fixture/advance", (req, res) => {
  z.object({ days: z.literal(1) })
    .strict()
    .parse(req.body);
  now = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  res.json({ today: store.calendarReports.list(user.id).today });
});
app.post("/api/fixture/budget", (req, res) => {
  const input = z
    .object({ minutes: z.number().int().min(0).max(30) })
    .strict()
    .parse(req.body);
  db.prepare(
    "UPDATE system_profiles SET answers_json=json_set(answers_json,'$.availableMinutes',?) WHERE user_id=?",
  ).run(input.minutes, user.id);
  res.json({ ok: true });
});
app.get("/api/fixture/info", (_req, res) =>
  res.json({ sources, taskId: task.id, synthetic: true }),
);
app.use(mainApp);
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
writeFileSync(
  "artifacts/calendar-reports/runtime.json",
  JSON.stringify(
    { pid: process.pid, dir, url: "http://127.0.0.1:3172/#reports" },
    null,
    2,
  ),
);
const server = app.listen(3172, "127.0.0.1", () =>
  console.log(
    `Calendar reports isolated http://127.0.0.1:3172/#reports; ${dir}`,
  ),
);
process.on("SIGTERM", () =>
  server.close(() => {
    db.close();
    store.close();
    process.exit(0);
  }),
);
