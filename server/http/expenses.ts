import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
import type { AIProvider } from "../system/bailian.ts";

export function registerExpenseRoutes(
  app: express.Express,
  store: Pick<Store, "expenses">,
  provider: AIProvider,
) {
  app.get("/api/expenses", (req, res) => {
    const query = z.object({ month: z.string() }).strict().parse(req.query);
    res.json(store.expenses.read(res.locals.userId, query.month));
  });
  app.post("/api/expenses", (req, res) =>
    res.status(201).json(store.expenses.create(res.locals.userId, req.body)),
  );
  app.patch("/api/expenses/:id", (req, res) =>
    res.json(
      store.expenses.update(res.locals.userId, String(req.params.id), req.body),
    ),
  );
  app.delete("/api/expenses/:id", (req, res) => {
    const input = z
      .object({ expectedRevision: z.number().int().positive() })
      .strict()
      .parse(req.body);
    res.json(
      store.expenses.delete(
        res.locals.userId,
        String(req.params.id),
        input.expectedRevision,
      ),
    );
  });
  app.post("/api/expenses/:id/classify", async (req, res) =>
    res.json(
      await store.expenses.classify(
        res.locals.userId,
        String(req.params.id),
        req.body,
        provider,
      ),
    ),
  );
}
