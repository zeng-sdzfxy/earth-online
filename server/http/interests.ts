import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import { interestsInput } from "../interests/service.ts";
export function registerInterestsRoutes(
  app: express.Express,
  store: Pick<Store, "interests">,
) {
  app.get("/api/interests", (_req, res) =>
    res.json(store.interests.read(res.locals.userId)),
  );
  app.get("/api/interests/:id", (req, res) =>
    res.json(
      store.interests.detail(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
      ),
    ),
  );
  app.post("/api/interests", (req, res) =>
    res.json(
      store.interests.write(res.locals.userId, interestsInput.parse(req.body)),
    ),
  );
}
