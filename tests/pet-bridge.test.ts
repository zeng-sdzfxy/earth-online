import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";
const require = createRequire(import.meta.url);
const { TaskBridge } = require("../desktop/pet/task-bridge.cjs");
function fixture() {
  let readResolve: any;
  let guard: any;
  const account = {
    setPermissionRequestHandler() {},
    setPermissionCheckHandler() {},
    webRequest: { onBeforeRequest: (fn: any) => (guard = fn) },
    clearStorageData: async () => {},
    fetch: (url: string) =>
      url.endsWith("/logout")
        ? Promise.resolve({ ok: true })
        : new Promise((r) => {
            readResolve = r;
          }),
  };
  class FakeWindow extends EventEmitter {
    dead = false;
    webContents: any = new EventEmitter();
    constructor(public options: any) {
      super();
      this.webContents.setWindowOpenHandler = () => {};
    }
    show() {}
    focus() {}
    isDestroyed() {
      return this.dead;
    }
    close() {
      this.dead = true;
      this.emit("closed");
    }
    loadURL() {
      return Promise.resolve();
    }
  }
  const bridge = new TaskBridge({
    BrowserWindow: FakeWindow,
    session: {
      fromPartition: (partition: string) => {
        assert.ok(!partition.startsWith("persist:"));
        return account;
      },
    },
    base: "http://127.0.0.1:3000",
  });
  return {
    bridge,
    get resolve() {
      return readResolve;
    },
    guard: (url: string) =>
      new Promise((r) => guard({ url, method: "GET" }, r)),
  };
}
const snapshot = {
  today: "2026-10-25",
  timezone: "Asia/Shanghai",
  asOf: "2026-10-25T02:00:00.000Z",
  pending: [],
};
test("closing connection window rejects a late authenticated response", async () => {
  const f = fixture();
  f.bridge.connect();
  const window = f.bridge.window;
  await Promise.resolve();
  window.webContents.emit(
    "did-navigate",
    {},
    "http://127.0.0.1:3000/pet-connected",
  );
  await Promise.resolve();
  window.close();
  f.resolve({ ok: true, json: async () => snapshot });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(f.bridge.connected, false);
});
test("disconnect cannot be overwritten by an old 401 response", async () => {
  const f = fixture();
  f.bridge.connected = true;
  const pending = f.bridge.read();
  await f.bridge.disconnect();
  f.resolve({ status: 401, ok: false });
  await assert.rejects(pending, /revoked/);
  assert.equal(f.bridge.error, "未连接今日任务");
});
test("task session cannot request other business routes or remote URLs", async () => {
  const f = fixture();
  for (const url of [
    "http://127.0.0.1:3000/api/dashboard",
    "http://127.0.0.1:3000/api/memory",
    "https://example.com",
    "http://127.0.0.1:3000/api/pet/tasks/today?userId=other",
  ])
    assert.deepEqual(await f.guard(url), { cancel: true });
  assert.deepEqual(await f.guard("http://127.0.0.1:3000/api/pet/tasks/today"), {
    cancel: false,
  });
});
