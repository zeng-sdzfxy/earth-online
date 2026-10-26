import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
function tone() {
  const count = 24000 * 3,
    b = Buffer.alloc(44 + count * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24);
  b.writeUInt32LE(48000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(count * 2, 40);
  return b;
}
const store = createStore(":memory:");
store.createUser({
  nickname: "语音隔离验证",
  password: "Voice-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
let calls = 0,
  fail = false;
const app = express();
app.get("/_test/stats", (_req, res) =>
  res.json({ synthetic: true, calls, realSynthesisCalls: 0 }),
);
app.post("/_test/fail", (_req, res) => {
  fail = true;
  res.json({ ok: true });
});
app.use(
  createApp(store, {
    aiProvider: {
      status: () => ({
        configured: false,
        model: "mock",
        region: "test",
        source: "test",
      }),
      json: async () => ({}),
      chat: async () => "mock",
    },
    speechSynthesizer: {
      available: true,
      model: "qwen3-tts-flash",
      expressionControl: false,
      synthesize: async (_text, _kind, signal) => {
        calls++;
        await new Promise((r) => setTimeout(r, 450));
        signal?.throwIfAborted();
        if (fail) throw new Error("Synthetic unavailable");
        return { audio: tone(), contentType: "audio/wav", characters: 10 };
      },
    },
  }),
);
app.get("/", (_req, res) =>
  res.type("html").send(readFileSync(resolve("dist/index.html"), "utf8")),
);
app.use(express.static(resolve("dist")));
createServer(app).listen(3152, "127.0.0.1", () =>
  console.log("Voice browser mock 3152; no key and no real model calls"),
);
