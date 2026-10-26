import { test } from "node:test";
import assert from "node:assert/strict";
import { createChelsieSynthesizer } from "../server/speech/chelsie.ts";

const pcm = Buffer.alloc(4800).toString("base64");
const event = (output: unknown) => `data: ${JSON.stringify({ output })}\n\n`;
test("stream emits first PCM before upstream finishes, with one synthesis and no file download", async () => {
  let calls = 0;
  let finish!: () => void;
  const provider = createChelsieSynthesizer({
    loadKey: async () => "synthetic-key-only",
    transport: (async (_url, init) => {
      calls++;
      assert.equal(new Headers(init?.headers).get("X-DashScope-SSE"), "enable");
      assert.equal(JSON.parse(String(init?.body)).input.voice, "Chelsie");
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(
              new TextEncoder().encode(event({ audio: { data: pcm } })),
            );
            finish = () => {
              c.enqueue(
                new TextEncoder().encode(
                  event({
                    finish_reason: "stop",
                    audio: {
                      data: "",
                      url: "https://never-download.example/file",
                    },
                  }),
                ),
              );
              c.close();
            };
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }) as typeof fetch,
  });
  assert.equal(typeof provider.stream, "function");
  const iterator = provider.stream!("宿主，我在呢。", "reply")[
    Symbol.asyncIterator
  ]();
  const first = await iterator.next();
  assert.equal(first.done, false);
  assert.deepEqual(first.value, Buffer.from(pcm, "base64"));
  assert.equal(calls, 1);
  finish();
  assert.equal((await iterator.next()).done, true);
  assert.equal(calls, 1);
});

test("stream rejects truncated, malformed or upstream-error audio without retries", async () => {
  for (const body of [
    event({ audio: { data: pcm } }),
    "data: not-json\n\n",
    'data: {"code":"AccessDenied","message":"private"}\n\n',
  ]) {
    let calls = 0;
    const provider = createChelsieSynthesizer({
      loadKey: async () => "synthetic-key-only",
      transport: (async () => {
        calls++;
        return new Response(body, {
          headers: { "Content-Type": "text/event-stream" },
        });
      }) as typeof fetch,
    });
    await assert.rejects(async () => {
      for await (const _ of provider.stream!("测试", "reply")) {
        /* consume */
      }
    });
    assert.equal(calls, 1);
  }
});
