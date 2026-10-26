import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import type { AIProvider } from "../system/bailian.ts";
import {
  CompanionTaskService,
  companionDraftInput,
} from "../companion/tasks.ts";
export function registerCompanionRoutes(
  app: express.Express,
  store: Store,
  provider: AIProvider,
) {
  const service = new CompanionTaskService(store, provider);
  app.get("/api/companion/tasks/scheduled", (_req, res) =>
    res.json({ items: store.companionLocal.scheduled(res.locals.userId) }),
  );
  app.post("/api/companion/event", (req, res) => {
    const { action } = z
      .object({ action: z.enum(["view", "accept", "reject"]) })
      .strict()
      .parse(req.body);
    res.json(store.companionLocal.event(res.locals.userId, action));
  });
  app.post("/api/companion/tasks/reschedule", (req, res) => {
    const v = z
      .object({
        taskId: z.string().uuid(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().trim().min(2).max(1000),
        confirmation: z.literal("确认改期"),
      })
      .strict()
      .parse(req.body);
    res.json(store.companionLocal.reschedule(res.locals.userId, v));
  });
  app.post("/api/companion/tasks/draft", async (req, res) =>
    res.json(
      await service.draft(
        res.locals.userId,
        companionDraftInput.parse(req.body),
      ),
    ),
  );
  app.post("/api/companion/tasks/:id/decide", (req, res) => {
    const { action } = z
      .object({ action: z.enum(["approve", "reject"]) })
      .strict()
      .parse(req.body);
    res.json(
      service.decide(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
        action,
      ),
    );
  });
  return service;
}
