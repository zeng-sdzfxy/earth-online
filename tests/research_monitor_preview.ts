import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { RESEARCH_SOURCES } from "../server/research/public-releases.ts";
const directory = `artifacts/research-monitor/preview-${randomUUID()}`;
mkdirSync(directory, { recursive: true });
const store = createStore(directory + "/preview.sqlite");
store.createUser({
  nickname: "月度研究 · 隔离演示",
  password: "Monthly-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 40 },
});
const app = createApp(store, {
  researchReader: async (key) => {
    const s = RESEARCH_SOURCES.find((s) => s.key === key)!;
    return {
      id: 1,
      tag: "demo-v1",
      name: "隔离示例",
      url: `https://github.com/${s.repo}/releases/tag/demo-v1`,
      publishedAt: "2026-11-01T01:00:00Z",
      notes: "这是一条固定合成发布记录，不代表真实版本或联网研究。",
    };
  },
  aiProvider: {
    status: () => ({
      configured: true,
      model: "isolated-mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "隔离演示，不调用外部模型",
    json: async () => ({}),
  },
});
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const server = app.listen(3162, "127.0.0.1", () =>
  console.log(`Monthly isolated http://127.0.0.1:3162/#research; ${directory}`),
);
const timer = setInterval(
  () =>
    void app.locals
      .runResearch()
      .catch(() => console.error("Isolated research scheduler failed")),
  60000,
);
timer.unref();
process.on("SIGTERM", () => {
  clearInterval(timer);
  server.close(() => {
    store.close();
    process.exit(0);
  });
});
