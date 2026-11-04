import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
import type { AIProvider } from "../server/system/bailian.ts";

test("automatic extraction daily cap survives reopening and resets on the next UTC day", () => {
  const dir = `artifacts/a004/quota-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  let now = new Date("2026-10-24T00:00:00Z");
  let store = createStore(dir + "/quota.sqlite", () => now);
  const user = store.createUser({
    nickname: "isolated",
    password: "isolated-password",
    timezone: "UTC",
    attributes: {},
  });
  assert.equal(store.memories.claimSuggestion(user.id), true);
  assert.equal(store.memories.claimSuggestion(user.id), true);
  assert.equal(store.memories.claimSuggestion(user.id), true);
  store.close();
  store = createStore(dir + "/quota.sqlite", () => now);
  try {
    assert.equal(store.memories.claimSuggestion(user.id), false);
    now = new Date("2026-10-25T00:00:00Z");
    assert.equal(store.memories.claimSuggestion(user.id), true);
    const item = store.memories.add(user.id, {
      content: "Default ninety days",
    });
    assert.equal(Date.parse(item.expires_at!) - now.getTime(), 90 * 86400000);
  } finally {
    store.close();
  }
});

test("a late automatic extraction cannot repopulate memory after deletion", async () => {
  const store = createStore(":memory:"),
    user = store.createUser({
      nickname: "isolated",
      password: "isolated-password",
      timezone: "UTC",
      attributes: {},
    });
  let release!: () => void;
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    chat: async () => "complete",
    json: async () => {
      await new Promise<void>((r) => (release = r));
      return {
        candidates: [
          { content: "Late candidate", kind: "inference", sensitive: false },
        ],
      };
    },
  };
  const system = new SystemService(store, provider);
  try {
    await system.command(user.id, "Please help me");
    const item = store.memories.add(user.id, {
      content: "Delete before extraction finishes",
    });
    store.memories.remove(user.id, item.id, 1);
    release();
    await system.waitForMemorySuggestions(user.id);
    assert.deepEqual(store.memories.list(user.id), []);
    assert.equal(system.memorySuggestion(user.id), "failed");
    assert.equal(store.system.messages(user.id).at(-1)?.content, "complete");
  } finally {
    store.close();
  }
});

test("memory survives reopening and encrypted restoration with consent and original credentials", async () => {
  const dir = `artifacts/a004/persistence-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const path = dir + "/source.sqlite";
  let store = createStore(path);
  const user = store.createUser({
    nickname: "isolated",
    password: "isolated-password",
    timezone: "UTC",
    attributes: {},
  });
  const item = store.memories.add(user.id, {
    content: "Retained private preference",
    kind: "manual",
    sensitive: true,
  });
  const confirmed = store.memories.update(user.id, item.id, {
    revision: 1,
    action: "confirm",
    purposes: ["dialogue", "assessment", "tasks"],
    expiresAt: null,
  });
  store.close();
  store = createStore(path);
  try {
    assert.deepEqual(store.memories.list(user.id)[0], confirmed);
    await createBackup(
      path,
      dir + "/memory.eobackup",
      "isolated-backup-password",
    );
    const recovered = await restoreBackup(
      dir + "/memory.eobackup",
      dir + "/restored",
      "isolated-backup-password",
    );
    const restored = createStore(recovered.databasePath);
    try {
      assert.equal(restored.authenticate("isolated-password")?.id, user.id);
      assert.deepEqual(
        restored.memories.list(user.id),
        store.memories.list(user.id),
      );
      assert.deepEqual(restored.memories.context(user.id, "tasks"), [
        confirmed,
      ]);
    } finally {
      restored.close();
    }
  } finally {
    store.close();
  }
});

test("schema v5 encrypted backups remain restorable and upgrade only on normal store opening", async () => {
  const dir = `artifacts/a004/v5-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir + "/v5.sqlite");
  const legacy = JSON.parse(
    readFileSync(
      new URL("./fixtures/legacy-migrations.json", import.meta.url),
      "utf8",
    ),
  );
  for (const step of legacy.steps) db.exec(step);
  db.close();
  const summary = await createBackup(
    dir + "/v5.sqlite",
    dir + "/v5.eobackup",
    "isolated-backup-password",
  );
  assert.equal(summary.schemaVersion, 5);
  const result = await restoreBackup(
    dir + "/v5.eobackup",
    dir + "/restored",
    "isolated-backup-password",
  );
  assert.equal(result.summary.schemaVersion, 5);
  const store = createStore(result.databasePath);
  try {
    assert.equal(store.readiness().schemaVersion, 21);
    assert.equal(store.initialized(), false);
  } finally {
    store.close();
  }
});

test("exact expiration removes remembered reply context without deleting messages", () => {
  let now = new Date("2026-10-24T00:00:00Z");
  const store = createStore(":memory:", () => now),
    user = store.createUser({
      nickname: "isolated",
      password: "isolated-password",
      timezone: "UTC",
      attributes: {},
    });
  try {
    const item = store.memories.add(user.id, { content: "expires" });
    store.memories.update(user.id, item.id, {
      revision: 1,
      action: "confirm",
      purposes: ["dialogue"],
      expiresAt: "2026-10-25T00:00:00Z",
    });
    const before = store.memories.prompt(user.id, "dialogue");
    store.system.message(user.id, "system", "derived expires");
    now = new Date("2026-10-25T00:00:00Z");
    assert.throws(
      () => store.memories.assertCurrent(user.id, before.token),
      /变化/,
    );
    const after = store.memories.prompt(user.id, "dialogue");
    assert.deepEqual(after.memories, []);
    assert.deepEqual(after.recentMessages, []);
    assert.equal(store.system.messages(user.id).length, 1);
  } finally {
    store.close();
  }
});

test("source ownership, candidate deduplication, input limits and failed confirmation preserve consent", () => {
  const store = createStore(":memory:"),
    user = store.createUser({
      nickname: "isolated",
      password: "isolated-password",
      timezone: "UTC",
      attributes: {},
    });
  try {
    assert.throws(() => store.memories.add(user.id, { content: "   " }));
    assert.throws(() =>
      store.memories.add(user.id, { content: "a".repeat(1001) }),
    );
    assert.throws(() =>
      store.memories.add(user.id, {
        content: "fake",
        kind: "user_statement",
        sourceMessageId: randomUUID(),
      }),
    );
    store.system.message(
      user.id,
      "system",
      "Model output is not a user statement",
    );
    assert.throws(() =>
      store.memories.add(user.id, {
        content: "fake",
        sourceMessageId: store.system.messages(user.id)[0].id,
      }),
    );
    store.system.message(user.id, "user", "actual source");
    const source = store.system.messages(user.id).at(-1)!;
    const item = store.memories.add(user.id, {
      content: "candidate",
      kind: "user_statement",
      sourceMessageId: source.id,
    });
    assert.equal(
      store.memories.add(user.id, {
        content: "candidate",
        kind: "user_statement",
        sourceMessageId: source.id,
      }).id,
      item.id,
    );
    assert.throws(() =>
      store.memories.update(user.id, item.id, {
        revision: 1,
        action: "confirm",
        purposes: ["dialogue"],
        expiresAt: "2020-01-01T00:00:00Z",
      }),
    );
    assert.equal(store.memories.list(user.id)[0].revision, 1);
    assert.deepEqual(store.memories.context(user.id, "dialogue"), []);
  } finally {
    store.close();
  }
});

test("assessment, task generation and route review receive only their authorized purposes", async () => {
  const store = createStore(":memory:"),
    user = store.createUser({
      nickname: "isolated",
      password: "isolated-password",
      timezone: "UTC",
      attributes: {},
    });
  const route = {
    title: "Keep original direction",
    description: "Reality-based plan",
    horizon: "three months",
    steps: ["learn", "practice"],
  };
  const assessment = {
    summary: "Synthetic",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [
        a.key,
        { score: 55, reason: "Synthetic evidence" },
      ]),
    ),
    talent: {
      name: "Synthetic",
      description: "Synthetic",
      attribute: "learning",
      strength: 60,
    },
    route,
  };
  const seen: any[] = [];
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "test",
      model: "mock",
      source: "test",
    }),
    chat: async () => "reply",
    json: async (i, c) => {
      seen.push(c);
      if (i.includes("{tasks:"))
        return {
          tasks: [
            {
              title: "Study a concept",
              attribute: "learning",
              difficulty: "easy",
              minutes: 10,
              rationale: "Synthetic",
            },
          ],
        };
      if (i.includes("{route:")) return { route };
      return assessment;
    },
  };
  const system = new SystemService(store, provider, () => 60);
  try {
    for (const purpose of ["assessment", "tasks", "dialogue"] as const) {
      const item = store.memories.add(user.id, { content: purpose });
      store.memories.update(user.id, item.id, {
        revision: 1,
        action: "confirm",
        purposes: [purpose],
        expiresAt: null,
      });
    }
    await system.assess(user.id, {
      scales: Object.fromEntries(ATTRIBUTES.map((a) => [a.key, 2])),
      direction: "Learn software",
      background: "Beginner",
      interests: "",
      constraints: "",
      availableMinutes: 30,
      sleepHours: 8,
    });
    assert.deepEqual(
      seen.at(-1).authorizedMemories.map((i: any) => i.content),
      ["assessment"],
    );
    system.awaken(user.id);
    system.approveRoute(user.id);
    await system.publish(user.id);
    assert.deepEqual(
      seen.at(-1).authorizedMemories.map((i: any) => i.content),
      ["tasks"],
    );
    await system.reviewRoute(user.id, "Review with evidence");
    assert.deepEqual(
      seen.at(-1).authorizedMemories.map((i: any) => i.content),
      ["tasks"],
    );
    assert.equal(store.dashboard(user.id).stats.exp, 0);
  } finally {
    store.close();
  }
});
