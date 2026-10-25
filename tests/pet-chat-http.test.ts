import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
test("HTTP chat requires existing identity, exact scope, stores pet history and streams done", async () => {
  const dir = `artifacts/p004/http-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const store = createStore(dir + "/test.sqlite");
  const user = store.createUser({
    nickname: "HTTP合成",
    password: "Pet-chat-test-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  let calls = 0;
  const provider = {
    status: () => ({
      configured: true,
      source: "test",
      region: "test",
      model: "mock",
    }),
    json: async () => ({}),
    chat: async () => {
      calls++;
      return "仅合成回复";
    },
  };
  const server = createApp(store, { aiProvider: provider }).listen(
    0,
    "127.0.0.1",
  );
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("address");
  const base = `http://127.0.0.1:${address.port}`;
  const headers = {
    "Content-Type": "application/json",
    Cookie: "earth_session=" + store.createSession(user.id),
  };
  const post = (path: string, body: unknown) =>
    fetch(base + "/api/pet/chat/" + path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(base + "/api/pet/chat/state")).status, 401);
    assert.equal(
      (await fetch(base + "/api/pet/chat/state?userId=x", { headers })).status,
      400,
    );
    assert.equal(
      (
        await fetch(base + "/api/pet/chat/state", {
          headers: { ...headers, Origin: "https://bad.invalid" },
        })
      ).status,
      403,
    );
    const state = await fetch(base + "/api/pet/chat/state", { headers });
    assert.match(state.headers.get("cache-control")!, /no-store/);
    assert.deepEqual(Object.keys(await state.json()).sort(), [
      "aiReady",
      "preferences",
      "usage",
    ]);
    assert.equal(
      (
        await post("stream", {
          text: "hi",
          requestKey: randomUUID(),
          revision: 1,
          generation: 0,
          memories: true,
        })
      ).status,
      400,
    );
    const body = {
      text: "hello",
      requestKey: randomUUID(),
      revision: 1,
      generation: 0,
      includeContext: false,
    };
    const answer = await post("stream", body);
    const events = (await answer.text())
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s));
    assert.equal(events.at(-1).type, "done");
    assert.equal(calls, 1);
    await (await post("stream", body)).text();
    assert.equal(calls, 1);
    assert.equal(
      (await (await post("history", { generation: 0 })).json()).items.length,
      2,
    );
    assert.equal((await post("history", { generation: 1 })).status, 400);
    await post("archive", { revision: 1, requestKey: randomUUID() });
    assert.equal(
      (await (await post("history", { generation: 0 })).json()).items.length,
      2,
    );
    assert.equal((await fetch(base + "/pet-chat-connect")).status, 200);
    const connectScript = await (await fetch(base + "/pet-connect.js")).text();
    assert.match(connectScript, /pet-chat-connected/);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});
