import type express from "express";
import { z } from "zod";
import type { Store } from "../store.ts";
export function registerProfileRoutes(app: express.Express, store: Store) {
  app.get("/api/profile", (_req, res) =>
    res.json(store.profile.read(res.locals.userId)),
  );
  app.patch("/api/profile", (req, res) =>
    res.json(store.profile.update(res.locals.userId, req.body)),
  );
  app.get("/api/profile/avatar", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.type("webp").send(store.profile.avatar(res.locals.userId));
  });
  app.put("/api/profile/avatar", async (req, res) => {
    const v = z
      .object({
        revision: z.number().int().nonnegative(),
        mime: z.string(),
        data: z
          .string()
          .max(11_184_812)
          .regex(/^[A-Za-z0-9+/]*={0,2}$/),
      })
      .strict()
      .parse(req.body);
    res.json(
      await store.profile.setAvatar(
        res.locals.userId,
        v.revision,
        Buffer.from(v.data, "base64"),
        v.mime,
      ),
    );
  });
  app.delete("/api/profile/avatar", (req, res) => {
    const v = z
      .object({ revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    res.json(store.profile.removeAvatar(res.locals.userId, v.revision));
  });
}
