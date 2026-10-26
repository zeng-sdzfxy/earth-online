import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createChelsieSynthesizer,
  inspectSpeechAudio,
} from "../server/speech/chelsie.ts";
function wav(unknown = false) {
  const b = Buffer.alloc(48);
  b.write("RIFF");
  b.writeUInt32LE(40, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24);
  b.writeUInt32LE(48000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(unknown ? 0xffffffff : 4, 40);
  return b;
}

test("known-supported base Chelsie exposes native prosody and sends no unsupported expression controls", async () => {
  let request: Record<string, any> | undefined;
  const provider = createChelsieSynthesizer({
    loadKey: async () => "synthetic-key-secret",
    transport: (async (_url, init) => {
      request = JSON.parse(String(init?.body));
      return Response.json({
        output: { audio: { data: wav().toString("base64") } },
        usage: { characters: 4 },
      });
    }) as typeof fetch,
  });
  assert.equal(provider.model, "qwen3-tts-flash");
  assert.equal(provider.expressionControl, false);
  await provider.synthesize("温柔问候。", "greeting");
  assert.equal(request?.model, "qwen3-tts-flash");
  assert.equal(request?.input.voice, "Chelsie");
  assert.equal("instructions" in request?.input, false);
  assert.equal("optimize_instructions" in request?.input, false);
});
test("Chelsie sends only current text and fixed gentle/lively instructions, never forwards key to media or returns signed URL", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const provider = createChelsieSynthesizer({
    model: "qwen3-tts-instruct-flash",
    loadKey: async () => "synthetic-key-secret",
    transport: (async (url, init) => {
      calls.push({ url: String(url), init });
      return calls.length === 1
        ? Response.json({
            request_id: "synthetic",
            output: {
              audio: {
                url: "https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/a.wav?Signature=not-public",
              },
            },
            usage: { characters: 5 },
          })
        : new Response(wav());
    }) as typeof fetch,
  });
  const result = await provider.synthesize("宿主，我在哦。", "greeting");
  assert.equal(calls.length, 2);
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.model, "qwen3-tts-instruct-flash");
  assert.equal(body.input.voice, "Chelsie");
  assert.equal(body.input.language_type, "Chinese");
  assert.match(body.input.instructions, /温柔/);
  assert.match(body.input.instructions, /活力/);
  assert.equal(body.input.optimize_instructions, true);
  assert.equal(body.input.text, "宿主，我在哦。");
  assert.equal(calls[1].init?.headers, undefined);
  assert.equal(result.contentType, "audio/wav");
  assert.equal(result.characters, 5);
  assert.ok(!JSON.stringify(result).includes("Signature"));
  assert.ok(!JSON.stringify(result).includes("synthetic-key-secret"));
});
test("audio validation accepts streaming-size WAV and MP3 and rejects HTML or oversized content", () => {
  assert.equal(inspectSpeechAudio(wav(true)), "audio/wav");
  assert.equal(
    inspectSpeechAudio(Buffer.concat([Buffer.from("ID3"), Buffer.alloc(40)])),
    "audio/mpeg",
  );
  assert.throws(
    () => inspectSpeechAudio(Buffer.from("<html>not audio</html>")),
    /音频格式/,
  );
  assert.throws(
    () => inspectSpeechAudio(Buffer.alloc(10 * 1024 * 1024 + 1)),
    /大小/,
  );
});
test("upstream business errors, network errors and untrusted audio URLs remain safe and never retry", async () => {
  let calls = 0;
  const fail = createChelsieSynthesizer({
    loadKey: async () => "synthetic-key-secret",
    transport: (async () => {
      calls++;
      return Response.json({
        code: "InvalidParameter",
        message: "do not echo synthetic-key-secret",
      });
    }) as typeof fetch,
  });
  await assert.rejects(
    fail.synthesize("固定试听", "system"),
    (e) =>
      e instanceof Error &&
      e.message.includes("合成") &&
      !e.message.includes("synthetic-key-secret"),
  );
  assert.equal(calls, 1);
  const urlFail = createChelsieSynthesizer({
    loadKey: async () => "synthetic-key-secret",
    transport: (async () =>
      Response.json({
        output: { audio: { url: "http://127.0.0.1/private" } },
      })) as typeof fetch,
  });
  await assert.rejects(urlFail.synthesize("固定试听", "system"), /音频地址/);
  const network = createChelsieSynthesizer({
    loadKey: async () => "synthetic-key-secret",
    transport: (async () => {
      throw Error("secret internal diagnostic");
    }) as typeof fetch,
  });
  await assert.rejects(
    network.synthesize("固定试听", "system"),
    (e) => e instanceof Error && !e.message.includes("secret"),
  );
});
test("abort before or during synthesis cannot yield audio; no real content beyond240 is accepted", async () => {
  let calls = 0;
  const provider = createChelsieSynthesizer({
    loadKey: async () => "synthetic-key-secret",
    transport: (async () => {
      calls++;
      return new Response(wav());
    }) as typeof fetch,
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    provider.synthesize("固定试听", "system", controller.signal),
  );
  assert.equal(calls, 0);
  await assert.rejects(provider.synthesize("x".repeat(241), "reply"));
  assert.equal(calls, 0);
});
