import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
test("Escape during connection metadata lookup prevents any later AI send", async () => {
  const listeners = new Map<string, Map<string, Function>>();
  const elements = new Map<string, any>();
  const element = (id: string) => {
    if (!elements.has(id))
      elements.set(id, {
        value: "",
        checked: false,
        hidden: false,
        disabled: false,
        textContent: "",
        addEventListener: (type: string, fn: Function) => {
          if (!listeners.has(id)) listeners.set(id, new Map());
          listeners.get(id)!.set(type, fn);
        },
        requestSubmit: () =>
          listeners.get(id)?.get("submit")?.({ preventDefault() {} }),
      });
    return elements.get(id);
  };
  let stateCalls = 0,
    modelCalls = 0,
    release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const state = {
    connected: true,
    generating: false,
    aiReady: true,
    preferences: { revision: 1, generation: 0 },
  };
  const window = {
    addEventListener() {},
    pet: {
      onChat() {},
      act: async () => {},
      inline: async (action: string) => {
        if (action === "state") {
          if (++stateCalls === 2) await gate;
          return state;
        }
        if (action === "send") {
          modelCalls++;
          return { reply: "不应发送" };
        }
        return { stopped: true };
      },
    },
  };
  const document = { getElementById: element, body: { dataset: {} } };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const source = readFileSync(
    new URL("../desktop/pet/inline-renderer.js", import.meta.url),
    "utf8",
  );
  await new AsyncFunction(
    "window",
    "document",
    "crypto",
    "setTimeout",
    "clearTimeout",
    source,
  )(
    window,
    document,
    { randomUUID },
    () => 0,
    () => {},
  );
  element("inline-text").value = "合成：取消后不应该发给AI";
  const pending = listeners.get("inline-form")!.get("submit")!({
    preventDefault() {},
  });
  listeners.get("inline-text")!.get("keydown")!({
    key: "Escape",
    isComposing: false,
    preventDefault() {},
  });
  release();
  await pending;
  assert.equal(modelCalls, 0);
  assert.equal(element("inline-text").value, "合成：取消后不应该发给AI");
});
