import { test } from "node:test";
import assert from "node:assert/strict";
import {
  auditionPlan,
  synthesizeAudition,
  waveDuration,
} from "../server/speech/audition.ts";
function wav() {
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
  b.writeUInt32LE(4, 40);
  return b;
}
test("audition has exactly three fixed synthetic texts and never accepts real task/chat content", () => {
  assert.deepEqual(
    auditionPlan.map((x) => x.voice),
    ["Cherry", "Serena", "Chelsie"],
  );
  assert.equal(new Set(auditionPlan.map((x) => x.text)).size, 1);
  assert.ok(auditionPlan.every((x) => x.text.length < 240));
});
test("one sample makes one synthesis call, downloads only audio without forwarding key, and records no signed URL", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fake = async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), init });
    return requests.length === 1
      ? Response.json({
          request_id: "synthetic",
          output: {
            audio: {
              url: "https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/test.wav?Signature=not-for-logs",
            },
          },
          usage: { characters: 73 },
        })
      : new Response(wav(), { headers: { "Content-Type": "audio/wav" } });
  };
  const r = await synthesizeAudition(
    auditionPlan[0],
    "synthetic-key",
    fake as typeof fetch,
  );
  assert.equal(requests.length, 2);
  const body = JSON.parse(String(requests[0].init?.body));
  assert.equal(body.model, "qwen3-tts-flash");
  assert.equal(body.input.text, auditionPlan[0].text);
  assert.equal(body.input.voice, "Cherry");
  assert.equal(requests[1].init?.headers, undefined);
  assert.ok(!JSON.stringify(r.record).includes("Signature"));
  assert.ok(!JSON.stringify(r.record).includes("synthetic-key"));
  assert.equal(r.record.characters, 73);
  assert.equal(waveDuration(r.audio), 4 / 48000);
});
test("failed synthesis is never retried and untrusted audio addresses are rejected before download", async () => {
  let calls = 0;
  await assert.rejects(
    synthesizeAudition(auditionPlan[0], "key", (async () => {
      calls++;
      return Response.json(
        { code: "Denied", message: "must not log details" },
        { status: 403 },
      );
    }) as typeof fetch),
    /HTTP 403/,
  );
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(
    synthesizeAudition(auditionPlan[0], "key", (async () => {
      calls++;
      return Response.json({
        output: { audio: { url: "http://127.0.0.1/private" } },
      });
    }) as typeof fetch),
    /音频地址/,
  );
  assert.equal(calls, 1);
  assert.throws(() => waveDuration(Buffer.from("not audio")), /WAV/);
});

test("HTTP-200 upstream errors remain distinguishable without retaining provider message or secrets", async () => {
  let calls = 0;
  await assert.rejects(
    synthesizeAudition(auditionPlan[0], "key", (async () => {
      calls++;
      return Response.json({
        code: "InvalidParameter",
        message: "secret reflection",
      });
    }) as typeof fetch),
    /语音服务返回业务错误/,
  );
  assert.equal(calls, 1);
});
