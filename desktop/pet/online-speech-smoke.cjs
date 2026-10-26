// Native renderer playback uses silent synthetic PCM, never a TTS request.
const assert = require("node:assert/strict");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async function onlineSpeechSmoke(ctx, check) {
  const { win, speech, speechEvent } = ctx,
    acks = [];
  const old = speech.ack;
  speech.ack = (value) => {
    acks.push(value);
    if (value.event !== "phrase")
      speechEvent({
        type: value.event === "start" ? "start" : "end",
        id: value.id,
      });
    return true;
  };
  try {
    const data = Buffer.alloc(44 + 24000);
    data.write("RIFF");
    data.writeUInt32LE(data.length - 8, 4);
    data.write("WAVEfmt ", 8);
    data.writeUInt32LE(16, 16);
    data.writeUInt16LE(1, 20);
    data.writeUInt16LE(1, 22);
    data.writeUInt32LE(24000, 24);
    data.writeUInt32LE(48000, 28);
    data.writeUInt16LE(2, 32);
    data.writeUInt16LE(16, 34);
    data.write("data", 36);
    data.writeUInt32LE(24000, 40);
    speechEvent({ type: "text", id: 90210, text: "静音合成音频播放验证" });
    speechEvent({
      type: "audio",
      id: 90210,
      data: data.toString("base64"),
      mime: "audio/wav",
      volume: 0,
    });
    for (let i = 0; i < 80 && !acks.some((a) => a.event === "end"); i++)
      await wait(50);
    check("native Blob audio acknowledges real start and end without TTS", () =>
      assert.deepEqual(
        acks.map((a) => a.event),
        ["start", "end"],
      ),
    );
    const rejected = await win.webContents.executeJavaScript(
      "window.pet.audioAck({id:1,event:'start',url:'https://example.com'}).then(()=>false,()=>true)",
    );
    check("native audio ACK rejects extra capabilities", () =>
      assert.equal(rejected, true),
    );
    acks.length = 0;
    speechEvent({ type: "text", id: 90211, text: "流式静音PCM首片验证" });
    speechEvent({
      type: "audio-pcm",
      id: 90211,
      data: Buffer.alloc(4800).toString("base64"),
      volume: 0,
    });
    for (let i = 0; i < 100 && !acks.some((a) => a.event === "start"); i++)
      await wait(20);
    check("native PCM starts before synthesis completion", () =>
      assert.deepEqual(
        acks.map((a) => a.event),
        ["start"],
      ),
    );
    speechEvent({ type: "audio-done", id: 90211 });
    for (let i = 0; i < 100 && !acks.some((a) => a.event === "end"); i++)
      await wait(20);
    check("native PCM completes only after final samples drain", () =>
      assert.deepEqual(
        acks.map((a) => a.event),
        ["start", "end"],
      ),
    );
    await win.webContents.executeJavaScript(
      `window.__voiceContextCreations=0;window.AudioContext=class extends AudioContext{constructor(...args){super(...args);window.__voiceContextCreations++;}};true`,
    );
    acks.length = 0;
    speechEvent({ type: "text", id: 90212, text: "按句同步验证" });
    for (const phrase of [0, 1]) {
      speechEvent({
        type: "audio-pcm",
        id: 90212,
        phrase,
        data: Buffer.alloc(4800).toString("base64"),
        volume: 0,
      });
      speechEvent({ type: "audio-phrase-end", id: 90212 });
    }
    speechEvent({ type: "audio-done", id: 90212 });
    for (let i = 0; i < 100 && !acks.some((a) => a.event === "end"); i++)
      await wait(20);
    check(
      "native phrase markers follow the audio clock through the sandbox",
      () =>
        assert.deepEqual(
          acks.map((a) =>
            a.event === "phrase" ? `phrase-${a.index}` : a.event,
          ),
          ["start", "phrase-0", "phrase-1", "end"],
        ),
    );
    const created = await win.webContents.executeJavaScript(
      "window.__voiceContextCreations",
    );
    check("repeated speech reuses the audio device context", () =>
      assert.equal(created, 0),
    );
    const { OnlineSpeech } = require("./online-speech.cjs");
    const { LiveReplyVoice } = require("./live-reply-voice.cjs");
    const calls = [];
    let live;
    const online = new OnlineSpeech({
      bridge: {
        connected: true,
        stream: async (text, _kind, _signal, onChunk) => {
          calls.push(text);
          onChunk(Buffer.alloc(9600).toString("base64"));
        },
      },
      volume: 0,
      onEvent: (event) => {
        live?.speechEvent(event);
        speechEvent(event);
      },
    });
    live = new LiveReplyVoice({
      speech: () => online,
      allowed: () => true,
      paint: (text, label, expire = false) =>
        ctx.replyWindow.update(text, label, expire),
    });
    acks.length = 0;
    speech.ack = (value) => {
      acks.push(value);
      return online.ack(value);
    };
    try {
      live.chat({
        type: "generation",
        active: true,
        requestKey: "offline-live-reply",
      });
      live.chat({
        type: "delta",
        requestKey: "offline-live-reply",
        text: "宿主，我在呢。",
      });
      for (let i = 0; i < 150 && !acks.some((a) => a.event === "phrase"); i++)
        await wait(20);
      check(
        "live reply speaks and reveals the first sentence before the rest of the answer exists",
        () => {
          assert.deepEqual(calls, ["宿主，我在呢。"]);
          assert.ok(acks.some((a) => a.event === "phrase"));
          assert.equal(live.state.done, false);
          assert.equal(ctx.replyWindow.text, "宿主，我在呢。");
          assert.match(ctx.replyWindow.label, /未完成/);
        },
      );
      live.chat({
        type: "delta",
        requestKey: "offline-live-reply",
        text: "今天也慢慢来。",
      });
      live.complete("宿主，我在呢。今天也慢慢来。");
      for (let i = 0; i < 150 && !acks.some((a) => a.event === "end"); i++)
        await wait(20);
      check(
        "live reply does not replay saved text and restores the full reply after audio drains",
        () => {
          assert.ok(acks.some((a) => a.event === "end"));
          assert.deepEqual(calls, ["宿主，我在呢。", "今天也慢慢来。"]);
          assert.equal(ctx.replyWindow.text, "宿主，我在呢。今天也慢慢来。");
        },
      );
    } finally {
      online.stop(true);
    }
  } finally {
    speech.ack = old;
    speechEvent({ type: "audio-stop", id: 90210 });
    speechEvent({ type: "clear", id: 90210 });
    speechEvent({ type: "audio-stop", id: 90211 });
    speechEvent({ type: "clear", id: 90211 });
    speechEvent({ type: "audio-stop", id: 90212 });
    speechEvent({ type: "clear", id: 90212 });
  }
};
