// Exactly three authorized fixed-text calls. Never opens the formal database.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { decryptOwnerCredential } from "../server/system/owner-model.ts";
import { loadModelSettings } from "../server/ai/settings.ts";
import { auditionPlan, synthesizeAudition } from "../server/speech/audition.ts";
if (!process.argv.includes("--approved-three-synthetic-samples"))
  throw new Error(
    "This script requires the explicit three-sample authorization flag.",
  );
const dir = resolve("artifacts/voice-audition/2026-10-26-three-samples"),
  manifest = resolve(dir, "result.json");
if (existsSync(manifest))
  throw new Error("试听批次已存在，不会重复调用；先查看已有结果。");
if (
  loadModelSettings(resolve(".data/model-settings.json")).region !== "beijing"
)
  throw new Error("现有配置不是北京地域，未调用服务。");
mkdirSync(dir, { recursive: true });
const report: {
  authorizedCalls: number;
  attemptedCalls: number;
  formalDatabaseOpened: boolean;
  realUserContentSent: boolean;
  livePetChanged: boolean;
  samples: Record<string, unknown>[];
} = {
  authorizedCalls: 3,
  attemptedCalls: 0,
  formalDatabaseOpened: false,
  realUserContentSent: false,
  livePetChanged: false,
  samples: [],
};
writeFileSync(manifest, JSON.stringify(report, null, 2), {
  encoding: "utf8",
  flag: "wx",
});
const key = await decryptOwnerCredential(resolve(".data/owner-model.dpapi"));
for (const sample of auditionPlan) {
  report.attemptedCalls++;
  writeFileSync(manifest, JSON.stringify(report, null, 2), "utf8");
  try {
    const { audio, record } = await synthesizeAudition(sample, key);
    const filename = sample.id + ".wav";
    writeFileSync(resolve(dir, filename), audio, { flag: "wx" });
    report.samples.push({
      ...record,
      file: filename,
      sha256: createHash("sha256").update(audio).digest("hex"),
      status: "complete",
    });
    console.log(
      JSON.stringify({
        id: sample.id,
        status: "complete",
        bytes: audio.length,
        durationSeconds: record.durationSeconds,
      }),
    );
  } catch (error) {
    // Only our fixed diagnostic text is retained; signed media URLs and keys never persist.
    const raw = error instanceof Error ? error.message : "unknown";
    const fixedErrors = [
      "返回的音频地址不在允许范围内",
      "服务未返回有效WAV音频",
      "WAV音频不完整",
      "WAV缺少可播放数据",
      "音频超过试听大小上限",
      "语音服务返回业务错误，未自动重试",
    ];
    const message = raw.includes("HTTP ")
      ? (raw.match(/HTTP \d{3}/)?.[0] ?? "HTTP failure")
      : fixedErrors.includes(raw)
        ? raw
        : error instanceof Error && error.name === "TimeoutError"
          ? "请求超时，未自动重试"
          : "网络或响应解析失败，未自动重试";
    report.samples.push({
      id: sample.id,
      voice: sample.voice,
      status: "failed",
      error: message,
    });
    console.log(
      JSON.stringify({ id: sample.id, status: "failed", error: message }),
    );
  }
  writeFileSync(manifest, JSON.stringify(report, null, 2), "utf8");
}
console.log(
  JSON.stringify({
    dir,
    attemptedCalls: report.attemptedCalls,
    completed: report.samples.filter((s) => s.status === "complete").length,
    livePetChanged: false,
  }),
);
