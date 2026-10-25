import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import type { AIProvider } from "../system/bailian.ts";
import { PetChatService, petChatInput } from "../pet/chat.ts";
import { DomainError } from "../domain/error.ts";
import { archiveInput, preferenceInput } from "../conversation/service.ts";
export function registerPetChat(
  app: express.Express,
  store: Store,
  provider: AIProvider,
  publicOrigin?: string,
) {
  const service = new PetChatService(store, provider);
  app.use("/api/pet/chat", (req, _res, next) => {
    if (Object.keys(req.query).length)
      throw new DomainError("白龙接口不接受范围或身份查询参数", 400);
    if (
      (req.headers.origin &&
        req.headers.origin !==
          (publicOrigin ?? `http://${req.headers.host}`)) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      throw new DomainError("不允许跨站请求", 403);
    next();
  });
  app.get("/api/pet/chat/state", (_req, res) => {
    let usage: unknown = { available: false };
    try {
      usage = provider.usageSummary?.() ?? usage;
    } catch {}
    res.json({ ...service.state(res.locals.userId), usage });
  });
  app.post("/api/pet/chat/history", (req, res) => {
    const input = z
      .object({
        generation: z.number().int().nonnegative(),
        before: z.number().int().positive().optional(),
      })
      .strict()
      .parse(req.body);
    res.json(
      store.petChat.history(res.locals.userId, input.generation, input.before),
    );
  });
  app.post("/api/pet/chat/archives", (req, res) => {
    const { before } = z
      .object({ before: z.number().int().nonnegative().optional() })
      .strict()
      .parse(req.body);
    const items = store.conversations.archives(res.locals.userId, before);
    res.json({
      items,
      nextCursor:
        items.length === 100 ? Number(items.at(-1)!.generation) : null,
    });
  });
  app.post("/api/pet/chat/preferences", (req, res) =>
    res.json(
      store.conversations.change(
        res.locals.userId,
        preferenceInput.parse(req.body),
      ),
    ),
  );
  app.post("/api/pet/chat/archive", (req, res) =>
    res.json(
      store.conversations.archive(
        res.locals.userId,
        archiveInput.parse(req.body),
      ),
    ),
  );
  app.post("/api/pet/chat/stream", async (req, res) => {
    const input = petChatInput.parse(req.body),
      controller = new AbortController();
    const close = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on("close", close);
    res.status(200).set({
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const send = (event: unknown) => {
      if (!res.destroyed) res.write(JSON.stringify(event) + "\n");
    };
    const heartbeat = setInterval(() => send({ type: "ping" }), 15000);
    try {
      send({ type: "ready" });
      const result = await service.send(
        res.locals.userId,
        input,
        (text) => send({ type: "delta", text }),
        controller.signal,
      );
      send({ type: "done", reply: result.reply });
    } catch (error) {
      if (!controller.signal.aborted)
        send({
          type: "error",
          error:
            error instanceof DomainError
              ? error.message
              : "回复未完成，请查看历史后重试。",
        });
    } finally {
      clearInterval(heartbeat);
      res.off("close", close);
      res.end();
    }
  });
}
