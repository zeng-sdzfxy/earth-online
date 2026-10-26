import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { SpeechBridge } = require("../desktop/pet/speech-bridge.cjs");
function fixture() {
  let guard: any, reply: any;
  const requests: any[] = [];
  const account = {
    setPermissionRequestHandler() {},
    setPermissionCheckHandler() {},
    webRequest: { onBeforeRequest: (fn: any) => (guard = fn) },
    clearStorageData: async () => {},
    fetch: (url: string, init: any) => {
      requests.push({ url, init });
      return url.endsWith("/logout")
        ? Promise.resolve({ ok: true })
        : new Promise((r) => (reply = r));
    },
  };
  const bridge = new SpeechBridge({
    BrowserWindow: class {},
    session: {
      fromPartition: (name: string) => {
        assert.match(name, /^pet-speech-session-/);
        assert.ok(!name.startsWith("persist:"));
        return account;
      },
    },
    base: "http://127.0.0.1:3000",
  });
  return {
    bridge,
    requests,
    guard: (url: string) => new Promise<any>((r) => guard({ url }, r)),
    resolve: (r: any) => reply(r),
  };
}
test("speech connection owns its own nonpersistent session and cannot reach chat/tasks/memory", async () => {
  const f = fixture();
  for (const path of [
    "/pet-speech-connect",
    "/pet-speech-connected",
    "/api/speech/status",
    "/api/speech/synthesize",
    "/api/auth/login",
  ])
    assert.equal((await f.guard("http://127.0.0.1:3000" + path)).cancel, false);
  for (const url of [
    "http://127.0.0.1:3000/api/pet/chat/stream",
    "http://127.0.0.1:3000/api/pet/tasks/today",
    "http://127.0.0.1:3000/api/memories",
    "http://127.0.0.1:3000/api/speech/status?user=other",
    "https://example.com",
  ])
    assert.equal((await f.guard(url)).cancel, true);
});
test("voice request contains only current text, kind and consent; disconnect suppresses old audio", async () => {
  const f = fixture();
  f.bridge.connected = true;
  const abort = new AbortController();
  const work = f.bridge.synthesize("current reply", "reply", abort.signal);
  const body = JSON.parse(f.requests[0].init.body);
  assert.equal(body.text, "current reply");
  assert.equal(body.kind, "reply");
  assert.equal(body.consent, "chelsie-v1");
  assert.deepEqual(Object.keys(body).sort(), [
    "consent",
    "kind",
    "requestKey",
    "text",
  ]);
  await f.bridge.disconnect();
  f.resolve({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "audio/wav" }),
    arrayBuffer: async () => new Uint8Array([1, 2]).buffer,
  });
  await assert.rejects(work, /revoked/);
  assert.equal(f.bridge.connected, false);
});
