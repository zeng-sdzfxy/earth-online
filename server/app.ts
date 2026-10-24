import express from "express";
import { z } from "zod";
import type { FeatureKey } from "../src/system/contracts.ts";
import { DomainError } from "./domain/error.ts";
import { tokenFrom } from "./http/contracts.ts";
import { registerGrowthRoutes } from "./http/growth.ts";
import { registerMemoryRoutes } from "./http/memory.ts";
import { registerDecisionRoutes } from "./http/decision.ts";
import { registerWeaknessRoutes } from "./http/weakness.ts";
import { registerIdentityRoutes } from "./http/identity.ts";
import { registerSystemRoutes } from "./http/system.ts";
import type { Store } from "./store.ts";
import { BailianClient, type AIProvider } from "./system/bailian.ts";
import { SystemService } from "./system/service.ts";

export function createApp(
  store: Store,
  options: {
    audit?: (event: {
      operation: string;
      status: number;
      durationMs: number;
    }) => void;
    production?: boolean;
    publicOrigin?: string;
    setupToken?: string;
    aiProvider?: AIProvider;
    systemOptions?: { draw?: () => number; clock?: () => Date };
  } = {},
) {
  const app = express();
  const provider = options.aiProvider ?? new BailianClient();
  const system = new SystemService(
    store,
    provider,
    options.systemOptions?.draw,
    options.systemOptions?.clock,
  );
  app.locals.runDaily = () => system.runDaily();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const started = Date.now();
    res.on("finish", () => {
      if (options.audit && req.path.startsWith("/api/")) {
        // Fixed event names; no body, cookies, URL parameters, user text or credentials.
        const operation = req.path.startsWith("/api/auth/")
          ? "identity"
          : req.path === "/api/export"
            ? "export"
            : res.statusCode >= 400
              ? "request_rejected"
              : "request";
        try {
          options.audit({
            operation,
            status: res.statusCode,
            durationMs: Date.now() - started,
          });
        } catch {
          console.error("Operational audit write failed");
        }
      }
    });
    next();
  });

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    if (options.production)
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      );
    if (req.path.startsWith("/api/"))
      res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use((req, res, next) => {
    let path = req.path,
      stable = false;
    try {
      for (let pass = 0; pass < 8; pass++) {
        const decoded = decodeURIComponent(path);
        if (decoded === path) {
          stable = true;
          break;
        }
        path = decoded;
      }
    } catch {
      return res.status(400).json({ error: "请求路径无效" });
    }
    if (!stable) return res.status(400).json({ error: "请求路径无效" });
    path = path.replaceAll("\\", "/");
    if (/(^|\/)(\.data|artifacts|\.git)(\/|$)|(^|\/)\.env(\.|\/|$)/i.test(path))
      return res.status(404).end();
    next();
  });
  app.use("/api", (req, _res, next) => {
    if (!["GET", "HEAD"].includes(req.method)) {
      if (!req.is("application/json"))
        return next(new DomainError("请求必须使用 JSON", 415));
      const expected = options.publicOrigin ?? `http://${req.headers.host}`;
      if (req.headers.origin && req.headers.origin !== expected)
        return next(new DomainError("不允许跨站请求", 403));
      if (req.headers["sec-fetch-site"] === "cross-site")
        return next(new DomainError("不允许跨站请求", 403));
    }
    next();
  });
  app.use(express.json({ limit: "128kb" }));
  const attempts = new Map<string, { count: number; expires: number }>();
  app.use(["/api/auth/login", "/api/auth/setup"], (req, _res, next) => {
    const now = Date.now(),
      key = req.socket.remoteAddress ?? "unknown";
    for (const [ip, entry] of attempts)
      if (entry.expires < now) attempts.delete(ip);
    const entry = attempts.get(key) ?? { count: 0, expires: now + 15 * 60_000 };
    entry.count++;
    attempts.set(key, entry);
    if (entry.count > 20)
      return next(new DomainError("尝试过于频繁，请 15 分钟后重试", 429));
    next();
  });
  app.get("/api/health", (_req, res) =>
    res.json({
      status: "ok",
      version: "0.1.0",
      systemReady: provider.status().configured,
    }),
  );
  app.get("/api/ready", (_req, res) => {
    try {
      res.json(store.readiness());
    } catch {
      res.status(503).json({ status: "not_ready" });
    }
  });
  registerIdentityRoutes(app, store, options);
  app.use("/api", (req, res, next) => {
    const user = store.sessionUser(tokenFrom(req));
    if (!user) return next(new DomainError("请先登录", 401));
    res.locals.userId = user.id;
    next();
  });
  app.get("/api/ai/usage", (_req, res) => {
    try {
      res.json(provider.usageSummary?.() ?? { available: false });
    } catch {
      res.status(503).json({ error: "费用统计暂不可用，请稍后刷新。" });
    }
  });
  const requireFeature =
    (feature: FeatureKey): express.RequestHandler =>
    (_req, res, next) => {
      const access = store.dashboard(res.locals.userId).features[feature];
      if (!access.unlocked)
        return next(
          new DomainError(`功能封印中，需要 LV.${access.requiredLevel}`, 403),
        );
      next();
    };
  app.use("/api/rewards", requireFeature("rewards"));
  app.use("/api/skills", requireFeature("skills"));
  app.use("/api/attributes", requireFeature("growth"));
  app.use("/api/decisions", requireFeature("decision"));
  app.use("/api/weaknesses", requireFeature("reports"));
  registerWeaknessRoutes(app, store, provider);
  registerDecisionRoutes(app, store, provider);
  registerSystemRoutes(app, system);
  registerMemoryRoutes(app, store, system);
  registerGrowthRoutes(app, store);
  app.use("/api", (_req, _res, next) =>
    next(new DomainError("接口不存在", 404)),
  );
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (error instanceof z.ZodError)
        return res
          .status(400)
          .json({ error: error.issues[0]?.message ?? "输入有误" });
      if (error instanceof DomainError)
        return res.status(error.status).json({ error: error.message });
      if (error instanceof SyntaxError)
        return res.status(400).json({ error: "JSON 格式有误" });
      if ((error as { status?: number })?.status === 413)
        return res.status(413).json({ error: "提交内容过大" });
      console.error(
        "Request failed:",
        error instanceof Error ? error.message : "unknown",
      );
      return res
        .status(500)
        .json({ error: "服务器暂时无法处理请求，请稍后重试" });
    },
  );
  return app;
}
