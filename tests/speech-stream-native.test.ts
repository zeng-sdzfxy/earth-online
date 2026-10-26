import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { OnlineSpeech } = require("../desktop/pet/online-speech.cjs");
const { SpeechBridge } = require("../desktop/pet/speech-bridge.cjs");
const pcm = Buffer.alloc(4800).toString("base64");
test("sandbox subscription forwards only known PCM lifecycle frames", () => {
  let api: any, listener: any;
  const ctx = vm.createContext({
    require: () => ({
      contextBridge: {
        exposeInMainWorld: (_name: string, value: any) => (api = value),
      },
      ipcRenderer: { on: (_name: string, fn: any) => (listener = fn) },
    }),
  });
  vm.runInContext(readFileSync("desktop/pet/preload.cjs", "utf8"), ctx);
  const events: any[] = [];
  api.onSpeech((value: any) => events.push(value));
  listener({}, { type: "audio-pcm", id: 3, data: pcm });
  listener({}, { type: "audio-done", id: 3 });
  listener({}, { type: "arbitrary-command", id: 3 });
  assert.deepEqual(
    events.map((e) => e.type),
    ["audio-pcm", "audio-done"],
  );
});
test("native bridge forwards PCM before the response ends and cancels its reader", async () => {
  let finish!: () => void;
  let cancelled = false;
  const bridge = new SpeechBridge({
    BrowserWindow: class {},
    base: "http://127.0.0.1:3000",
    session: {
      fromPartition: () => ({
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        webRequest: { onBeforeRequest() {} },
        fetch: async (_url: string, init: any) => {
          assert.equal(init.headers.Accept, "application/x-ndjson");
          return new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(
                  new TextEncoder().encode(
                    JSON.stringify({
                      type: "format",
                      sampleRate: 24000,
                      channels: 1,
                      encoding: "pcm_s16le",
                    }) +
                      "\n" +
                      JSON.stringify({ type: "pcm", data: pcm }) +
                      "\n",
                  ),
                );
                finish = () => {
                  c.enqueue(new TextEncoder().encode('{"type":"done"}\n'));
                  c.close();
                };
              },
              cancel() {
                cancelled = true;
              },
            }),
            { headers: { "Content-Type": "application/x-ndjson" } },
          );
        },
      }),
    },
  });
  bridge.connected = true;
  const chunks: any[] = [];
  const work = bridge.stream(
    "当前文字",
    "reply",
    new AbortController().signal,
    (part: any) => chunks.push(part),
  );
  for (let i = 0; i < 50 && !chunks.length; i++)
    await new Promise((r) => setTimeout(r, 5));
  assert.equal(chunks[0], pcm);
  finish();
  await work;
  assert.equal(cancelled, false);
});
test("native controller sends first PCM immediately and stop prevents late chunks", async () => {
  const events: any[] = [];
  let chunk!: (data: string) => void, finish!: () => void;
  const bridge = {
    connected: true,
    stream: (_t: string, _k: string, _s: AbortSignal, onChunk: any) => {
      chunk = onChunk;
      return new Promise<void>((r) => (finish = r));
    },
    synthesize: () => {
      throw Error("must not buffer full audio");
    },
  };
  const speech = new OnlineSpeech({
    bridge,
    onEvent: (e: any) => events.push(e),
  });
  const id = speech.say("当前已保存的回答", true, "reply");
  chunk(pcm);
  assert.ok(events.some((e) => e.type === "audio-pcm" && e.id === id));
  assert.equal(speech.ack({ id, event: "start" }), true);
  speech.stop(true);
  const count = events.length;
  chunk(pcm);
  finish();
  await new Promise((r) => setImmediate(r));
  assert.equal(events.length, count);
});
test("PCM renderer starts before stream done, schedules chunks consecutively, and stop releases every source", async () => {
  const sources: any[] = [],
    acks: any[] = [],
    contexts: any[] = [];
  class AudioContextStub {
    epoch = Date.now();
    get currentTime() {
      return (Date.now() - this.epoch) / 1000;
    }
    state = "running";
    destination = {};
    closed = false;
    constructor() {
      contexts.push(this);
    }
    createGain() {
      return { gain: { value: 1 }, connect() {} };
    }
    createBuffer(_c: number, frames: number, rate: number) {
      return {
        duration: frames / rate,
        getChannelData: () => new Float32Array(frames),
      };
    }
    createBufferSource() {
      const source: any = {
        connect() {},
        start(time: number) {
          source.time = time;
        },
        stop() {
          source.stopped = true;
        },
      };
      sources.push(source);
      return source;
    }
    resume() {
      return Promise.resolve();
    }
    close() {
      this.closed = true;
      return Promise.resolve();
    }
  }
  const context = vm.createContext({
    AudioContext: AudioContextStub,
    Uint8Array,
    DataView,
    Float32Array,
    atob,
    setTimeout,
    clearTimeout,
    document: { addEventListener() {} },
    window: { addEventListener() {} },
  });
  vm.runInContext(
    readFileSync("desktop/pet/online-audio.js", "utf8").replaceAll(
      "export ",
      "",
    ),
    context,
  );
  context.ack = (v: any) => acks.push(v);
  context.value = { id: 7, type: "audio-pcm", data: pcm, volume: 0.3 };
  vm.runInContext("receiveOnlineAudio(value,ack)", context);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(acks[0]?.event, "start");
  assert.equal(sources.length, 1);
  vm.runInContext("receiveOnlineAudio(value,ack)", context);
  await new Promise((r) => setImmediate(r));
  assert.ok(
    Math.abs(sources[1].time - sources[0].time - sources[0].buffer.duration) <
      1e-6,
  );
  sources[0].onended();
  assert.equal(acks.length, 1);
  context.value = { id: 7, type: "audio-stop" };
  vm.runInContext("receiveOnlineAudio(value,ack)", context);
  assert.ok(sources[1].stopped);
  assert.equal(contexts[0].closed, false);
  vm.runInContext("shutdownOnlineAudio()", context);
  assert.equal(contexts[0].closed, true);
  sources[1].onended();
  assert.equal(acks.length, 1);
});
