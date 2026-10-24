import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { SystemService } from "../server/system/service.ts";
import type { AIProvider } from "../server/system/bailian.ts";

function fixture() {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "isolated",
    password: "isolated-password",
    timezone: "UTC",
    attributes: {},
  });
  return { store, user };
}
test("HTTP memory is authenticated, same-origin, revision checked, exportable and level one", async () => {
  const { store, user } = fixture();
  const audit: unknown[] = [];
  const server = createApp(store, {
    audit: (event) => {
      audit.push(event);
    },
  }).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    token = store.createSession(user.id);
  const request = (
    path: string,
    body?: unknown,
    extra: Record<string, string> = {},
  ) =>
    fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Cookie: `earth_session=${token}`,
        ...extra,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  try {
    assert.equal((await fetch(base + "/memories")).status, 401);
    // Cookie name is the existing identity contract.
    const login = await fetch(base + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "isolated-password" }),
    });
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    const auth = { Cookie: cookie };
    assert.equal(
      (
        await request(
          "/memories",
          { content: "Private fact", kind: "manual", sensitive: true },
          { ...auth, Origin: "https://other.invalid" },
        )
      ).status,
      403,
    );
    const created = await request(
      "/memories",
      { content: "Private fact", kind: "manual", sensitive: true },
      auth,
    );
    assert.equal(created.status, 201);
    const item = await created.json();
    assert.equal(
      (
        await request(
          `/memories/${item.id}`,
          {
            revision: 1,
            action: "confirm",
            purposes: ["dialogue"],
            expiresAt: null,
          },
          auth,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await request(
          `/memories/${item.id}`,
          { revision: 1, action: "disable" },
          auth,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await request(
          `/memories/${item.id}`,
          { revision: 2, action: "confirm", purposes: [], expiresAt: null },
          auth,
        )
      ).status,
      400,
    );
    const exported = await (await request("/export", undefined, auth)).json();
    assert.equal(exported.tables.memory_items[0].content, "Private fact");
    assert.equal(
      (await request(`/memories/${item.id}/delete`, { revision: 2 }, auth))
        .status,
      200,
    );
    assert.deepEqual(
      (await (await request("/memories", undefined, auth)).json()).items,
      [],
    );
    assert.ok(!JSON.stringify(audit).includes("Private fact"));
    assert.ok(!JSON.stringify(audit).includes(cookie));
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    store.close();
  }
});

test("automatic extraction only creates sourced pending candidates and malformed extraction preserves reply", async () => {
  const { store, user } = fixture();
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    chat: async () => "Complete reply",
    json: async () => ({
      candidates: [
        { content: "Enjoys morning work", kind: "inference", sensitive: false },
      ],
    }),
  };
  const system = new SystemService(store, provider);
  try {
    await system.command(user.id, "I may like mornings");
    await system.waitForMemorySuggestions(user.id);
    const items = store.memories.list(user.id);
    assert.equal(items.length, 1);
    assert.equal(items[0].status, "pending");
    assert.equal(items[0].kind, "inference");
    assert.equal(
      store.system
        .messages(user.id)
        .find((m) => m.id === items[0].source_message_id)?.role,
      "user",
    );
    assert.deepEqual(store.memories.context(user.id, "dialogue"), []);
    provider.json = async () => {
      throw new Error("private upstream failure");
    };
    await system.command(user.id, "Next message");
    await system.waitForMemorySuggestions(user.id);
    assert.equal(
      store.system.messages(user.id).at(-1)?.content,
      "Complete reply",
    );
    assert.equal(system.memorySuggestion(user.id), "failed");
    store.memories.claimSuggestion = () => {
      throw new Error("Synthetic extraction bookkeeping fault");
    };
    assert.deepEqual(
      await system.command(user.id, "Storage fault in optional extraction"),
      { reply: "Complete reply" },
    );
    assert.equal(system.memorySuggestion(user.id), "failed");
  } finally {
    store.close();
  }
});

test("revocation excludes old dialogue context and discards in-flight replies without removing history", async () => {
  const { store, user } = fixture();
  let seen: any, release!: () => void;
  const item = store.memories.add(user.id, {
    content: "Secret preference",
    kind: "manual",
  });
  const confirmed = store.memories.update(user.id, item.id, {
    revision: 1,
    action: "confirm",
    purposes: ["dialogue"],
    expiresAt: null,
  });
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    json: async () => ({ candidates: [] }),
    chat: async (_i, c) => {
      seen = c;
      return "Reply containing Secret preference";
    },
  };
  const system = new SystemService(store, provider);
  try {
    await system.command(user.id, "first");
    await system.waitForMemorySuggestions(user.id);
    assert.equal(seen.authorizedMemories.length, 1);
    store.memories.remove(user.id, item.id, confirmed.revision);
    provider.chat = async (_i, c) => {
      seen = c;
      return "Clean reply";
    };
    await system.command(user.id, "second");
    await system.waitForMemorySuggestions(user.id);
    assert.equal(seen.authorizedMemories.length, 0);
    assert.ok(!JSON.stringify(seen).includes("Secret preference"));
    assert.ok(
      store.system
        .messages(user.id)
        .some((m) => m.content.includes("Secret preference")),
    );
    const another = store.memories.add(user.id, { content: "Temporary fact" });
    const current = store.memories.update(user.id, another.id, {
      revision: 1,
      action: "confirm",
      purposes: ["dialogue"],
      expiresAt: null,
    });
    provider.chat = async () => {
      await new Promise<void>((r) => (release = r));
      return "Stale reply";
    };
    const pending = system.command(user.id, "third");
    await new Promise((r) => setTimeout(r, 0));
    store.memories.update(user.id, another.id, {
      revision: current.revision,
      action: "disable",
    });
    release();
    await assert.rejects(pending, /授权或有效期已变化/);
    assert.ok(
      !store.system.messages(user.id).some((m) => m.content === "Stale reply"),
    );
  } finally {
    store.close();
  }
});
