import express from "express";
import { createApp } from "../server/app.ts";
import { createStore } from "../server/store.ts";
import { resolve } from "node:path";
let now = new Date();
const store = createStore(":memory:", () => now);
store.createUser({
  nickname: "记忆验收",
  password: "Memory-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
const app = createApp(store, {
  aiProvider: {
    status: () => ({
      configured: true,
      region: "test",
      model: "isolated",
      source: "test",
    }),
    json: async (_instruction, context) => {
      if ((context as { text?: string }).text?.includes("失败"))
        throw new Error("Synthetic extraction failure");
      return {
        candidates: [
          { content: "可能偏好早上学习", kind: "inference", sensitive: false },
        ],
      };
    },
    chat: async (_instruction, context) => {
      const items = (context as { authorizedMemories: { content: string }[] })
        .authorizedMemories;
      return items.length
        ? `本次授权记忆：${items.map((i) => i.content).join("；")}`
        : "本次没有使用长期记忆。";
    },
  },
});
// Fixture-only clock; never exposed by the formal application.
app.post("/_test/advance", (_req, res) => {
  now = new Date(now.getTime() + 100 * 86400000);
  res.json({ ok: true });
});
app.use(express.static(resolve("dist")));
app.listen(3116, "127.0.0.1", () =>
  console.log("Isolated memory preview 3116"),
);
