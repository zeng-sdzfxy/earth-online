/** One-time synthetic audition only. This module is not connected to live pet speech. */
const text =
  "叮～宿主，我来啦！今天想先做哪件小事呀？太棒啦，任务完成，奖励已经到账咯！别着急，我们慢慢来，我会陪着你，一起把今天过得更好。";
export const auditionPlan = Object.freeze([
  Object.freeze({
    id: "a-cherry",
    voice: "Cherry",
    label: "A · 芊悦：明亮亲切",
    text,
  }),
  Object.freeze({
    id: "b-serena",
    voice: "Serena",
    label: "B · 苏瑶：温柔陪伴",
    text,
  }),
  Object.freeze({
    id: "c-chelsie",
    voice: "Chelsie",
    label: "C · 千雪：二次元风格",
    text,
  }),
]);
export function waveDuration(audio: Buffer) {
  if (
    audio.toString("ascii", 0, 4) !== "RIFF" ||
    audio.toString("ascii", 8, 12) !== "WAVE"
  )
    throw new Error("服务未返回有效WAV音频");
  let rate = 0,
    bytes = 0;
  for (let offset = 12; offset + 8 <= audio.length;) {
    const name = audio.toString("ascii", offset, offset + 4),
      size = audio.readUInt32LE(offset + 4),
      start = offset + 8;
    if (start + size > audio.length) throw new Error("WAV音频不完整");
    if (name === "fmt " && size >= 16) rate = audio.readUInt32LE(start + 8);
    if (name === "data") bytes += size;
    offset = start + size + (size % 2);
  }
  if (!rate || !bytes) throw new Error("WAV缺少可播放数据");
  return bytes / rate;
}
export async function synthesizeAudition(
  sample: (typeof auditionPlan)[number],
  key: string,
  transport: typeof fetch = fetch,
) {
  if (
    !auditionPlan.some(
      (p) =>
        p.id === sample.id &&
        p.voice === sample.voice &&
        p.text === sample.text,
    )
  )
    throw new Error("仅允许已批准的固定试听文案");
  const response = await transport(
    "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen3-tts-flash",
        input: {
          text: sample.text,
          voice: sample.voice,
          language_type: "Chinese",
        },
      }),
      signal: AbortSignal.timeout(90000),
      redirect: "error",
    },
  );
  // Never print upstream error bodies: they may contain reflected request metadata.
  if (!response.ok)
    throw new Error(`语音合成失败：HTTP ${response.status}；未自动重试`);
  const value = (await response.json()) as {
    request_id?: string;
    code?: string;
    output?: { audio?: { url?: string } };
    usage?: { characters?: number };
  };
  if (value.code) throw new Error("语音服务返回业务错误，未自动重试");
  const url = new URL(value.output?.audio?.url ?? "about:blank");
  if (url.protocol === "http:" && url.hostname.endsWith(".aliyuncs.com"))
    url.protocol = "https:";
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".aliyuncs.com") ||
    !url.hostname.startsWith("dashscope-result-")
  )
    throw new Error("返回的音频地址不在允许范围内");
  const media = await transport(url, {
    signal: AbortSignal.timeout(60000),
    redirect: "error",
  });
  if (!media.ok)
    throw new Error(`下载合成音频失败：HTTP ${media.status}；未重新合成`);
  if (Number(media.headers.get("content-length") ?? 0) > 10 * 1024 * 1024)
    throw new Error("音频超过试听大小上限");
  const audio = Buffer.from(await media.arrayBuffer());
  if (audio.length > 10 * 1024 * 1024) throw new Error("音频超过试听大小上限");
  const durationSeconds = waveDuration(audio);
  return {
    audio,
    record: {
      id: sample.id,
      label: sample.label,
      voice: sample.voice,
      model: "qwen3-tts-flash",
      region: "beijing",
      requestId: value.request_id ?? null,
      characters: value.usage?.characters ?? null,
      bytes: audio.length,
      durationSeconds,
      costCny: null,
      costStatus: "unknown",
      realUserContentSent: false,
    },
  };
}
