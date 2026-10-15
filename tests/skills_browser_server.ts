import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import express from "express";
import { resolve } from "node:path";
const store = createStore(":memory:");
const user = store.createUser({
  nickname: "技能验收演示",
  password: "Skill-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
for (let i = 0; i < 75; i++) {
  const task = store.createTask(user.id, {
    title: `演示任务 ${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
}
const app = createApp(store);
app.use(express.static(resolve("dist")));
const server = app.listen(3102, "127.0.0.1", () =>
  console.log("Isolated skills preview ready on 3102"),
);
process.on("SIGTERM", () =>
  server.close(() => {
    store.close();
    process.exit(0);
  }),
);
