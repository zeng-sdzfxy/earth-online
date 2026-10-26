import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CompanionVoice,
  clampCompanion,
  chooseChineseVoice,
} from "../src/companion/voice.ts";
test("voice needs explicit enable, deduplicates events, respects volume and stops stale speech", () => {
  const spoken: any[] = [],
    cancelled: number[] = [];
  const synth = {
    getVoices: () => [
      { lang: "zh-CN", name: "Microsoft Huihui", localService: true },
    ],
    speak: (u: any) => spoken.push(u),
    cancel: () => cancelled.push(1),
  };
  const voice = new CompanionVoice(synth as any, () => ({}) as any);
  assert.equal(voice.say("a", "first"), false);
  voice.enabled = true;
  voice.volume = 0.3;
  assert.equal(voice.say("b", "hello"), true);
  assert.equal(voice.say("b", "hello"), false);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].volume, 0.3);
  assert.equal(spoken[0].lang, "zh-CN");
  assert.equal(spoken[0].voice.name, "Microsoft Huihui");
  voice.stop();
  assert.equal(cancelled.length, 2);
  voice.enabled = false;
  voice.say("c", "silent");
  assert.equal(spoken.length, 1);
});
test("unavailable voice retains text path, offline voice selection and viewport clamp remain bounded", () => {
  const voice = new CompanionVoice(undefined, () => ({}) as any);
  voice.enabled = true;
  assert.equal(voice.say("a", "text"), false);
  assert.equal(
    chooseChineseVoice([
      { name: "Network Xiaoxiao", lang: "zh-CN", localService: false },
      { name: "Local male", lang: "zh-CN", localService: true },
    ] as any)?.name,
    "Local male",
  );
  assert.equal(
    chooseChineseVoice([
      { name: "English", lang: "en-US", localService: true },
    ] as any),
    undefined,
  );
  assert.deepEqual(clampCompanion({ x: 1000, y: -50 }, 390, 844, 140, 220), {
    x: 242,
    y: 8,
  });
  assert.deepEqual(clampCompanion({ x: 2, y: 3 }, 100, 100, 140, 220), {
    x: 8,
    y: 8,
  });
});
