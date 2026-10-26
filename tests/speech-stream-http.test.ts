import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { randomUUID } from "node:crypto";
import { registerSpeechRoutes } from "../server/http/speech.ts";
test("HTTP flushes PCM before completion, caches replay, blocks revoked sessions and never retries truncation", async () => {
  let valid = true,
    calls = 0,
    release!: () => void;
  const app = express();
  app.use(express.json());
  registerSpeechRoutes(
    app,
    { sessionUser: () => (valid ? { id: "synthetic" } : null) } as never,
    {
      available: true,
      synthesize: async () => {
        throw Error("no file download");
      },
      async *stream() {
        calls++;
        yield Buffer.alloc(4800);
        await new Promise<void>((r) => (release = r));
        yield Buffer.alloc(4800);
      },
    },
  );
  app.use((e: any, _q: any, r: any, _n: any) =>
    r.status(e.status ?? 400).json({ error: "invalid" }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const body = {
    text: "当前回答",
    requestKey: randomUUID(),
    kind: "reply",
    consent: "chelsie-v1",
  };
  const post = (value: any) =>
    fetch(base + "/api/speech/synthesize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      body: JSON.stringify(value),
    });
  try {
    const response = await post(body);
    assert.match(response.headers.get("content-type")!, /ndjson/);
    const reader = response.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    assert.match(first, /"type":"pcm"/);
    assert.equal(calls, 1);
    while (!release) await new Promise((r) => setTimeout(r, 1));
    release();
    let rest = "";
    while (true) {
      const p = await reader.read();
      if (p.done) break;
      rest += new TextDecoder().decode(p.value);
    }
    assert.match(rest, /"type":"done"/);
    const replay = await post(body);
    assert.match(await replay.text(), /"type":"done"/);
    assert.equal(calls, 1);
    const next = await post({ ...body, requestKey: randomUUID() });
    const nextReader = next.body!.getReader();
    await nextReader.read();
    valid = false;
    release();
    let tail = "";
    while (true) {
      const p = await nextReader.read();
      if (p.done) break;
      tail += new TextDecoder().decode(p.value);
    }
    assert.match(tail, /"type":"error"/);
    assert.ok(!tail.includes('"type":"done"'));
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  }
});
