import express from "express";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
// Isolated in-memory fixture; never reads the formal owner credential or database.
const store = createStore(":memory:");
const user = store.createUser({
  nickname: "成就隔离验收",
  password: "Achievement-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 42 },
});
for (let i = 0; i < 9; i++) {
  const task = store.createTask(user.id, {
    title: `隔离成就行动 ${i}`,
    type: "side",
    difficulty: "normal",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
}
store.createTask(user.id, {
  title: "成就边界行动",
  type: "side",
  difficulty: "hard",
  attribute: "learning",
});
const app = createApp(store);
app.use(express.static(resolve("dist")));
app.listen(3105, "127.0.0.1", () =>
  console.log("Isolated achievement browser ready on 3105"),
);
