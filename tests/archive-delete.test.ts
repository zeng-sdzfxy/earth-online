import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import {
  createConversations,
  deleteArchivesInput,
} from "../server/conversation/service.ts";
import { migrateDatabase } from "../server/db/migrations.ts";
import { SystemService } from "../server/system/service.ts";

function fixture() {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "archive-test",
    password: "test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const archive = () => {
    const p = store.conversations.preferences(user.id);
    store.conversations.archive(user.id, {
      revision: p.revision,
      requestKey: randomUUID(),
    });
    return store.conversations.archives(user.id)[0] as {
      id: string;
      generation: number;
    };
  };
  const remove = (body: object) =>
    store.conversations.deleteArchives(user.id, {
      revision: store.conversations.preferences(user.id).revision,
      requestKey: randomUUID(),
      ...body,
    } as any);
  return { store, user, archive, remove };
}

test("archive deletion removes exact archived messages and detaches permanent memory while preserving active conversation", () => {
  const { store, user, archive, remove } = fixture();
  try {
    const messageId = store.system.message(
      user.id,
      "user",
      "erase archived source",
    );
    const memory = store.memories.add(user.id, {
      content: "keep my preference",
      kind: "user_statement",
      sensitive: false,
      sourceMessageId: messageId,
    });
    store.memories.update(user.id, memory.id, {
      revision: memory.revision,
      action: "confirm",
      purposes: ["dialogue"],
      expiresAt: null,
    });
    const a = archive();
    store.system.message(user.id, "user", "keep current");
    const result = remove({ archiveIds: [a.id] });
    assert.equal(result.deletedArchives, 1);
    assert.equal(result.deletedMessages, 1);
    assert.equal(store.conversations.archives(user.id).length, 0);
    assert.equal(store.system.messages(user.id)[0].content, "keep current");
    const saved = store.memories.list(user.id)[0];
    assert.equal(saved.content, "keep my preference");
    assert.equal(saved.status, "confirmed");
    assert.equal(saved.source_message_id, null);
    assert.deepEqual(saved.purposes, ["dialogue"]);
    assert.throws(
      () => store.conversations.history(user.id, a.generation),
      /删除/,
    );
    assert.equal(store.exportData(user.id).tables.system_messages.length, 1);
  } finally {
    store.close();
  }
});

test("delete all covers more than one archive page, current generation is never included", () => {
  const { store, user, archive, remove } = fixture();
  try {
    for (let i = 0; i < 105; i++) {
      store.system.message(user.id, "user", `old-${i}`);
      archive();
    }
    store.system.message(user.id, "user", "still current");
    assert.equal(store.conversations.archives(user.id).length, 100);
    const result = remove({ all: true });
    assert.equal(result.deletedArchives, 105);
    assert.equal(result.deletedMessages, 105);
    assert.equal(store.conversations.archives(user.id).length, 0);
    assert.equal(store.system.messages(user.id)[0].content, "still current");
  } finally {
    store.close();
  }
});

test("strict delete scope, ownership, stale revisions, duplicate IDs and atomic missing IDs are rejected", () => {
  const { store, user, archive, remove } = fixture();
  try {
    const a = archive();
    const base = { revision: 1, requestKey: randomUUID() };
    for (const body of [
      {},
      { all: false },
      { archiveIds: [] },
      { archiveIds: [a.id, a.id] },
      { all: true, archiveIds: [a.id] },
      { all: true, userId: user.id },
    ])
      assert.equal(
        deleteArchivesInput.safeParse({ ...base, ...body }).success,
        false,
      );
    assert.throws(
      () => remove({ archiveIds: [a.id, randomUUID()] }),
      /不存在|已删除/,
    );
    assert.equal(store.conversations.archives(user.id).length, 1);
    assert.throws(
      () =>
        store.conversations.deleteArchives("another-user", {
          ...base,
          all: true,
        }),
      /登录|用户|账号/,
    );
    assert.throws(
      () => store.conversations.deleteArchives(user.id, { ...base, all: true }),
      /变化/,
    );
    assert.equal(store.conversations.archives(user.id).length, 1);
  } finally {
    store.close();
  }
});

test("same delete replay is safe and an old archive request cannot resurrect deleted session", () => {
  const { store, user, remove } = fixture();
  try {
    const request = { revision: 1, requestKey: randomUUID() };
    store.system.message(user.id, "user", "old");
    store.conversations.archive(user.id, request);
    const payload = {
      revision: 2,
      requestKey: randomUUID(),
      all: true as const,
    };
    const first = store.conversations.deleteArchives(user.id, payload);
    assert.deepEqual(
      store.conversations.deleteArchives(user.id, payload),
      first,
    );
    assert.throws(
      () =>
        store.conversations.deleteArchives(user.id, {
          revision: payload.revision,
          requestKey: payload.requestKey,
          archiveIds: [randomUUID()],
        }),
      /冲突/,
    );
    assert.throws(() => store.conversations.archive(user.id, request), /删除/);
    store.system.message(user.id, "user", "new");
    const p = store.conversations.preferences(user.id);
    store.conversations.archive(user.id, {
      revision: p.revision,
      requestKey: randomUUID(),
    });
    assert.deepEqual(
      store.conversations.deleteArchives(user.id, payload),
      first,
    );
    assert.equal(store.conversations.archives(user.id).length, 1);
    remove({ all: true });
  } finally {
    store.close();
  }
});

test("delete bumps conversation revision and rejects an in-flight late AI reply", async () => {
  const { store, user, archive, remove } = fixture();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const provider = {
    status: () => ({
      configured: true,
      model: "mock",
      region: "test",
      source: "test",
    }),
    json: async () => ({ candidates: [] }),
    chat: async () => {
      await gate;
      return "late reply";
    },
  };
  const system = new SystemService(store, provider);
  try {
    archive();
    const pending = system.command(user.id, "hello");
    remove({ all: true });
    release();
    await assert.rejects(pending, /对话|语气/);
    assert.ok(
      !store.system.messages(user.id).some((m) => m.content === "late reply"),
    );
  } finally {
    release?.();
    store.close();
  }
});

test("SQL failure rolls back messages, memory detachment, archive tombstone and revision", () => {
  const db = new DatabaseSync(":memory:");
  migrateDatabase(db);
  db.prepare(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('u','test','unused','UTC','now')",
  ).run();
  const service = createConversations(db, {
    requireUser: () => {},
    clock: () => new Date(),
    transaction: (fn) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = fn();
        db.exec("COMMIT");
        return result;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  });
  try {
    db.exec(
      "INSERT INTO system_messages(id,user_id,role,content,created_at) VALUES('m','u','user','retained','now')",
    );
    db.exec(
      "INSERT INTO memory_items(id,user_id,content,kind,sensitive,status,source_message_id,created_at,updated_at) VALUES('mem','u','retained','user_statement',0,'confirmed','m','now','now')",
    );
    service.archive("u", { revision: 1, requestKey: randomUUID() });
    db.exec(
      "CREATE TRIGGER fail_delete BEFORE DELETE ON system_messages BEGIN SELECT RAISE(ABORT,'synthetic deletion failure'); END",
    );
    assert.throws(
      () =>
        service.deleteArchives("u", {
          revision: 2,
          requestKey: randomUUID(),
          all: true,
        }),
      /synthetic/,
    );
    assert.equal(service.preferences("u").revision, 2);
    assert.equal(service.archives("u").length, 1);
    assert.equal(service.history("u", 0).items.length, 1);
    assert.equal(
      db
        .prepare("SELECT source_message_id FROM memory_items WHERE id='mem'")
        .get()?.source_message_id,
      "m",
    );
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally {
    db.close();
  }
});
