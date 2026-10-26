import { DomainError } from "../domain/error.ts";
export type SpeechKind = "reply" | "task" | "system" | "greeting";
export interface SpeechAudio {
  audio: Buffer;
  contentType: string;
  characters: number | null;
}
export interface SpeechSynthesizer {
  available: boolean;
  model?: "qwen3-tts-flash" | "qwen3-tts-instruct-flash";
  expressionControl?: boolean;
  /** Signed 16-bit little-endian mono PCM at 24 kHz, delivered before completion. */
  stream?: (
    text: string,
    kind: SpeechKind,
    signal?: AbortSignal,
  ) => AsyncIterable<Buffer>;
  synthesize: (
    text: string,
    kind: SpeechKind,
    signal?: AbortSignal,
  ) => Promise<SpeechAudio>;
}
export class ChelsieSpeechError extends DomainError {
  constructor(
    public stage: "configuration" | "synthesis" | "download" | "format",
    message: string,
    status = 502,
  ) {
    super(message, status);
  }
}
const MAX_AUDIO = 10 * 1024 * 1024;
export const CHELSIE_INSTRUCTIONS =
  "成年年轻女声，温柔亲切、明亮有活力、自然抑扬顿挫；日常柔和，问候和完成时略轻快上扬；不尖、不刻意夹嗓、不过度撒娇。保持千雪音色，不模仿播报腔，按句意安排自然短停顿和轻重音。";
/** Media signature check deliberately does not reject valid streaming WAV sizes (0xffffffff). */
export function inspectSpeechAudio(audio: Buffer): string {
  if (audio.length > MAX_AUDIO)
    throw new ChelsieSpeechError(
      "format",
      "语音文件超过大小上限，文字仍可查看",
    );
  if (
    audio.length >= 44 &&
    audio.toString("ascii", 0, 4) === "RIFF" &&
    audio.toString("ascii", 8, 12) === "WAVE"
  )
    return "audio/wav";
  if (
    audio.length >= 32 &&
    (audio.toString("ascii", 0, 3) === "ID3" ||
      (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0))
  )
    return "audio/mpeg";
  if (audio.length >= 32 && audio.toString("ascii", 0, 4) === "OggS")
    return "audio/ogg";
  if (audio.length >= 32 && audio.toString("ascii", 0, 4) === "fLaC")
    return "audio/flac";
  throw new ChelsieSpeechError(
    "format",
    "返回的音频格式不可播放，文字仍可查看",
  );
}
async function limitedBody(
  response: Response,
  limit: number,
  signal?: AbortSignal,
) {
  if (Number(response.headers.get("content-length") ?? 0) > limit)
    throw new ChelsieSpeechError(
      "format",
      "语音文件超过大小上限，文字仍可查看",
    );
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const parts: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ChelsieSpeechError(
          "format",
          "语音文件超过大小上限，文字仍可查看",
        );
      }
      parts.push(Buffer.from(value));
    }
    return Buffer.concat(parts);
  } finally {
    reader.releaseLock();
  }
}
export function createChelsieSynthesizer(options: {
  loadKey: () => Promise<string>;
  transport?: typeof fetch;
  available?: boolean;
  model?: "qwen3-tts-flash" | "qwen3-tts-instruct-flash";
}): SpeechSynthesizer {
  const transport = options.transport ?? fetch;
  const model = options.model ?? "qwen3-tts-flash";
  const expressionControl = model === "qwen3-tts-instruct-flash";
  return {
    available: options.available ?? true,
    model,
    expressionControl,
    async *stream(text, kind, signal) {
      if (
        !text.trim() ||
        text.length > 240 ||
        !["reply", "task", "system", "greeting"].includes(kind)
      )
        throw new DomainError("只允许合成当前需要朗读的1–240字文字");
      signal?.throwIfAborted();
      let key: string;
      try {
        key = await options.loadKey();
        if (!key || key.length < 10) throw Error();
      } catch {
        throw new ChelsieSpeechError(
          "configuration",
          "在线声线配置暂不可用",
          503,
        );
      }
      const scope = AbortSignal.any([
        AbortSignal.timeout(90000),
        ...(signal ? [signal] : []),
      ]);
      scope.throwIfAborted();
      let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
      try {
        const response = await transport(
          "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
              "X-DashScope-SSE": "enable",
            },
            body: JSON.stringify({
              model,
              input: {
                text: text.trim(),
                voice: "Chelsie",
                language_type: "Chinese",
                ...(expressionControl
                  ? {
                      instructions: CHELSIE_INSTRUCTIONS,
                      optimize_instructions: true,
                    }
                  : {}),
              },
            }),
            signal: scope,
            redirect: "error",
          },
        );
        if (
          !response.ok ||
          !response.headers.get("content-type")?.includes("text/event-stream")
        )
          throw new ChelsieSpeechError(
            "synthesis",
            "在线流式语音不可用，未自动重试",
          );
        reader = response.body?.getReader();
        if (!reader) throw Error();
        const decoder = new TextDecoder();
        let buffer = "",
          bytes = 0,
          received = 0,
          finished = false;
        while (true) {
          scope.throwIfAborted();
          const part = await reader.read();
          bytes += part.value?.length ?? 0;
          if (bytes > 15 * 1024 * 1024) throw Error();
          buffer += decoder.decode(part.value, { stream: !part.done });
          if (buffer.length > 1024 * 1024) throw Error();
          const packets = buffer.split(/\r?\n\r?\n/);
          buffer = packets.pop()!;
          if (part.done && buffer.trim()) {
            packets.push(buffer);
            buffer = "";
          }
          for (const packet of packets) {
            const data = packet
              .split(/\r?\n/)
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trimStart())
              .join("\n");
            if (!data || data === "[DONE]") continue;
            const value = JSON.parse(data);
            if (value.code || (value.status_code ?? 200) >= 400) throw Error();
            const chunk = value.output?.audio?.data;
            if (chunk) {
              if (
                finished ||
                typeof chunk !== "string" ||
                !/^[A-Za-z0-9+/]+={0,2}$/.test(chunk)
              )
                throw Error();
              const pcm = Buffer.from(chunk, "base64");
              received += pcm.length;
              if (!pcm.length || pcm.length % 2 || received > MAX_AUDIO)
                throw Error();
              scope.throwIfAborted();
              yield pcm;
            }
            if (value.output?.finish_reason === "stop") finished = true;
          }
          if (part.done) break;
        }
        if (!finished || !received) throw Error();
      } catch (error) {
        scope.throwIfAborted();
        if (error instanceof ChelsieSpeechError) throw error;
        throw new ChelsieSpeechError(
          "synthesis",
          "在线流式语音中断，未自动重试",
        );
      } finally {
        await reader?.cancel().catch(() => {});
        reader?.releaseLock();
      }
    },
    async synthesize(text, kind, signal) {
      if (
        typeof text !== "string" ||
        !text.trim() ||
        text.length > 240 ||
        !["reply", "task", "system", "greeting"].includes(kind)
      )
        throw new DomainError("只允许合成当前需要朗读的1–240字文字");
      signal?.throwIfAborted();
      let key: string;
      try {
        key = await options.loadKey();
        if (!key || key.length < 10) throw Error();
      } catch {
        throw new ChelsieSpeechError(
          "configuration",
          "在线声线配置暂不可用，文字仍可查看",
          503,
        );
      }
      signal?.throwIfAborted();
      const expression =
        kind === "reply"
          ? "回答像温柔而有精神的陪伴者，避免夸张情绪。"
          : "问候或任务提示可以轻快一点，保持柔和与自然。";
      let response: Response;
      try {
        response = await transport(
          "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model,
              input: {
                text: text.trim(),
                voice: "Chelsie",
                language_type: "Chinese",
                ...(expressionControl
                  ? {
                      instructions: CHELSIE_INSTRUCTIONS + expression,
                      optimize_instructions: true,
                    }
                  : {}),
              },
            }),
            signal: AbortSignal.any([
              AbortSignal.timeout(90000),
              ...(signal ? [signal] : []),
            ]),
            redirect: "error",
          },
        );
      } catch {
        signal?.throwIfAborted();
        throw new ChelsieSpeechError(
          "synthesis",
          "在线语音合成连接失败，未自动重试",
        );
      }
      signal?.throwIfAborted();
      if (!response.ok)
        throw new ChelsieSpeechError(
          "synthesis",
          `在线语音合成失败（HTTP ${response.status}），未自动重试`,
        );
      let value: {
        code?: string;
        status_code?: number;
        usage?: { characters?: number };
        output?: { audio?: { url?: string; data?: string } };
      };
      try {
        value = JSON.parse(
          (await limitedBody(response, 15 * 1024 * 1024, signal)).toString(
            "utf8",
          ),
        );
      } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof ChelsieSpeechError) throw error;
        throw new ChelsieSpeechError(
          "synthesis",
          "在线语音合成响应无效，未自动重试",
        );
      }
      if (value.code || (value.status_code ?? 200) >= 400) {
        const knownCodes = new Set([
          "InvalidParameter",
          "InvalidApiKey",
          "InvalidApiKeyError",
          "ModelNotFound",
          "AccessDenied",
          "BadRequest",
          "Throttling",
          "AllocationQuotaExceeded",
          "InvalidModel",
        ]);
        const code =
          value.code && knownCodes.has(value.code) ? `（${value.code}）` : "";
        throw new ChelsieSpeechError(
          "synthesis",
          `在线语音合成服务返回业务错误${code}，未自动重试`,
        );
      }
      const characters =
        Number.isSafeInteger(value.usage?.characters) &&
        value.usage!.characters! >= 0
          ? value.usage!.characters!
          : null;
      let audio: Buffer;
      if (value.output?.audio?.data && !value.output.audio.url) {
        audio = Buffer.from(value.output.audio.data, "base64");
      } else {
        let url: URL;
        try {
          url = new URL(value.output?.audio?.url ?? "about:blank");
        } catch {
          throw new ChelsieSpeechError(
            "download",
            "返回的音频地址无效，未重新合成",
          );
        }
        if (url.protocol === "http:" && url.hostname.endsWith(".aliyuncs.com"))
          url.protocol = "https:";
        if (
          url.protocol !== "https:" ||
          !url.hostname.startsWith("dashscope-result-") ||
          !url.hostname.endsWith(".aliyuncs.com") ||
          url.username ||
          url.password
        )
          throw new ChelsieSpeechError(
            "download",
            "返回的音频地址不在允许范围，未重新合成",
          );
        let media: Response;
        try {
          media = await transport(url, {
            signal: AbortSignal.any([
              AbortSignal.timeout(60000),
              ...(signal ? [signal] : []),
            ]),
            redirect: "error",
          });
        } catch {
          signal?.throwIfAborted();
          throw new ChelsieSpeechError(
            "download",
            "合成音频下载连接失败，未重新合成",
          );
        }
        if (!media.ok)
          throw new ChelsieSpeechError(
            "download",
            `合成音频下载失败（HTTP ${media.status}），未重新合成`,
          );
        audio = await limitedBody(media, MAX_AUDIO, signal);
      }
      signal?.throwIfAborted();
      const contentType = inspectSpeechAudio(audio);
      return { audio, contentType, characters };
    },
  };
}
