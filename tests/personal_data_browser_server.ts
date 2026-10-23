import express from "express";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
// Independent level-one fixture, never loads the formal data or owner provider.
const store = createStore(":memory:");
store.createUser({
  nickname: "个人数据隔离验收",
  password: "Personal-data-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 0 },
});
const app = createApp(store);
app.use(express.static(resolve("dist")));
app.listen(3111, "127.0.0.1", () =>
  console.log("Isolated personal data browser ready on 3111"),
);
