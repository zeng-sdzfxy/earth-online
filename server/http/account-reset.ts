import type express from "express";
import { createAccountReset } from "../account-reset.ts";
import type { Store } from "../store.ts";
import { DomainError } from "../domain/error.ts";
import { tokenFrom } from "./contracts.ts";

export function registerAccountResetRoutes(
  app: express.Express,
  store: Pick<Store, "sessionUser" | "authenticate" | "resetAccount">,
  options: { production?: boolean; publicOrigin?: string } = {},
) {
  const service = createAccountReset(store);
  // Keep origin and JSON protection even when this module is mounted without
  // the app-wide guard. The service also independently checks the live session.
  app.use("/api/account/reset", (req, _res, next) => {
    if (!req.is("application/json"))
      return next(new DomainError("请求必须使用 JSON", 415));
    const expected = options.publicOrigin ?? `http://${req.headers.host}`;
    if (
      (req.headers.origin && req.headers.origin !== expected) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      return next(new DomainError("不允许跨站请求", 403));
    if (Object.keys(req.query).length)
      return next(new DomainError("重置接口不接受查询参数", 400));
    next();
  });
  app.post("/api/account/reset/prepare", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(service.prepare(tokenFrom(req), req.body));
  });
  app.post("/api/account/reset/commit", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const result = service.commit(tokenFrom(req), req.body);
    res.clearCookie("earth_session", {
      httpOnly: true,
      sameSite: "strict",
      secure: !!options.production,
      path: "/",
    });
    res.json(result);
  });
}
