import express from "express";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { ATTRIBUTES } from "../src/shared.ts";
const dir = `artifacts/attribute-history/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
let instant = new Date("2026-07-01T04:00:00Z");
const store = createStore(dir + "/test.sqlite", () => instant);
const user = store.createUser({
  nickname: "原属性趋势 · 隔离演示",
  password: "History-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 0 },
});
const assessment = (score: number) => ({
  summary: "合成档案，不代表本人评估",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [
      a.key,
      {
        score,
        reason: `${a.name}的合成理由；模型版本未保存，不作真实能力证明`,
      },
    ]),
  ),
  talent: {
    name: "合成线索",
    description: "仅演示",
    attribute: "learning",
    strength: 50,
  },
  route: {
    title: "合成路线",
    description: "仅演示",
    horizon: "三个月",
    steps: ["记录", "观察"],
  },
});
instant = new Date("2026-09-20T04:00:00Z");
store.system.saveAssessment(user.id, assessment(45));
instant = new Date("2026-10-15T04:00:00Z");
store.assess(user.id, { learning: 40, fitness: 42, professional: 50 });
instant = new Date("2026-10-16T04:00:00Z");
store.assess(user.id, { learning: 50 });
instant = new Date("2026-10-25T04:00:00Z");
store.system.saveRevision(
  user.id,
  {
    scales: {},
    direction: "合成方向",
    background: "隔离问卷",
    interests: "",
    constraints: "",
    availableMinutes: 30,
    sleepHours: 7,
  },
  assessment(60),
);
instant = new Date("2026-10-30T04:00:00Z");
store.assess(user.id, { learning: 0 });
instant = new Date("2026-11-01T04:00:00Z");
store.assess(user.id, { learning: 65 });
const db = new DatabaseSync(dir + "/test.sqlite");
db.prepare("INSERT INTO observations VALUES(?,?,?,?,?,?)").run(
  randomUUID(),
  user.id,
  "learning",
  12.5,
  "legacy_external",
  "2026-10-28T04:00:00Z",
);
// An untouched dimension without any rows exercises missing rather than zero.
db.prepare(
  "UPDATE observations SET attribute='language' WHERE user_id=? AND attribute='finance'",
).run(user.id);
db.close();
instant = new Date();
for (let i = 0; i < 6; i++) {
  const t = store.createTask(user.id, {
    title: `隔离解锁${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, t.id);
  store.archiveTask(user.id, t.id);
}
const app = createApp(store, {
  aiProvider: {
    status: () => ({
      configured: true,
      model: "isolated-mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "不调用外部模型",
    json: async () => ({}),
  },
});
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(3164, "127.0.0.1", () =>
  console.log(`Attribute history http://127.0.0.1:3164/#growth; ${dir}`),
);
process.on("SIGTERM", () =>
  server.close(() => {
    store.close();
    process.exit(0);
  }),
);
