import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  Companion,
  defaultPreferences,
} = require("../desktop/pet/companion.cjs");
const HOUR = 3600000,
  start = Date.parse("2026-10-25T02:00:00Z");
const data = (now: number) => ({
  today: "2026-10-25",
  timezone: "Asia/Shanghai",
  asOf: new Date(now).toISOString(),
  pending: [{ id: "a", title: "合成任务" }],
});
function fixture(save = true) {
  let now = start;
  const messages: string[] = [],
    saved: any[] = [];
  const bridge = {
    connected: true,
    timezone: "Asia/Shanghai",
    read: async () => data(now),
  };
  const speech = {
    busy: false,
    say: (text: string) => messages.push(text),
    stop: () => {},
  };
  const companion = new Companion({
    bridge,
    speech,
    preferences: defaultPreferences(),
    clock: () => now,
    save: (value: any) => {
      saved.push(JSON.stringify(value));
      return save;
    },
  });
  return {
    companion,
    bridge,
    messages,
    saved,
    advance() {
      now += HOUR;
    },
    now: () => now,
  };
}
test("automatic reminder commits bounded metadata before speech and does not repeat", async () => {
  const f = fixture();
  await f.companion.tick();
  assert.equal(f.messages.length, 0);
  f.advance();
  await f.companion.tick();
  assert.equal(f.messages.length, 1);
  assert.match(f.messages[0], /合成任务/);
  assert.ok(!f.saved[0].includes("合成任务"));
  f.advance();
  await f.companion.tick();
  assert.equal(f.messages.length, 1);
});
test("DND or disconnect during a task read discards late speech", async () => {
  for (const action of ["dnd", "disconnect"]) {
    const f = fixture();
    let resolve: any;
    f.bridge.read = () =>
      new Promise((r) => {
        resolve = r;
      });
    f.advance();
    const pending = f.companion.tick();
    await Promise.resolve();
    if (action === "dnd") f.companion.setFlag("dnd", true);
    else {
      f.bridge.connected = false;
      f.companion.reset();
    }
    resolve(data(f.now()));
    await pending;
    assert.equal(f.messages.length, 0);
  }
});
test("hidden or resting state cancels an in-flight reminder", async () => {
  for (const change of [{ visible: false }, { resting: true }]) {
    const f = fixture();
    let resolve: any;
    f.bridge.read = () =>
      new Promise((r) => {
        resolve = r;
      });
    f.advance();
    const pending = f.companion.tick();
    await Promise.resolve();
    f.companion.activity(change);
    resolve(data(f.now()));
    await pending;
    assert.equal(f.messages.length, 0);
  }
});
test("failed preference persistence prevents automatic announcement", async () => {
  const f = fixture(false);
  f.advance();
  await f.companion.tick();
  assert.equal(f.messages.length, 0);
  assert.equal(f.companion.writeFailed, true);
});
test("empty task lists never claim all historical tasks are complete", async () => {
  const f = fixture();
  f.bridge.read = async () => ({ ...data(f.now()), pending: [] });
  await f.companion.readNow();
  assert.match(f.messages[0], /没有查到未完成/);
  assert.ok(!f.messages[0].includes("都完成"));
});
test("wake and service recovery do not immediately replay reminders", async () => {
  const f = fixture();
  f.advance();
  f.companion.activity({ resting: true });
  f.advance();
  f.companion.activity({ resting: false });
  await f.companion.tick();
  assert.equal(f.messages.length, 0);
});
