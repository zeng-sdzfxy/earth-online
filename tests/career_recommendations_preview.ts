import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/career-recommendations/preview-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/test.sqlite");
const user = store.createUser({
  nickname: "职业方向建议 · 隔离验收",
  password: "Directions-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 42 },
});
const elevated = process.argv.includes("--level10");
if (elevated)
  for (let i = 0; i < 75; i++) {
    const task = store.createTask(user.id, {
      title: `Synthetic level action ${i}`,
      type: "side",
      difficulty: "hard",
      attribute: "learning",
    });
    store.completeTask(user.id, task.id);
    store.archiveTask(user.id, task.id);
  }
const port = elevated ? 3169 : 3168;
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
const server = app.listen(port, "127.0.0.1", () =>
  console.log(
    `Career isolated preview http://127.0.0.1:${port}/#directions; ${dir}`,
  ),
);
process.on("SIGTERM", () =>
  server.close(() => {
    store.close();
    process.exit(0);
  }),
);
