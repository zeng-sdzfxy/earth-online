import express from "express";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
// Independent in-memory data; no formal database, credential or real model.
const store = createStore(":memory:");
const user = store.createUser({
  nickname: "自评隔离验收",
  password: "Observation-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 0 },
});
for (let i = 0; i < 5; i++) {
  const task = store.createTask(user.id, {
    title: `历史行动 ${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
}
const app = createApp(store);
app.use(express.static(resolve("dist")));
app.listen(3110, "127.0.0.1", () =>
  console.log("Isolated observations browser ready on 3110"),
);
