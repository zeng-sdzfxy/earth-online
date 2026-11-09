import express from "express";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";

const now = new Date("2026-11-09T04:00:00.000Z");
const port = Number(process.env.EXPENSES_PREVIEW_PORT ?? "3190");
const directory = `artifacts/expenses-preview/${randomUUID()}`;
mkdirSync(directory, { recursive: true });
const store = createStore(directory + "/preview.sqlite", () => new Date(now));
const user = store.createUser({
  nickname: "记账功能 · 隔离预览",
  password: "Expenses-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { finance: 48 },
});
store.expenses.create(user.id, {
  requestKey: randomUUID(),
  amountFen: 1280,
  description: "公司食堂午餐",
  localDate: "2026-11-09",
});
store.expenses.create(user.id, {
  requestKey: randomUUID(),
  amountFen: 2400,
  description: "街角新开的店",
  localDate: "2026-11-09",
});
const app = express();
app.use(
  createApp(store, {
    aiProvider: {
      status: () => ({
        configured: true,
        model: "isolated-mock",
        region: "test",
        source: "test",
      }),
      json: async () => ({ categoryKey: "education" }),
      chat: async () => "独立演示，不调用外部模型。",
    },
  }),
);
app.use(express.static(resolve("dist")));
app.get("/{*path}", (_request, response) =>
  response.sendFile(resolve("dist/index.html")),
);
const server = app.listen(port, "127.0.0.1", () => {
  console.log(
    `Expenses isolated preview listening on http://127.0.0.1:${port}/#expenses`,
  );
});
function close() {
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
