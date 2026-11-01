import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
test("retired pet and speech entrypoints cannot authenticate, generate, speak or modify retained history", async () => {
  const store = createStore(":memory:", () => new Date("2026-11-01T00:00:00Z"));
  const user = store.createUser({
    nickname: "移除隔离",
    password: "Retirement-test-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  store.system.message(user.id, "user", "保留的旧桌宠消息", "pet-user");
  store.system.message(user.id, "system", "保留的旧桌宠回答", "pet-ai");
  const snapshot = JSON.stringify(store.exportData(user.id));
  const app = createApp(store);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  try {
    for (const path of [
      "/pet-connect",
      "/pet-chat-connect",
      "/pet-speech-connect",
      "/pet-connected",
      "/pet-connect.js",
      "/pet-connect.css",
      "/api/pet/chat/stream",
      "/api/pet/tasks/today",
      "/api/companion/tasks/draft",
      "/api/companion/event",
      "/api/speech/status",
      "/api/speech/synthesize",
      "/desktop/pet/main.cjs",
    ]) {
      for (const method of ["GET", "POST"]) {
        const response = await fetch(base + path, {
          method,
          headers: { "Content-Type": "application/json" },
          ...(method === "POST" ? { body: "{}" } : {}),
        });
        assert.equal(response.status, 410, `${method} ${path}`);
        assert.equal(response.headers.get("set-cookie"), null);
      }
    }
    assert.equal((await fetch(base + "/api/health")).status, 200);
    assert.equal((await fetch(base + "/api/dashboard")).status, 401);
    assert.equal(JSON.stringify(store.exportData(user.id)), snapshot);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});
