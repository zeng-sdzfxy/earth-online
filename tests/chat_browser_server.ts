import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import express from "express";
import { resolve } from "node:path";
const store = createStore(":memory:");
store.createUser({
  nickname: "对话验收",
  password: "Stream-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
const provider = {
  status: () => ({
    configured: true,
    region: "test",
    model: "isolated",
    source: "test",
  }),
  json: async () => ({}),
  chat: async () => "兼容测试回复",
  async *chatStream(
    _instruction: string,
    context: unknown,
    signal?: AbortSignal,
  ) {
    const text = (context as { text: string }).text;
    for (const part of [
      "宿主，",
      "先选择一个小行动。",
      "今天就从十分钟开始。",
    ]) {
      await new Promise((r) => setTimeout(r, 450));
      signal?.throwIfAborted();
      yield part;
      if (text.includes("失败")) throw new Error("mock failure");
    }
  },
};
const app = createApp(store, { aiProvider: provider });
app.use(express.static(resolve("dist")));
app.listen(3103, "127.0.0.1", () =>
  console.log("Isolated streaming preview ready on 3103"),
);
