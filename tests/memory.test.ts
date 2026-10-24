import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.ts";

test("memory candidates require confirmation, scopes and exact expiry", () => {
  let now = new Date("2026-10-24T00:00:00Z");
  const store = createStore(":memory:", () => now);
  try {
    const user = store.createUser({
      nickname: "memory-test",
      password: "isolated-password",
      timezone: "UTC",
      attributes: {},
    });
    const item = store.memories.add(user.id, {
      content: "Prefer morning study",
      kind: "inference",
      sensitive: false,
    });
    assert.equal(item.status, "pending");
    assert.deepEqual(store.memories.context(user.id, "dialogue"), []);
    const confirmed = store.memories.update(user.id, item.id, {
      revision: item.revision,
      action: "confirm",
      purposes: ["dialogue", "assessment"],
      expiresAt: "2026-10-25T00:00:00Z",
    });
    assert.equal(
      store.memories.context(user.id, "dialogue")[0].content,
      item.content,
    );
    assert.deepEqual(store.memories.context(user.id, "tasks"), []);
    assert.throws(
      () =>
        store.memories.update(user.id, item.id, {
          revision: item.revision,
          action: "disable",
        }),
      /已变化/,
    );
    assert.equal(confirmed.kind, "inference");
    now = new Date("2026-10-25T00:00:00Z");
    assert.deepEqual(store.memories.context(user.id, "dialogue"), []);
    assert.equal(store.memories.list(user.id)[0].status, "expired");
    assert.throws(() => store.memories.list("other-user"));
  } finally {
    store.close();
  }
});

test("correction revokes consent, deletion purges content and retains original history", () => {
  const store = createStore(":memory:");
  try {
    const user = store.createUser({
      nickname: "memory-test",
      password: "isolated-password",
      timezone: "UTC",
      attributes: {},
    });
    store.system.message(user.id, "user", "Original source retained");
    const source = store.system.messages(user.id)[0];
    const item = store.memories.add(user.id, {
      content: "Old preference",
      kind: "user_statement",
      sensitive: true,
      sourceMessageId: source.id,
    });
    let current = store.memories.update(user.id, item.id, {
      revision: 1,
      action: "confirm",
      purposes: ["dialogue"],
      expiresAt: null,
    });
    current = store.memories.update(user.id, item.id, {
      revision: current.revision,
      action: "correct",
      content: "Correct preference",
    });
    assert.equal(current.status, "pending");
    assert.deepEqual(store.memories.context(user.id, "dialogue"), []);
    assert.equal(current.confirmed_at, null);
    assert.throws(() =>
      store.memories.remove("other-user", item.id, current.revision),
    );
    store.memories.remove(user.id, item.id, current.revision);
    assert.deepEqual(store.memories.list(user.id), []);
    assert.ok(
      !JSON.stringify(store.exportData(user.id).tables.memory_items).includes(
        "preference",
      ),
    );
    assert.equal(
      store.system.messages(user.id)[0].content,
      "Original source retained",
    );
    assert.equal(store.dashboard(user.id).stats.exp, 0);
  } finally {
    store.close();
  }
});
