import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  PetChatWindow,
  validateInlineAction,
} = require("../desktop/pet/chat-window.cjs");
const body = {
  requestKey: "00000000-0000-4000-8000-000000000001",
  text: "独立合成输入",
  revision: 1,
  generation: 0,
  includeContext: false,
};
function fixture() {
  const events: any[] = [],
    replies: string[] = [];
  const account = {
    setPermissionRequestHandler() {},
    setPermissionCheckHandler() {},
    webRequest: { onBeforeRequest() {} },
    fetch() {
      throw Error("No network in unit fixture");
    },
  };
  const manager = new PetChatWindow({
    BrowserWindow: class {},
    session: { fromPartition: () => account },
    base: "http://127.0.0.1:3000",
    onReply: (text: string) => replies.push(text),
    onStopVoice: () => {},
    onEvent: (event: any) => events.push(event),
  });
  manager.bridge.connected = true;
  manager.bridge.read = async () => ({
    preferences: { revision: 1, generation: 0 },
    aiReady: true,
  });
  const owner = { isDestroyed: () => false };
  return { manager, events, replies, owner };
}
test("inline generation completes without opening a history window", async () => {
  const f = fixture();
  f.manager.bridge.send = async () => ({ reply: "完整回答" });
  assert.deepEqual(await f.manager.act("send", body, f.owner), {
    reply: "完整回答",
  });
  assert.deepEqual(f.replies, ["完整回答"]);
  assert.equal(f.manager.window, undefined);
});
test("closing another entry never cancels the owner; owner close suppresses late reply", async () => {
  const f = fixture();
  let complete: any;
  f.manager.bridge.send = (_body: any, _emit: any, signal: AbortSignal) =>
    new Promise((resolve, reject) => {
      complete = resolve;
      signal.addEventListener("abort", () => reject(Error("aborted")));
    });
  const request = f.manager.act("send", body, f.owner);
  f.manager.stopFor({ isDestroyed: () => false });
  assert.ok(f.manager.active);
  f.manager.stopFor(f.owner);
  await assert.rejects(request, /停止/);
  complete({ reply: "迟到" });
  assert.deepEqual(f.replies, []);
});
test("both entries share one generation lock and publish true lifecycle events", async () => {
  const f = fixture();
  let complete: any;
  f.manager.bridge.send = () => new Promise((resolve) => (complete = resolve));
  const pending = f.manager.act("send", body, f.owner);
  await assert.rejects(
    f.manager.act(
      "send",
      { ...body, requestKey: "00000000-0000-4000-8000-000000000002" },
      f.owner,
    ),
    /正在回答/,
  );
  complete({ reply: "完整" });
  await pending;
  assert.deepEqual(
    f.events
      .filter((e) => e.type === "generation")
      .map((e) => [e.active, e.reason ?? null]),
    [
      [true, null],
      [false, "done"],
    ],
  );
});
test("inline IPC cannot request history writes, tools, identities or arbitrary routes", () => {
  for (const action of ["archive", "tone", "history", "tasks", "fetch", "exec"])
    assert.throws(() => validateInlineAction(action, {}));
  assert.deepEqual(validateInlineAction("send", body), body);
  assert.throws(() =>
    validateInlineAction("send", { ...body, memories: true }),
  );
});
