import express from "express";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
// All history and credentials below belong to this in-memory test process.
let now = new Date("2026-01-26T04:00:00Z");
const store = createStore(":memory:", () => now);
const user = store.createUser({
  nickname: "报表隔离验收",
  password: "Report-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 42 },
});
const daily = store.createTask(user.id, {
  title: "历史每日行动",
  type: "daily",
  difficulty: "easy",
  attribute: "learning",
});
for (let i = 0; i < 35; i++) {
  now = new Date(Date.UTC(2026, 0, 26 + i, 4));
  store.completeTask(user.id, daily.id);
}
now = new Date("2026-02-28T04:00:00Z");
store.undoTask(user.id, daily.id);
now = new Date("2026-03-01T04:00:00Z");
store.archiveTask(user.id, daily.id);
store.createTask(user.id, {
  title: "报表验收行动",
  type: "side",
  difficulty: "normal",
  attribute: "learning",
});
const app = createApp(store);
app.use(express.static(resolve("dist")));
app.listen(3108, "127.0.0.1", () =>
  console.log("Isolated report browser ready on 3108"),
);
