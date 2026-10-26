import type express from "express";
import { z } from "zod";
import { createHash } from "node:crypto";
import { once } from "node:events";
import type { Store } from "../store.ts";
import { DomainError } from "../domain/error.ts";
import { tokenFrom } from "./contracts.ts";
import {
  ChelsieSpeechError,
  type SpeechAudio,
  type SpeechSynthesizer,
} from "../speech/chelsie.ts";
export const speechInput = z
  .object({
    text: z.string().trim().min(1).max(240),
    requestKey: z.string().uuid(),
    kind: z.enum(["reply", "task", "system", "greeting"]),
    consent: z.literal("chelsie-v1"),
  })
  .strict();
type Entry = {
  userId: string;
  fingerprint: string;
  created: number;
  state: "pending" | "done" | "failed";
  result?: SpeechAudio;
  pcm?: Buffer[];
};
function expireEntry(entries: Map<string, Entry>, key: string, stamp: number) {
  // This helper closes over no request/body/session and retains no evicted audio.
  const timer = setTimeout(() => {
    if (entries.get(key)?.created === stamp) entries.delete(key);
  }, 600000);
  timer.unref();
}
/** Optional injection keeps offline tests and unconfigured installs from invoking cloud TTS. */
export function registerSpeechRoutes(
  app: express.Express,
  store: Pick<Store, "sessionUser">,
  synthesizer?: SpeechSynthesizer,
  publicOrigin?: string,
) {
  const entries = new Map<string, Entry>();
  const pending = new Set<string>();
  const userFor = (req: express.Request) => {
    const user = store.sessionUser(tokenFrom(req));
    if (!user) throw new DomainError("请先登录后使用语音", 401);
    return user;
  };
  app.use("/api/speech", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (Object.keys(req.query).length)
      return next(new DomainError("语音接口不接受范围查询参数", 400));
    const origin = publicOrigin ?? `http://${req.headers.host}`;
    if (
      (req.headers.origin && req.headers.origin !== origin) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      return next(new DomainError("不允许跨站请求", 403));
    if (req.method !== "GET" && !req.is("application/json"))
      return next(new DomainError("请求必须使用JSON", 415));
    try {
      userFor(req);
      next();
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/speech/status", (_req, res) =>
    res.json({
      available: !!synthesizer?.available,
      voice: "Chelsie",
      name: "千雪",
      model: synthesizer?.model ?? "qwen3-tts-flash",
      expressionControl: synthesizer?.expressionControl ?? false,
      style: synthesizer?.expressionControl
        ? "温柔、轻快、自然抑扬（表达指令）"
        : "千雪原生韵律（未启用表达指令）",
      requestedStyle: "更温柔、更活泼、自然抑扬",
      consentVersion: "chelsie-v1",
      costStatus: "unknown",
      maxCharacters: 240,
      streaming: !!synthesizer?.stream,
    }),
  );
  app.post("/api/speech/synthesize", async (req, res) => {
    const user = userFor(req),
      input = speechInput.parse(req.body);
    if (!synthesizer?.available) throw new DomainError("在线声线尚未配置", 503);
    const streaming = req.get("Accept") === "application/x-ndjson";
    if (streaming && !synthesizer.stream)
      throw new DomainError("流式语音尚未配置", 503);
    const now = Date.now();
    for (const [key, entry] of entries)
      if (entry.state !== "pending" && now - entry.created > 600000)
        entries.delete(key);
    const key = `${user.id}:${input.requestKey}`,
      fingerprint = createHash("sha256")
        .update(
          JSON.stringify({
            text: input.text,
            kind: input.kind,
            consent: input.consent,
            streaming,
          }),
        )
        .digest("hex");
    const prior = entries.get(key);
    if (prior?.fingerprint !== undefined && prior.fingerprint !== fingerprint)
      throw new DomainError("语音请求标识与原内容不同", 409);
    if (prior?.state === "pending" || pending.has(user.id))
      throw new DomainError("正在合成当前语音，请先停止或等待", 409);
    if (prior?.state === "failed")
      throw new DomainError(
        "上次语音未完成，请明确重新播放；不会自动重试",
        409,
      );
    const send = (result: SpeechAudio) => {
      if (userFor(req).id !== user.id)
        throw new DomainError("语音会话已变化", 401);
      res.set({
        "Content-Type": result.contentType,
        "Content-Length": String(result.audio.length),
        "X-Speech-Voice": "Chelsie",
        "X-Speech-Cost-Status": "unknown",
      });
      res.end(result.audio);
    };
    if (prior?.result) {
      send(prior.result);
      return;
    }
    const sameUser = [...entries]
      .filter(([, e]) => e.userId === user.id && e.state !== "pending")
      .sort((a, b) => a[1].created - b[1].created);
    while (sameUser.length >= 10) {
      entries.delete(sameUser.shift()![0]);
    }
    while (entries.size >= 64) {
      const oldest = [...entries].find(([, e]) => e.state !== "pending");
      if (!oldest) throw new DomainError("语音请求较多，请稍候", 429);
      entries.delete(oldest[0]);
    }
    const entry: Entry = {
      userId: user.id,
      fingerprint,
      created: now,
      state: "pending",
    };
    entries.set(key, entry);
    pending.add(user.id);
    const controller = new AbortController();
    const close = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on("close", close);
    try {
      if (streaming) {
        const parts: Buffer[] = [];
        let total = 0;
        const write = async (value: unknown) => {
          controller.signal.throwIfAborted();
          if (userFor(req).id !== user.id)
            throw new DomainError("语音会话已变化", 401);
          if (!res.headersSent) {
            res.set({
              "Content-Type": "application/x-ndjson",
              "X-Accel-Buffering": "no",
              "X-Speech-Voice": "Chelsie",
              "X-Speech-Cost-Status": "unknown",
            });
            res.write(
              JSON.stringify({
                type: "format",
                sampleRate: 24000,
                channels: 1,
                encoding: "pcm_s16le",
              }) + "\n",
            );
          }
          if (!res.write(JSON.stringify(value) + "\n"))
            await once(res, "drain", { signal: controller.signal });
        };
        const chunks =
          prior?.pcm ??
          synthesizer.stream!(input.text, input.kind, controller.signal);
        for await (const chunk of chunks) {
          total += chunk.length;
          if (!chunk.length || chunk.length % 2 || total > 10 * 1024 * 1024)
            throw new DomainError("无效语音片段", 502);
          for (let offset = 0; offset < chunk.length; offset += 65536) {
            const part = Buffer.from(chunk.subarray(offset, offset + 65536));
            await write({ type: "pcm", data: part.toString("base64") });
            parts.push(part);
          }
        }
        if (!total) throw new DomainError("没有收到语音片段", 502);
        await write({ type: "done" });
        entry.state = "done";
        entry.pcm = parts;
        res.end();
        return;
      }
      const result = await synthesizer.synthesize(
        input.text,
        input.kind,
        controller.signal,
      );
      controller.signal.throwIfAborted();
      if (userFor(req).id !== user.id)
        throw new DomainError("语音会话已变化", 401);
      entry.state = "done";
      entry.result = result;
      send(result);
    } catch (error) {
      entry.state = "failed";
      entry.result = undefined;
      entry.pcm = undefined;
      if (!res.destroyed && !res.writableEnded) {
        if (res.headersSent) {
          res.end(
            JSON.stringify({
              type: "error",
              error: "语音已中断，文字仍保留；未自动重试",
            }) + "\n",
          );
          return;
        }
        const known = error instanceof DomainError;
        res.status(known ? error.status : 502).json({
          error: known ? error.message : "在线语音未完成，文字仍可查看",
          ...(error instanceof ChelsieSpeechError
            ? { stage: error.stage }
            : {}),
        });
      }
    } finally {
      entry.created = Date.now();
      expireEntry(entries, key, entry.created);
      pending.delete(user.id);
      res.off("close", close);
    }
  });
}
