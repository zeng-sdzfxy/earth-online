import express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import { researchInput } from "../research/service.ts";
import { monitorSettingsInput, monitorRunInput } from "../research/monitor.ts";
import type { ReleaseReader } from "../research/public-releases.ts";
export function registerResearchRoutes(
  app: express.Express,
  store: Pick<Store, "research" | "researchMonitor">,
  reader?: ReleaseReader,
) {
  app.get("/api/research/monitor", (_req, res) =>
    res.json(store.researchMonitor.read(res.locals.userId)),
  );
  app.post("/api/research/monitor/settings", (req, res) =>
    res.json(
      store.researchMonitor.configure(
        res.locals.userId,
        monitorSettingsInput.parse(req.body),
      ),
    ),
  );
  app.post("/api/research/monitor/run", async (req, res) =>
    res.json(
      await store.researchMonitor.run(
        res.locals.userId,
        monitorRunInput.parse(req.body),
        reader,
      ),
    ),
  );
  app.post("/api/research/monitor/notifications/:id/read", (req, res) => {
    z.object({}).strict().parse(req.body);
    res.json(
      store.researchMonitor.acknowledge(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
      ),
    );
  });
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
