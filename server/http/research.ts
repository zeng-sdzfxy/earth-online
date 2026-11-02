import express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import { researchInput } from "../research/service.ts";
export function registerResearchRoutes(
  app: express.Express,
  store: Pick<Store, "research">,
) {
  app.get("/api/research", (_req, res) =>
    res.json(store.research.read(res.locals.userId)),
  );
  app.get("/api/research/history", (_req, res) =>
    res.json(store.research.history(res.locals.userId)),
  );
  app.get("/api/research/versions/:revision", (req, res) =>
    res.json(
      store.research.version(
        res.locals.userId,
        z.coerce.number().int().min(1).parse(req.params.revision),
      ),
    ),
  );
  app.post("/api/research", (req, res) =>
    res.json(
      store.research.write(res.locals.userId, researchInput.parse(req.body)),
    ),
  );
}
