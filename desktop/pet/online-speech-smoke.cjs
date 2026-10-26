// Native renderer playback uses silent synthetic PCM, never a TTS request.
const assert = require("node:assert/strict");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async function onlineSpeechSmoke(ctx, check) {
  const { win, speech, speechEvent } = ctx,
    acks = [];
  const old = speech.ack;
  speech.ack = (value) => {
    acks.push(value);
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
  } finally {
    speech.ack = old;
    speechEvent({ type: "audio-stop", id: 90210 });
    speechEvent({ type: "clear", id: 90210 });
    speechEvent({ type: "audio-stop", id: 90211 });
    speechEvent({ type: "clear", id: 90211 });
  }
};
