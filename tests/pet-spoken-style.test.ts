import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
import { PetChatService } from "../server/pet/chat.ts";
test("warm speech wording guides companion replies but preserves rational personality", async () => {
  const store = createStore(":memory:"),
    user = store.createUser({
      nickname: "style",
      password: "style-test-password",
      timezone: "Asia/Shanghai",
      attributes: {},
    });
  const prompts: string[] = [];
  const provider = {
    status: () => ({
      configured: true,
      model: "mock",
      region: "test",
      source: "test",
    }),
    json: async () => ({}),
    chat: async (instruction: string) => {
      prompts.push(instruction);
      return "好呀，我们先从一小步开始。";
    },
  };
  const service = new PetChatService(store, provider);
  try {
    await service.send(user.id, {
      text: "给我一点鼓励",
      generation: 0,
      revision: 1,
      includeContext: false,
      requestKey: randomUUID(),
    });
    assert.match(prompts[0], /温柔、轻快/);
    assert.match(prompts[0], /自然短句/);
    store.conversations.change(user.id, {
      revision: 1,
      personality: "rational",
    });
    await service.send(user.id, {
      text: "请直接说",
      generation: 0,
      revision: 2,
      includeContext: false,
      requestKey: randomUUID(),
    });
    assert.match(prompts[1], /简洁理性/);
    assert.ok(!prompts[1].includes("温柔、轻快"));
  } finally {
    store.close();
  }
});
