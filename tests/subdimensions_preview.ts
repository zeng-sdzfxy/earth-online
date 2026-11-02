import express from "express";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/subdimensions/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/test.sqlite");
const user = store.createUser({
  nickname: "子维度 · 隔离演示",
  password: "Dimensions-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { fitness: 42, professional: 50 },
});
for (let i = 0; i < 6; i++) {
  const task = store.createTask(user.id, {
    title: `隔离等级行动 ${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
  store.archiveTask(user.id, task.id);
}
const app = createApp(store, {
  aiProvider: {
    status: () => ({
      configured: true,
      model: "isolated-mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "仅供隔离验证，不调用外部模型",
    json: async () => ({}),
  },
});
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(3163, "127.0.0.1", () =>
  console.log(`Dimensions isolated http://127.0.0.1:3163/#growth; ${dir}`),
);
process.on("SIGTERM", () =>
  server.close(() => {
    store.close();
    process.exit(0);
  }),
);
