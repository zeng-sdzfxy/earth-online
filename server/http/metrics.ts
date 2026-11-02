import express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import { metricInput } from "../metrics/service.ts";
export function registerMetricRoutes(
  app: express.Express,
  store: Pick<Store, "subdimensions">,
) {
  app.get("/api/subdimensions", (_req, res) =>
    res.json(store.subdimensions.read(res.locals.userId)),
  );
  app.get("/api/subdimensions/:key/history", (req, res) =>
    res.json(
      store.subdimensions.history(
        res.locals.userId,
        z.string().uuid().parse(req.params.key),
        z.coerce
          .number()
          .int()
          .parse(req.query.days ?? 90),
      ),
    ),
  );
  app.post("/api/subdimensions", (req, res) =>
    res.json(
      store.subdimensions.write(res.locals.userId, metricInput.parse(req.body)),
    ),
  );
}
