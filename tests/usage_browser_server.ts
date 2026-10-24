import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { BailianClient } from "../server/system/bailian.ts";
import { ModelMeter } from "../server/ai/meter.ts";
import { modelSettingsSchema } from "../server/ai/settings.ts";
const dir = `artifacts/a001/browser-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/business.sqlite");
store.createUser({
  nickname: "费用模拟",
  password: "Usage-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
let now = new Date(),
  missing = false,
  fail = false;
const settings = modelSettingsSchema.parse({
  monthlyReminderCny: 0.001,
  inputCnyPerMillion: 2,
  outputCnyPerMillion: 8,
});
const meter = new ModelMeter(dir + "/usage.sqlite", () => now);
const provider = new BailianClient(
  async (_url, init) => {
    if (fail) throw Error("simulated upstream failure");
    const input = JSON.parse(String(init?.body));
    const usage = missing
      ? undefined
      : { prompt_tokens: 1000, completion_tokens: 500 };
    const text = input.response_format
      ? "{}"
      : "宿主，这条回复和费用都是模拟。";
    if (input.stream)
      return new Response(
        "data: " +
          JSON.stringify({ choices: [{ delta: { content: text } }] }) +
          "\n\ndata: " +
          JSON.stringify({ usage, choices: [] }) +
          "\n\ndata: [DONE]\n\n",
      );
    return Response.json({ usage, choices: [{ message: { content: text } }] });
  },
  { settings, meter },
);
provider.useOwnerCredential("simulation-only-no-real-key");
await provider.chat("fixture", {});
missing = true;
await provider.chat("fixture", {});
missing = false;
fail = true;
await provider.chat("fixture", {}).catch(() => {});
fail = false;
const app = createApp(store, { aiProvider: provider });
app.post("/_test/call", async (_req, res) => {
  try {
    await provider.chat("simulation", {});
    res.json({ ok: true });
  } catch {
    res.status(502).json({ error: "模拟失败" });
  }
});
app.post("/_test/failure", (_req, res) => {
  fail = true;
  res.json({ ok: true });
});
app.post("/_test/month", (_req, res) => {
  now = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  res.json({ ok: true });
});
app.get("/", (_req, res) =>
  res
    .type("html")
    .send(
      readFileSync(resolve("dist/index.html"), "utf8").replace(
        "<body>",
        '<body><div style="position:fixed;bottom:12px;right:12px;z-index:9999;padding:10px;background:#30261b;color:#ffe0a6;border:1px solid #a2834b;font:12px sans-serif">独立费用模拟 · 单价/金额均为夹具 · 不调用真实模型</div>',
      ),
    ),
);
app.use(express.static(resolve("dist")));
app.listen(3119, "127.0.0.1", () =>
  console.log("Isolated usage preview on 3119: " + dir),
);
