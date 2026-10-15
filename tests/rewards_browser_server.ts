import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import express from "express";
import { resolve } from "node:path";
const store = createStore(":memory:");
const user = store.createUser({
  nickname: "奖励验收",
  password: "Reward-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
for (let i = 0; i < 17; i++) {
  const task = store.createTask(user.id, {
    title: `隔离行动 ${i}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
  });
  store.completeTask(user.id, task.id);
}
store.createReward(user.id, { title: "继续积累的愿望", cost: 100000 });
const app = createApp(store);
app.use(express.static(resolve("dist")));
app.listen(3104, "127.0.0.1", () =>
  console.log("Isolated reward preview ready on 3104"),
);
