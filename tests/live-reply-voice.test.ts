import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { OnlineSpeech } = require("../desktop/pet/online-speech.cjs");
const { LiveReplyVoice } = require("../desktop/pet/live-reply-voice.cjs");
test("punctuation-heavy output cannot produce an unbounded number of synthesis requests", () => {
  const calls: string[] = [];
  const speech = {
    beginReply: () => 10,
    appendReply: (_id: number, text: string) => calls.push(text),
    completeReply() {},
    stop() {},
  };
  const live = new LiveReplyVoice({
    speech: () => speech,
    allowed: () => true,
    paint() {},
  });
  live.chat({ type: "generation", active: true, requestKey: "bounded" });
  live.chat({ type: "delta", requestKey: "bounded", text: "好。".repeat(120) });
  live.complete("好。".repeat(120));
  assert.equal(calls.length, 8);
  assert.equal(calls.join("").length, 240);
});
test("current reply sentences begin before final state; projection changes on playback marks and final text is not spoken twice", () => {
  const calls: any[] = [],
    paint: any[] = [];
  const speech = {
    beginReply: () => 7,
    appendReply: (...args: any[]) => calls.push(args),
    completeReply: (id: number) => calls.push(["complete", id]),
    stop() {},
  };
  const voice = new LiveReplyVoice({
    speech: () => speech,
    allowed: () => true,
    paint: (...args: any[]) => paint.push(args),
  });
  voice.chat({ type: "generation", active: true, requestKey: "one" });
  voice.chat({
    type: "delta",
    requestKey: "one",
    text: "宿主，我在呢。后半句还在生成",
  });
  assert.deepEqual(calls, [[7, "宿主，我在呢。"]]);
  assert.equal(paint.at(-1)[0], "正在组织语音…");
  voice.speechEvent({ type: "phrase", id: 7, text: "宿主，我在呢。" });
  assert.equal(paint.at(-1)[0], "宿主，我在呢。");
  assert.match(paint.at(-1)[1], /未完成/);
  voice.complete("宿主，我在呢。后半句还在生成");
  assert.deepEqual(calls, [
    [7, "宿主，我在呢。"],
    [7, "后半句还在生成"],
    ["complete", 7],
  ]);
  assert.equal(
    voice.chat({
      type: "generation",
      active: false,
      requestKey: "one",
      reason: "done",
    }),
    true,
  );
});
test("only the current first240 chars are queued; cancellation or disabled voice never uploads later deltas", () => {
  const calls: string[] = [];
  let enabled = true,
    stops = 0;
  const speech = {
    beginReply: () => 8,
    appendReply: (_id: number, text: string) => calls.push(text),
    completeReply() {},
    stop() {
      stops++;
    },
  };
  const voice = new LiveReplyVoice({
    speech: () => speech,
    allowed: () => enabled,
    paint() {},
  });
  voice.chat({ type: "generation", active: true, requestKey: "a" });
  voice.chat({ type: "delta", requestKey: "old", text: "旧消息。" });
  voice.chat({ type: "delta", requestKey: "a", text: "测".repeat(300) });
  voice.complete("测".repeat(300));
  assert.equal(calls.join("").length, 240);
  voice.chat({ type: "generation", active: true, requestKey: "b" });
  voice.chat({
    type: "generation",
    active: false,
    requestKey: "b",
    reason: "failed",
  });
  voice.chat({ type: "delta", requestKey: "b", text: "迟到。" });
  assert.equal(calls.length, 5);
  assert.equal(stops, 1);
  enabled = false;
  assert.equal(
    voice.chat({ type: "generation", active: true, requestKey: "c" }),
    false,
  );
});
test("a completed sentence synthesizes before the rest of the AI reply arrives and is not replayed on completion", async () => {
  const calls: string[] = [],
    events: any[] = [];
  const speech = new OnlineSpeech({
    bridge: {
      connected: true,
      stream: async (
        text: string,
        _kind: string,
        _signal: AbortSignal,
        chunk: any,
      ) => {
        calls.push(text);
        chunk("AAAAAA==");
      },
    },
    onEvent: (value: any) => events.push(value),
  });
  const id = speech.beginReply();
  speech.appendReply(id, "宿主，我在呢。");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, ["宿主，我在呢。"]);
  assert.equal(
    events.some((e) => e.type === "audio-done"),
    false,
  );
  speech.appendReply(id, "今天想聊些什么呀？");
  speech.completeReply(id);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, ["宿主，我在呢。", "今天想聊些什么呀？"]);
  assert.equal(events.filter((e) => e.type === "audio-done").length, 1);
  speech.stop(true);
});
test("stopping live reply aborts current synthesis and drops every queued sentence", async () => {
  let finish!: () => void;
  const calls: string[] = [];
  let signal!: AbortSignal;
  const speech = new OnlineSpeech({
    bridge: {
      connected: true,
      stream: (text: string, _kind: string, s: AbortSignal) => {
        calls.push(text);
        signal = s;
        return new Promise<void>((r) => (finish = r));
      },
    },
  });
  const id = speech.beginReply();
  speech.appendReply(id, "第一句。");
  speech.appendReply(id, "第二句。");
  speech.completeReply(id);
  speech.stop(true);
  assert.equal(signal.aborted, true);
  finish();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, ["第一句。"]);
});
