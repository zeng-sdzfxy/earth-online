import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  ChatBridge,
  validateChatPayload,
} = require("../desktop/pet/chat-bridge.cjs");
function fixture() {
  let guard: any;
  const responses: any[] = [];
  const paths: string[] = [];
  const account = {
    webRequest: { onBeforeRequest: (fn: any) => (guard = fn) },
    setPermissionRequestHandler() {},
    setPermissionCheckHandler() {},
    fetch: async (url: string) => {
      paths.push(url);
      return responses.shift();
    },
    clearStorageData: async () => {},
  };
  const bridge = new ChatBridge({
    BrowserWindow: class {},
    session: {
      fromPartition: (name: string) => {
        assert.match(name, /pet-chat-session/);
        assert.equal(name.startsWith("persist:"), false);
        return account;
      },
    },
    base: "http://127.0.0.1:3000",
  });
  return {
    bridge,
    responses,
    paths,
    guard: (url: string) => new Promise<any>((r) => guard({ url }, r)),
  };
}
test("chat network capability excludes tasks, memories, primary commands and remote URLs", async () => {
  const f = fixture();
  for (const path of [
    "/api/pet/tasks/today",
    "/api/memories",
    "/api/system/command/stream",
    "/api/pet/chat/state?userId=x",
  ])
    assert.equal((await f.guard("http://127.0.0.1:3000" + path)).cancel, true);
  assert.equal(
    (await f.guard("http://127.0.0.1:3000/api/pet/chat/state")).cancel,
    false,
  );
  assert.equal(
    (await f.guard("https://example.com/api/pet/chat/state")).cancel,
    true,
  );
});
test("chat state cannot restore a disconnected session after a late read", async () => {
  const f = fixture();
  let finish: any;
  f.responses.push(new Promise((r) => (finish = r)));
  const pending = f.bridge.read();
  await f.bridge.disconnect();
  finish(
    new Response(
      JSON.stringify({
        preferences: { generation: 0, revision: 1, personality: "companion" },
        aiReady: true,
      }),
      { status: 200 },
    ),
  );
  await assert.rejects(pending, /revoked|撤回/);
  assert.equal(f.bridge.connected, false);
});
test("stream requires a done marker and never treats interrupted text as complete", async () => {
  const f = fixture();
  f.responses.push(new Response('{"type":"delta","text":"片段"}\n'));
  await assert.rejects(
    f.bridge.send(
      {
        text: "你好",
        requestKey: "00000000-0000-4000-8000-000000000001",
        revision: 1,
        generation: 0,
        includeContext: false,
      },
      () => {},
    ),
    /未完成|中断/,
  );
});
test("desktop payload accepts only bounded text and fixed scope fields", () => {
  assert.throws(() => validateChatPayload({ text: "hi", url: "https://bad" }));
  assert.throws(() =>
    validateChatPayload({ text: "a".repeat(2001), requestKey: "x" }),
  );
});
