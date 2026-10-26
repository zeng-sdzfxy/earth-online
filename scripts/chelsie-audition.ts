// One additional fixed-text call explicitly approved after the first three attempts.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createChelsieSynthesizer,
  ChelsieSpeechError,
  CHELSIE_INSTRUCTIONS,
} from "../server/speech/chelsie.ts";
import { decryptOwnerCredential } from "../server/system/owner-model.ts";
if (!process.argv.includes("--approved-one-chelsie-sample"))
  throw new Error("One-sample authorization flag required");
const dir = resolve("artifacts/voice-audition/2026-10-26-chelsie-one"),
  path = resolve(dir, "result.json");
if (existsSync(path)) throw new Error("追加试听批次已经存在，不会再次合成");
mkdirSync(dir, { recursive: true });
const report: Record<string, unknown> = {
  authorizedCalls: 1,
  attemptedCalls: 0,
  voice: "Chelsie",
  model: "qwen3-tts-instruct-flash",
  instructions: CHELSIE_INSTRUCTIONS,
  realUserContentSent: false,
  formalDatabaseOpened: false,
  costCny: null,
  status: "pending",
  steps: [],
};
const steps = report.steps as Record<string, unknown>[];
const save = () => writeFileSync(path, JSON.stringify(report, null, 2), "utf8");
writeFileSync(path, JSON.stringify(report, null, 2), {
  encoding: "utf8",
  flag: "wx",
});
let calls = 0;
const transport: typeof fetch = async (input, init) => {
  const url = new URL(String(input)),
    synthesis = init?.method === "POST";
  if (synthesis) {
    if (++calls > 1) throw new Error("One-call limit");
    report.attemptedCalls = calls;
  }
  steps.push({
    stage: synthesis ? "synthesis-start" : "audio-download-start",
    host: url.hostname,
  });
  save();
  const response = await fetch(input, init);
  const step: Record<string, unknown> = {
    stage: synthesis ? "synthesis-response" : "audio-download-response",
    status: response.status,
  };
  if (synthesis) {
    try {
      const data = await response.clone().json();
      step.code =
        typeof data.code === "string" &&
        /^[a-zA-Z0-9_.-]{0,80}$/.test(data.code)
          ? data.code
          : "omitted";
      step.hasAudioUrl = !!data.output?.audio?.url;
      step.hasAudioData = !!data.output?.audio?.data;
      step.characters = data.usage?.characters ?? null;
      if (typeof data.output?.audio?.url === "string")
        step.audioHost = new URL(data.output.audio.url).hostname;
    } catch {
      step.jsonReadable = false;
    }
  }
  steps.push(step);
  save();
  return response;
};
const synth = createChelsieSynthesizer({
  model: "qwen3-tts-instruct-flash",
  loadKey: () => decryptOwnerCredential(resolve(".data/owner-model.dpapi")),
  transport,
});
try {
  const audio = await synth.synthesize(
    "叮～宿主，我来啦！今天想先做哪件小事呀？太棒啦，任务完成，奖励已经到账咯！别着急，我们慢慢来，我会陪着你，一起把今天过得更好。",
    "greeting",
  );
  const file =
    audio.contentType === "audio/wav"
      ? "chelsie-gentle-lively.wav"
      : "chelsie-gentle-lively.audio";
  writeFileSync(resolve(dir, file), audio.audio, { flag: "wx" });
  Object.assign(report, {
    status: "complete",
    file,
    contentType: audio.contentType,
    bytes: audio.audio.length,
    characters: audio.characters,
  });
} catch (error) {
  Object.assign(report, {
    status: "failed",
    stage: error instanceof ChelsieSpeechError ? error.stage : "unknown",
    error:
      error instanceof ChelsieSpeechError
        ? error.message
        : "配置、连接或格式失败，未追加调用",
  });
}
save();
console.log(JSON.stringify({ dir, ...report }));
