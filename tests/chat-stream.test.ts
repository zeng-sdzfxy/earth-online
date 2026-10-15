import { test } from "node:test";
import assert from "node:assert/strict";
import { BailianClient } from "../server/system/bailian.ts";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";

test("provider emits split UTF-8 SSE deltas before upstream completion", async () => {
  const encoder = new TextEncoder();
  let finish!: () => void;
  const gate = new Promise<void>((r) => (finish = r));
  const transport: typeof fetch = async (_url, init) => {
    assert.equal(JSON.parse(String(init?.body)).stream, true);
    const bytes = encoder.encode(
      'data: {"choices":[{"delta":{"content":"宿主"}}]}\r\n\r\n',
    );
    return new Response(
      new ReadableStream({
        async start(controller) {
          controller.enqueue(bytes.slice(0, 53));
          controller.enqueue(bytes.slice(53));
          await gate;
          controller.enqueue(
            encoder.encode(
              'data: {"choices":[{"delta":{"content":"，继续。"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
  };
  const client = new BailianClient(transport);
  client.useOwnerCredential("test-placeholder-only");
  const iterator = client.chatStream("test", {});
  assert.equal((await iterator.next()).value, "宿主");
  finish();
  let rest = "";
  for await (const delta of iterator) rest += delta;
  assert.equal(rest, "，继续。");
});

test("stream HTTP delivers deltas, saves final reply once and preserves partial failure", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "stream-test",
    password: "test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  let fail = false;
  const provider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    json: async () => ({}),
    chat: async () => "legacy",
    async *chatStream() {
      yield "宿主";
      await new Promise((r) => setTimeout(r, 30));
      if (fail) throw new Error("secret upstream detail");
      yield "，行动吧。";
    },
  };
  const server = createApp(store, { aiProvider: provider }).listen(
    0,
    "127.0.0.1",
  );
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const cookie = `earth_session=${store.createSession(user.id)}`;
  const send = () =>
    fetch(`http://127.0.0.1:${address.port}/api/system/command/stream`, {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ text: "今天如何开始" }),
    });
  try {
    const response = await send();
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type")!, /ndjson/);
    const reader = response.body!.getReader();
    let received = "";
    while (!received.includes('"delta"'))
      received += new TextDecoder().decode((await reader.read()).value);
    assert.ok(!received.includes('"done"'));
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      received += new TextDecoder().decode(part.value);
    }
    assert.ok(received.includes('"done"'));
    assert.equal(
      store.system
        .messages(user.id)
        .filter((m) => m.role === "system")
        .at(-1)?.content,
      "宿主，行动吧。",
    );
    fail = true;
    const failed = await (await send()).text();
    assert.ok(failed.includes('"error"'));
    assert.ok(!failed.includes("secret upstream detail"));
    assert.equal(
      store.system.messages(user.id).filter((m) => m.role === "system").length,
      1,
    );
    assert.equal(
      store.system.messages(user.id).filter((m) => m.role === "user").length,
      2,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});

import { SystemService } from "../server/system/service.ts";
test("cancelled and overlapping commands do not save partial replies or duplicate host messages", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "cancel-test",
    password: "test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const provider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    json: async () => ({}),
    chat: async () => "legacy",
    async *chatStream() {
      yield "开头";
      await gate;
      yield "后续";
    },
  };
  const service = new SystemService(store, provider);
  const controller = new AbortController();
  let first!: () => void;
  const emitted = new Promise<void>((r) => (first = r));
  try {
    const running = service.command(
      user.id,
      "试试看",
      () => first(),
      controller.signal,
    );
    await emitted;
    await assert.rejects(
      () => service.command(user.id, "重复发送", () => {}),
      /正在回应/,
    );
    controller.abort();
    release();
    await assert.rejects(() => running);
    assert.equal(
      store.system.messages(user.id).filter((m) => m.role === "system").length,
      0,
    );
    assert.equal(
      store.system.messages(user.id).filter((m) => m.role === "user").length,
      1,
    );
    await service.command(user.id, "重新发送");
    assert.equal(store.system.messages(user.id).at(-1)?.content, "legacy");
  } finally {
    store.close();
  }
});

test("upstream stream ending without DONE rejects incomplete response", async () => {
  const client = new BailianClient(
    async () =>
      new Response('data: {"choices":[{"delta":{"content":"不完整"}}]}\n\n'),
  );
  client.useOwnerCredential("test-placeholder-only");
  await assert.rejects(async () => {
    for await (const _delta of client.chatStream("test", {})) {
    }
  }, /连接中断/);
});
