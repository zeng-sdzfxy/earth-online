import express from "express";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/p003/fixture-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
let now = new Date("2026-10-25T02:00:00.000Z");
const store = createStore(dir + "/test.sqlite", () => now);
const user = store.createUser({
  nickname: "桌宠独立合成",
  password: "Pet-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 40 },
});
const tasks = [
  "读书十分钟（合成）",
  "整理笔记（合成）",
  "练习英语（合成）",
].map((title) =>
  store.createTask(user.id, {
    title,
    type: "daily",
    difficulty: "easy",
    attribute: "learning",
  }),
);
const chatCalls: { text: string; context: unknown }[] = [];
const failures = new Set<string>();
const provider = {
  status: () => ({
    configured: true,
    model: "test",
    region: "test",
    source: "test",
  }),
  chat: async () => {
    throw Error("No real model in pet tests");
  },
  async *chatStream(_instruction: string, context: any, signal?: AbortSignal) {
    chatCalls.push({ text: context.text, context });
    if (context.text.includes("[fail-once]") && !failures.has(context.text)) {
      failures.add(context.text);
      throw Error("Synthetic first failure");
    }
    const answer = context.text.includes("[html]")
      ? "<img src=x onerror=alert(1)> 这只是文字。"
      : "主人，我们先做一个十分钟的小步骤。你可以按自己的节奏决定，这只是建议。";
    if (context.text.includes("[slow]")) {
      yield "正在慢慢思考";
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 100));
        signal?.throwIfAborted();
      }
    }
    for (const text of answer.match(/.{1,8}/gu) ?? []) {
      signal?.throwIfAborted();
      yield text;
      await new Promise((r) => setTimeout(r, 25));
    }
  },
  json: async () => {
    throw Error("No real model in pet tests");
  },
};
const app = createApp(store, { aiProvider: provider });
app.get("/test/state", (_req, res) =>
  res.json({ now: now.getTime(), taskIds: tasks.map((t) => t.id), dir }),
);
app.get("/test/chat-calls", (_req, res) => res.json(chatCalls));
app.post("/test/time", (req, res) => {
  const time = Number(req.body.now);
  if (!Number.isFinite(time)) return res.status(400).end();
  now = new Date(time);
  res.json({ ok: true });
});
app.post("/test/complete", (req, res) => {
  if (!tasks.some((t) => t.id === req.body.id)) return res.status(400).end();
  store.completeTask(user.id, req.body.id);
  res.json({ ok: true });
});
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(3140, "127.0.0.1", () => {
  writeFileSync(
    "artifacts/p003/fixture-current.json",
    JSON.stringify({ dir, port: 3140 }),
  );
  console.log("Pet synthetic fixture ready on 3140");
});
process.on("SIGTERM", () =>
  server.close(() => {
    store.close();
    process.exit(0);
  }),
);
