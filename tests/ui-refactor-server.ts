import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "node:http";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import { SystemService } from "../server/system/service.ts";
const dir = `artifacts/ui-refactor/fixture-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/test.sqlite");
const user = store.createUser({
  nickname: "曾凡爽 · 隔离预览",
  password: "Hologram-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
const scores: Record<string, number> = {
  learning: 68,
  professional: 82,
  math: 45,
  language: 70,
  execution: 84,
  fitness: 80,
  social: 82,
  emotional: 84,
  decision: 72,
  finance: 58,
  mindset: 84,
};
store.system.saveAnswers(user.id, {
  scales: {},
  choices: {},
  written: {},
  background: "隔离演示数据",
  direction: "学习与项目实践",
  interests: "编程",
  constraints: "每天小步积累",
  availableMinutes: 60,
  sleepHours: 8,
});
store.system.saveAssessment(user.id, {
  summary: "独立模拟资料，不代表正式账号能力",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [
      a.key,
      {
        score: scores[a.key],
        reason: `${a.name}的合成问答依据，仅供页面验证。`,
      },
    ]),
  ),
  talent: {
    name: "坚心行者",
    description: "持之以恒，积小步而至千里。",
    attribute: "execution",
    strength: 84,
  },
  route: {
    title: "打造自己的成长系统",
    description: "每日学习与实践",
    horizon: "三个月",
    steps: ["学习一个概念", "完成一段实践"],
  },
});
let sequence = 0;
const provider = {
  status: () => ({
    configured: true,
    model: "isolated-mock",
    region: "test",
    source: "test",
  }),
  json: async () => ({
    tasks: [
      {
        title: `主线实践 ${++sequence} · 完成一段代码`,
        attribute: "execution",
        difficulty: "normal",
        minutes: 15,
        rationale: "沿已确认主线推进一个可验证的小目标",
      },
      {
        title: `日常历练 ${sequence} · 整理学习笔记`,
        attribute: "learning",
        difficulty: "easy",
        minutes: 10,
        rationale: "复盘今天掌握的知识",
      },
    ],
  }),
  chat: async () => "叮！今天也从一件小事开始。此为隔离模拟回复。",
};
const system = new SystemService(store, provider, () => 80);
system.awaken(user.id);
system.approveRoute(user.id);
for (let i = 0; i < 12; i++) {
  const task = store.createTask(user.id, {
    title: `已完成的独立测试行动 ${i + 1}`,
    type: "side",
    difficulty: "normal",
    attribute: "execution",
  });
  store.completeTask(user.id, task.id);
  store.archiveTask(user.id, task.id);
}
for (let i = 0; i < 3; i++) {
  store.system.message(user.id, "user", `可删除的模拟归档 ${i + 1}`);
  store.conversations.archive(user.id, {
    revision: store.conversations.preferences(user.id).revision,
    requestKey: randomUUID(),
  });
}
store.system.message(user.id, "user", "当前模拟对话，删除归档时应保留。");
store.issueQuests(
  user.id,
  [
    {
      title: "实现一个小函数",
      attribute: "execution",
      difficulty: "normal",
      minutes: 15,
      rationale: "只验证隔离演示流程",
    },
    {
      title: "记录一个知识点",
      attribute: "learning",
      difficulty: "easy",
      minutes: 10,
      rationale: "先做小步行动",
    },
  ],
  store.dashboard(user.id).today,
  "",
  store.system.profile(user.id).goalId!,
);
const app = express();
app.use(createApp(store, { aiProvider: provider }));
app.get("/preview-info", (_req, res) =>
  res.json({ isolated: true, dir, password: "Hologram-preview-2026" }),
);
if (process.argv.includes("--preview")) {
  app.get("/", (_req, res) =>
    res
      .type("html")
      .send(
        readFileSync(resolve("dist/index.html"), "utf8").replace(
          "<body>",
          '<body><div style="position:fixed;bottom:8px;left:12px;z-index:9999;padding:6px 10px;border:1px solid #b07bff66;background:#171328;color:#dbc9ff;font:11px sans-serif;pointer-events:none">独立模拟预览 · 3150 · 不读取正式数据</div>',
        ),
      ),
  );
  app.use(express.static(resolve("dist")));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
}
const http = createServer(app);
if (!process.argv.includes("--preview")) {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    cacheDir: `node_modules/.vite-ui-${randomUUID()}`,
    server: { middlewareMode: true, hmr: { server: http } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
http.listen(3150, "127.0.0.1", () =>
  console.log(
    `UI isolated preview: http://127.0.0.1:3150/#system; ${dir}; password Hologram-preview-2026`,
  ),
);
