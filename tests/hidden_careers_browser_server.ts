import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/hidden-careers/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/test.sqlite");
const user = store.createUser({
  nickname: "隐藏探索 · 隔离验收",
  password: "Hidden-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 42 },
});
for (let i = 0; i < 75; i++) {
  const task = store.createTask(user.id, {
    title: `隔离等级行动 ${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  store.archiveTask(user.id, task.id);
}
const provider = {
  status: () => ({
    configured: true,
    model: "isolated-mock",
    region: "test",
    source: "test",
  }),
  chat: async () => "仅供隔离验证，不调用外部模型。",
  json: async () => ({}),
};
const app = createApp(store, { aiProvider: provider });
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(3159, "127.0.0.1", () =>
  console.log(`Hidden isolated preview http://127.0.0.1:3159/#careers; ${dir}`),
);
process.on("SIGTERM", () =>
  server.close(() => {
    store.close();
    process.exit(0);
  }),
);
