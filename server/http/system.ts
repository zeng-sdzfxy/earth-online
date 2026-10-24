import express from "express";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { SystemService } from "../system/service.ts";
import { interviewDraftSchema, interviewSchema } from "../system/service.ts";

export function registerSystemRoutes(
  app: express.Express,
  system: SystemService,
) {
  app.get("/api/system/state", (_req, res) =>
    res.json(system.state(res.locals.userId)),
  );
  app.post("/api/system/quests", async (_req, res) =>
    res.json(await system.publish(res.locals.userId)),
  );
  app.post("/api/system/quests/adjust", async (req, res) => {
    const input = z
      .object({ reason: z.string().trim().min(2).max(1000) })
      .parse(req.body);
    res.json(await system.publish(res.locals.userId, input.reason));
  });
  app.post("/api/system/command/stream", async (req, res) => {
    const { text } = z
      .object({ text: z.string().trim().min(1).max(2000) })
      .parse(req.body);
    const controller = new AbortController();
    const close = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on("close", close);
    res.status(200).set({
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const send = (event: unknown) => {
      if (!res.destroyed) res.write(JSON.stringify(event) + "\n");
    };
    const heartbeat = setInterval(() => send({ type: "ping" }), 15000);
    try {
      send({ type: "ready" });
      await system.command(
        res.locals.userId,
        text,
        (delta) => send({ type: "delta", text: delta }),
        controller.signal,
      );
      send({ type: "done" });
    } catch (error) {
      if (!controller.signal.aborted)
        send({
          type: "error",
          error:
            error instanceof DomainError
              ? error.message
              : "回复连接中断，已显示内容可能不完整，请重试。",
        });
    } finally {
      clearInterval(heartbeat);
      res.off("close", close);
      res.end();
    }
  });
  app.post("/api/system/command", async (req, res) => {
    const input = z
      .object({ text: z.string().trim().min(1).max(2000) })
      .parse(req.body);
    res.json(await system.command(res.locals.userId, input.text));
  });
  app.post("/api/system/interview/draft", (req, res) => {
    system.saveDraft(res.locals.userId, interviewDraftSchema.parse(req.body));
    res.json({ ok: true });
  });
  app.post("/api/system/interview", async (req, res) =>
    res.json(
      await system.assess(res.locals.userId, interviewSchema.parse(req.body)),
    ),
  );
  app.post("/api/system/interview/reassess", async (req, res) =>
    res.json(
      await system.assess(
        res.locals.userId,
        interviewSchema.parse(req.body),
        true,
      ),
    ),
  );
  app.post("/api/system/awaken", (_req, res) =>
    res.json(system.awaken(res.locals.userId)),
  );
  app.post("/api/system/talent/challenge", (_req, res) =>
    res.json(system.startTalentChallenge(res.locals.userId)),
  );
  app.post("/api/system/talent/challenge/record", (req, res) => {
    const input = z
      .object({
        challengeId: z.string().uuid(),
        proof: z.string().trim().min(20).max(1500),
      })
      .parse(req.body);
    res.json(
      system.recordTalentStep(
        res.locals.userId,
        input.challengeId,
        input.proof,
      ),
    );
  });
  app.post("/api/system/route/approve", (req, res) => {
    const input = z
      .object({ proposalId: z.string().max(80).default("initial") })
      .parse(req.body);
    res.json(system.approveRoute(res.locals.userId, input.proposalId));
  });
  app.post("/api/system/route/review", async (req, res) => {
    const input = z
      .object({ reason: z.string().trim().min(2).max(1000) })
      .parse(req.body);
    res.json(await system.reviewRoute(res.locals.userId, input.reason));
  });
  app.post("/api/system/route/reject", (req, res) => {
    const input = z.object({ proposalId: z.string().max(80) }).parse(req.body);
    system.rejectRoute(res.locals.userId, input.proposalId);
    res.json({ ok: true });
  });
}
