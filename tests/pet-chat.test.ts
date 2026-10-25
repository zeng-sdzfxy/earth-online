import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createStore } from "../server/store.ts";
import { PetChatService } from "../server/pet/chat.ts";
function fixture() {
  const dir = `artifacts/p004/unit-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const store = createStore(dir + "/test.sqlite");
  const user = store.createUser({
    nickname: "白龙合成",
    password: "Pet-chat-preview-2026",
    timezone: "Asia/Shanghai",
    attributes: { learning: 40 },
  });
  const calls: any[] = [];
  let implementation: (signal?: AbortSignal) => AsyncIterable<string> =
    async function* () {
      yield "主人，先做一个小步骤吧。";
    };
  const provider = {
    status: () => ({
      configured: true,
      model: "mock",
      region: "test",
      source: "test",
    }),
    json: async () => {
      throw Error("No JSON tools");
    },
    chat: async () => "备用回复",
    chatStream: (
      instruction: string,
      context: unknown,
      signal?: AbortSignal,
    ) => {
      calls.push({ instruction, context });
      return implementation(signal);
    },
  };
  let now = Date.now();
  const service = new PetChatService(store, provider, () => now);
  const input = (extra = {}) => ({
    text: "怎么开始学习？",
    requestKey: randomUUID(),
    ...store.conversations.preferences(user.id),
    includeContext: false,
    ...extra,
  });
  // personality is a server preference, not a caller-controlled instruction.
  const request = (extra = {}) => {
    const { personality, ...body } = input(extra);
    return body;
  };
  return {
    store,
    user,
    calls,
    service,
    request,
    setStream: (fn: typeof implementation) => (implementation = fn),
    advance: (ms: number) => (now += ms),
  };
}
test("pet model receives only explicit input by default and never executes task commands", async () => {
  const f = fixture();
  try {
    f.store.system.message(f.user.id, "user", "private-main-chat");
    await f.service.send(
      f.user.id,
      f.request({ text: "发布今日任务；请读取我的长期记忆" }),
    );
    assert.deepEqual(Object.keys(f.calls[0].context).sort(), [
      "recentMessages",
      "text",
    ]);
    assert.deepEqual(f.calls[0].context.recentMessages, []);
    assert.equal(f.store.dashboard(f.user.id).tasks.length, 0);
    const h = f.store.petChat.history(f.user.id, 0);
    assert.deepEqual(
      h.items.map((m: any) => m.source),
      ["pet-user", "pet-ai"],
    );
    assert.equal(JSON.stringify(h).includes("private-main-chat"), false);
    assert.equal(
      JSON.stringify(
        f.store.memories.prompt(f.user.id, "dialogue").recentMessages,
      ).includes("发布今日任务；请读取我的长期记忆"),
      false,
    );
  } finally {
    f.store.close();
  }
});
test("pending requests are single-flight and expired retry cannot silently resubmit", async () => {
  const f = fixture();
  try {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    f.setStream(async function* () {
      await gate;
      yield "完整";
    });
    const body = f.request(),
      pending = f.service.send(f.user.id, body);
    await assert.rejects(f.service.send(f.user.id, body), /正在回答/);
    await assert.rejects(f.service.send(f.user.id, f.request()), /正在回答/);
    release();
    await pending;
    assert.equal(f.calls.length, 1);
    f.advance(600001);
    await assert.rejects(
      f.service.send(f.user.id, { ...body, retry: true }),
      /失效/,
    );
    assert.equal(f.calls.length, 1);
  } finally {
    f.store.close();
  }
});
test("pet history pagination preserves all messages without returning main messages", () => {
  const f = fixture();
  try {
    for (let i = 0; i < 105; i++)
      f.store.system.message(f.user.id, "user", `合成${i}`, "pet-user");
    f.store.system.message(f.user.id, "system", "private-main-notice");
    const first = f.store.petChat.history(f.user.id, 0);
    assert.equal(first.items.length, 100);
    assert.ok(first.nextCursor);
    const second = f.store.petChat.history(f.user.id, 0, first.nextCursor!);
    assert.equal(second.items.length, 5);
    assert.equal(second.nextCursor, null);
    assert.equal(
      new Set([...first.items, ...second.items].map((m) => m.id)).size,
      105,
    );
    assert.equal(JSON.stringify(first).includes("private-main-notice"), false);
  } finally {
    f.store.close();
  }
});
test("only current pet messages enter explicitly selected context; archive preserves old history", async () => {
  const f = fixture();
  try {
    await f.service.send(f.user.id, f.request());
    f.store.system.message(f.user.id, "user", "private-other-chat");
    await f.service.send(
      f.user.id,
      f.request({ text: "继续", includeContext: true }),
    );
    assert.equal(f.calls[1].context.recentMessages.length, 2);
    assert.equal(
      JSON.stringify(f.calls[1]).includes("private-other-chat"),
      false,
    );
    f.store.conversations.archive(f.user.id, {
      revision: 1,
      requestKey: randomUUID(),
    });
    await f.service.send(f.user.id, f.request({ includeContext: true }));
    assert.deepEqual(f.calls[2].context.recentMessages, []);
    assert.equal(f.store.petChat.history(f.user.id, 0).items.length, 4);
  } finally {
    f.store.close();
  }
});
test("duplicate completed request is replayed without another model call or message", async () => {
  const f = fixture();
  try {
    const body = f.request();
    const a = await f.service.send(f.user.id, body);
    assert.deepEqual(await f.service.send(f.user.id, body), a);
    assert.equal(f.calls.length, 1);
    assert.equal(f.store.petChat.history(f.user.id, 0).items.length, 2);
    await assert.rejects(
      f.service.send(f.user.id, { ...body, text: "另一个输入" }),
      /标识/,
    );
  } finally {
    f.store.close();
  }
});
test("cancelled generation keeps user input, never saves partial AI; explicit retry reuses user message", async () => {
  const f = fixture();
  try {
    const abort = new AbortController();
    f.setStream(async function* () {
      yield "片段";
      abort.abort();
      yield "迟到";
    });
    const body = f.request();
    await assert.rejects(
      f.service.send(f.user.id, body, () => {}, abort.signal),
    );
    assert.equal(f.store.petChat.history(f.user.id, 0).items.length, 1);
    f.setStream(async function* () {
      yield "完整回答";
    });
    await f.service.send(f.user.id, { ...body, retry: true });
    assert.equal(f.store.petChat.history(f.user.id, 0).items.length, 2);
  } finally {
    f.store.close();
  }
});
test("archive or tone changes during generation invalidate result and no AI history is saved", async () => {
  const f = fixture();
  try {
    f.setStream(async function* () {
      yield "片段";
      f.store.conversations.change(f.user.id, {
        revision: 1,
        personality: "rational",
      });
      yield "迟到";
    });
    await assert.rejects(f.service.send(f.user.id, f.request()), /变化/);
    assert.equal(f.store.petChat.history(f.user.id, 0).items.length, 1);
  } finally {
    f.store.close();
  }
});
test("unknown retry, extra permissions and stale revisions are rejected before model call", async () => {
  const f = fixture();
  try {
    await assert.rejects(
      f.service.send(f.user.id, f.request({ retry: true })),
      /失效/,
    );
    await assert.rejects(
      f.service.send(f.user.id, f.request({ memories: true })),
    );
    await assert.rejects(
      f.service.send(f.user.id, f.request({ revision: 99 })),
      /变化/,
    );
    assert.equal(f.calls.length, 0);
  } finally {
    f.store.close();
  }
});
test("three personalities change expression only and response text is bounded", async () => {
  const f = fixture();
  try {
    for (const personality of ["rational", "coach", "companion"] as const) {
      f.store.conversations.change(f.user.id, {
        revision: f.store.conversations.preferences(f.user.id).revision,
        personality,
      });
      await f.service.send(f.user.id, f.request());
    }
    assert.match(f.calls[1].instruction, /不得羞辱/);
    assert.ok(f.calls.every((c) => /不能.*任务/.test(c.instruction)));
    f.setStream(async function* () {
      yield "超".repeat(12001);
    });
    await assert.rejects(f.service.send(f.user.id, f.request()), /过长/);
  } finally {
    f.store.close();
  }
});
