import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
function fixture() {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "conversation",
    password: "test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  return { store, user };
}
test("archiving keeps full history, excludes prior dialogue from context, and preserves separate permanent memory", () => {
  const { store, user } = fixture();
  try {
    store.system.message(user.id, "user", "old private message");
    const memory = store.memories.add(user.id, {
      content: "keep this preference",
      kind: "manual",
      sensitive: false,
    });
    store.memories.update(user.id, memory.id, {
      revision: memory.revision,
      action: "confirm",
      purposes: ["dialogue"],
      expiresAt: null,
    });
    const prefs = store.conversations.preferences(user.id);
    const key = randomUUID();
    const result = store.conversations.archive(user.id, {
      revision: prefs.revision,
      requestKey: key,
    });
    assert.equal(result.generation, 1);
    assert.equal(store.system.messages(user.id).length, 0);
    assert.equal(
      store.memories.prompt(user.id, "dialogue").recentMessages.length,
      0,
    );
    assert.equal(store.memories.list(user.id)[0].expires_at, null);
    assert.equal(
      store.conversations.history(user.id, 0).items[0].content,
      "old private message",
    );
    assert.deepEqual(
      store.conversations.archive(user.id, {
        revision: prefs.revision,
        requestKey: key,
      }),
      result,
    );
    assert.equal(store.exportData(user.id).tables.system_messages.length, 1);
  } finally {
    store.close();
  }
});
test("personality changes invalidate in-flight reply without expanding context or writing late candidates", async () => {
  const { store, user } = fixture();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let context: any,
    instruction = "";
  const provider = {
    status: () => ({
      configured: true,
      model: "mock",
      region: "mock",
      source: "test",
    }),
    json: async () => ({ candidates: [] }),
    chat: async (i: string, c: unknown) => {
      instruction = i;
      context = c;
      await gate;
      return "late";
    },
  };
  const system = new SystemService(store, provider);
  try {
    const pending = system.command(user.id, "hello");
    const p = store.conversations.preferences(user.id);
    store.conversations.change(user.id, {
      revision: p.revision,
      personality: "rational",
    });
    release();
    await assert.rejects(pending, /对话|语气/);
    assert.ok(
      !store.system.messages(user.id).some((m) => m.content === "late"),
    );
    assert.ok(instruction.includes("温和陪伴"));
    assert.ok(!context.personality?.permissions);
    assert.equal(
      store.conversations.preferences(user.id).personality,
      "rational",
    );
  } finally {
    release?.();
    store.close();
  }
});
test("archive generation and personality metadata are persisted for every new message; stale revisions rejected", () => {
  const { store, user } = fixture();
  try {
    const p = store.conversations.change(user.id, {
      revision: 1,
      personality: "coach",
    });
    assert.throws(
      () =>
        store.conversations.change(user.id, {
          revision: 1,
          personality: "companion",
        }),
      /变化/,
    );
    store.system.message(user.id, "system", "model reply", "ai");
    const message = store.system.messages(user.id)[0];
    assert.equal(message.personality, "coach");
    assert.equal(message.source, "ai");
    assert.equal(message.personality_version, 1);
    assert.throws(() => store.conversations.history("missing", 0));
    assert.throws(() =>
      store.conversations.change(user.id, {
        revision: p.revision,
        personality: "sql" as any,
      }),
    );
  } finally {
    store.close();
  }
});
