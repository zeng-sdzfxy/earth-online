import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import type { SystemService } from "../system/service.ts";
import { memoryInput, memoryUpdate } from "../memory/service.ts";

export function registerMemoryRoutes(
  app: express.Express,
  store: Store,
  system: SystemService,
) {
  app.get("/api/memories", (_req, res) =>
    res.json({
      items: store.memories.list(res.locals.userId),
      suggestion: system.memorySuggestion(res.locals.userId),
    }),
  );
  app.get("/api/memories/:id/source", (req, res) =>
    res.json(
      store.memories.source(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
      ),
    ),
  );
  app.post("/api/memories", (req, res) =>
    res
      .status(201)
      .json(store.memories.add(res.locals.userId, memoryInput.parse(req.body))),
  );
  app.post("/api/memories/:id", (req, res) =>
    res.json(
      store.memories.update(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
        memoryUpdate.parse(req.body),
      ),
    ),
  );
  app.post("/api/memories/:id/delete", (req, res) => {
    const { revision } = z
      .object({ revision: z.number().int().positive() })
      .strict()
      .parse(req.body);
    store.memories.remove(
      res.locals.userId,
      z.string().uuid().parse(req.params.id),
      revision,
    );
    res.json({ ok: true });
  });
}
