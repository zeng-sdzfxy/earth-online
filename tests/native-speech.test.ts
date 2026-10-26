import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  OnlineSpeech,
  validAudioAck,
} = require("../desktop/pet/online-speech.cjs");
test("online native voice never speaks or uploads until explicitly connected; silent mode stays text-only", async () => {
  let calls = 0;
  const events: any[] = [];
  const bridge = {
    connected: false,
    synthesize: async () => {
      calls++;
      return { data: "AAAA", mime: "audio/wav" };
    },
  };
  const s = new OnlineSpeech({ bridge, onEvent: (e: any) => events.push(e) });
  await s.init();
  s.say("hello", true, "greeting");
  await new Promise((r) => setImmediate(r));
  assert.equal(calls, 0);
  assert.equal(events[0].type, "text");
  assert.match(s.status().error, /连接/);
  bridge.connected = true;
  s.say("silent", false);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls, 0);
});
test("actual playback acknowledgements drive mouth timing and a replaced or stopped request cannot play late", async () => {
  let release!: (v: any) => void;
  const events: any[] = [];
  const bridge = {
    connected: true,
    synthesize: () => new Promise((r) => (release = r)),
  };
  const s = new OnlineSpeech({ bridge, onEvent: (e: any) => events.push(e) });
  const id = s.say("柔和而有活力", true, "reply");
  await new Promise((r) => setImmediate(r));
  s.stop(true);
  release({ data: "AAAA", mime: "audio/wav" });
  await new Promise((r) => setImmediate(r));
  assert.ok(!events.some((e) => e.type === "audio"));
  assert.equal(s.ack({ id, event: "start" }), false);
  bridge.synthesize = async () => ({ data: "AAAA", mime: "audio/wav" });
  const next = s.say("再试一次", true, "task");
  await new Promise((r) => setImmediate(r));
  assert.ok(events.some((e) => e.id === next && e.type === "audio"));
  assert.ok(!events.some((e) => e.id === next && e.type === "start"));
  assert.equal(s.ack({ id: next, event: "start" }), true);
  assert.equal(s.status().busy, true);
  assert.equal(s.ack({ id: next, event: "end" }), true);
  assert.equal(s.status().busy, false);
  s.stop(true);
});
test("native audio ack and output are strictly bounded", () => {
  assert.equal(validAudioAck({ id: 1, event: "start" }), true);
  for (const v of [
    { id: 1, event: "start", url: "bad" },
    { id: -1, event: "end" },
    { id: 1, event: "fetch" },
  ])
    assert.equal(validAudioAck(v), false);
});

test("reconstructing online voice does not reuse an old playback ID", async () => {
  const bridge = {
    connected: true,
    synthesize: async () => ({ data: "AAAA", mime: "audio/wav" }),
  };
  const first = new OnlineSpeech({ bridge });
  const old = first.say("first", true);
  await new Promise((r) => setImmediate(r));
  first.stop(true);
  const second = new OnlineSpeech({ bridge });
  const next = second.say("second", true);
  await new Promise((r) => setImmediate(r));
  assert.notEqual(next, old);
  assert.equal(second.ack({ id: old, event: "start" }), false);
  second.stop(true);
});
