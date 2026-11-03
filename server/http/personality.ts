import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import { personalityInput } from "../personality/service.ts";
export function registerPersonalityRoutes(
  app: express.Express,
  store: Pick<Store, "personality">,
) {
  app.get("/api/personality", (_req, res) =>
    res.json(store.personality.read(res.locals.userId)),
  );
  app.get("/api/personality/:id", (req, res) =>
    res.json(
      store.personality.detail(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
      ),
    ),
  );
  app.post("/api/personality", (req, res) =>
    res.json(
      store.personality.write(
        res.locals.userId,
        personalityInput.parse(req.body),
      ),
    ),
  );
}
