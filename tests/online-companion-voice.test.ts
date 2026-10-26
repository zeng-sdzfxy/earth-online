import { test } from "node:test";
import assert from "node:assert/strict";
import { OnlineCompanionVoice } from "../src/companion/online-voice.ts";
function fakeAudio() {
  return {
    src: "",
    volume: 1,
    onplay: null,
    onended: null,
    onerror: null,
    paused: true,
    play() {
      this.paused = false;
      (this.onplay as any)?.();
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    },
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
test("online voice uses fixed consent/current text and waits for actual play; duplicate events cost no second request", async () => {
  const requests: any[] = [],
    events: any[] = [],
    audio = fakeAudio(),
    revoked: string[] = [];
  const v = new OnlineCompanionVoice({
    transport: (async (path, init) => {
      requests.push({ path, body: JSON.parse(String(init?.body)) });
      return new Response(new Uint8Array([1, 2]), {
        headers: { "content-type": "audio/wav" },
      });
    }) as typeof fetch,
    audio: () => audio as any,
    objectURL: () => "blob:one",
    revokeURL: (u) => revoked.push(u),
    onState: (e) => events.push(e),
  });
  assert.equal(v.say("id", "hello"), false);
  v.available = true;
  v.enabled = true;
  v.volume = 0.25;
  assert.equal(v.say("id", "你好"), true);
  assert.equal(v.say("id", "你好"), false);
  await flush();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.consent, "chelsie-v1");
  assert.equal(requests[0].body.text, "你好");
  assert.equal(requests[0].body.kind, "system");
  assert.equal(audio.volume, 0.25);
  assert.equal(events.at(-1).type, "playing");
  (audio.onended as any)();
  assert.equal(events.at(-1).type, "ended");
  assert.deepEqual(revoked, ["blob:one"]);
});
test("stopping during synthesis suppresses late audio and failure never falls back to mechanical speech", async () => {
  let release!: (r: Response) => void,
    played = 0;
  const events: any[] = [];
  const v = new OnlineCompanionVoice({
    transport: (() =>
      new Promise<Response>((r) => (release = r))) as typeof fetch,
    audio: () => {
      played++;
      return fakeAudio() as any;
    },
    objectURL: () => "blob:late",
    revokeURL: () => {},
    onState: (e) => events.push(e),
  });
  v.available = true;
  v.enabled = true;
  v.say("late", "不要迟到播放");
  v.stop();
  release(
    new Response(new Uint8Array([1]), {
      headers: { "content-type": "audio/wav" },
    }),
  );
  await flush();
  assert.equal(played, 0);
  assert.ok(!events.some((e) => e.type === "playing"));
  const bad = new OnlineCompanionVoice({
    transport: (async () =>
      Response.json(
        { error: "voice unavailable" },
        { status: 503 },
      )) as typeof fetch,
    audio: () => {
      played++;
      return fakeAudio() as any;
    },
    objectURL: () => "blob:x",
    revokeURL: () => {},
    onState: (e) => events.push(e),
  });
  bad.available = true;
  bad.enabled = true;
  bad.say("bad", "只保留文字");
  await flush();
  assert.equal(events.at(-1).type, "error");
  assert.equal(played, 0);
});
