import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import { DecisionService } from "../decision/service.ts";
import type { AIProvider } from "../system/bailian.ts";
export function registerDecisionRoutes(
  app: express.Express,
  store: Store,
  provider: AIProvider,
) {
  const service = new DecisionService(store, provider);
  app.get("/api/decisions", (_req, res) =>
    res.json({
      items: store.decisions.list(res.locals.userId),
      aiReady: provider.status().configured,
    }),
  );
  app.get("/api/decisions/:id", (req, res) =>
    res.json(
      store.decisions.detail(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
      ),
    ),
  );
  app.post("/api/decisions/analyze", async (req, res) =>
    res.json(await service.analyze(res.locals.userId, req.body)),
  );
}
