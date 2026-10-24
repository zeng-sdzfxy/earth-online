import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import type { AIProvider } from "../system/bailian.ts";
import { WeaknessService } from "../weakness/service.ts";
export function registerWeaknessRoutes(
  app: express.Express,
  store: Store,
  provider: AIProvider,
) {
  const service = new WeaknessService(store, provider),
    id = z.string().uuid(),
    finding = z.string().regex(/^finding-[1-5]$/),
    rev = z.object({ revision: z.number().int().min(0) }).strict();
  app.get("/api/weaknesses", (_req, res) =>
    res.json({
      items: store.weaknesses.list(res.locals.userId),
      aiReady: provider.status().configured,
    }),
  );
  app.get("/api/weaknesses/:id", (req, res) =>
    res.json(
      store.weaknesses.detail(res.locals.userId, id.parse(req.params.id)),
    ),
  );
  app.post("/api/weaknesses/scan", async (req, res) =>
    res.json(await service.scan(res.locals.userId, req.body)),
  );
  app.post("/api/weaknesses/prepare", async (req, res) =>
    res.json(await service.prepare(res.locals.userId, req.body)),
  );
  app.post("/api/weaknesses/:id/findings/:finding/reject", (req, res) =>
    res.json(
      service.rejectFinding(
        res.locals.userId,
        id.parse(req.params.id),
        finding.parse(req.params.finding),
        rev.parse(req.body).revision,
      ),
    ),
  );
  app.post("/api/weaknesses/proposals/:id/approve", (req, res) =>
    res.json(
      service.approve(
        res.locals.userId,
        id.parse(req.params.id),
        rev.parse(req.body).revision,
      ),
    ),
  );
  app.post("/api/weaknesses/proposals/:id/reject", (req, res) =>
    res.json(
      service.rejectProposal(
        res.locals.userId,
        id.parse(req.params.id),
        rev.parse(req.body).revision,
      ),
    ),
  );
}
