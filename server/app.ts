import { registerInterestsRoutes } from "./http/interests.ts";
import { registerPersonalityRoutes } from "./http/personality.ts";
import { registerMetricRoutes } from "./http/metrics.ts";
import { registerResearchRoutes } from "./http/research.ts";
import { registerExpenseRoutes } from "./http/expenses.ts";
import { registerProfileRoutes } from "./http/profile.ts";
import type { ReleaseReader } from "./research/public-releases.ts";
import {
  hiddenCheckInput,
  hiddenPreferencesInput,
} from "./hidden-careers/service.ts";
import { careerInput } from "./careers/service.ts";
import { ToolService, toolCatalog } from "./tool-auth/service.ts";
import { WeaknessService } from "./weakness/service.ts";
import { GrowthReportService } from "./growth-report/service.ts";
import { registerAccountResetRoutes } from "./http/account-reset.ts";
import {
  preferenceInput,
  archiveInput,
  deleteArchivesInput,
} from "./conversation/service.ts";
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
    researchReader?: ReleaseReader;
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
  app.locals.runDaily = async () => {
    for (const user of store.system.users()) store.personal.tick(user.id);
    await system.runDaily();
  };
  const publishWeek = async (id: string) => {
    const state = store.actions.read(id);
    if (!state.preferences?.enabled)
      throw new DomainError("请在任务日志设置每周可投入分钟并启用周任务");
    if (!store.personal.allowed(id))
      throw new DomainError("今天休息或已暂停，不发布新周任务");
    const p = await store.actions.generate(
      id,
      { kind: "week", requestKey: crypto.randomUUID() },
      provider,
    );
    if (p.status === "pending") store.actions.decide(id, p.id, true);
    return store.actions.read(id).tasks;
  };
  app.locals.runWeekly = async () => {
    for (const u of store.system.users()) {
      store.personal.tick(u.id);
      const s = store.actions.read(u.id);
      if (
        s.preferences?.enabled &&
        store.personal.allowed(u.id) &&
        !s.tasks.length
      ) {
        const latest = s.proposals.find(
          (p) => p.kind === "week" && p.snapshot.week?.start === s.week.start,
        );
        if (
          latest?.status === "failed" &&
          Date.now() - Date.parse(latest.created_at) < 15 * 60_000
        )
          continue;
        if (
          s.proposals.filter(
            (p) =>
              p.kind === "week" &&
              p.snapshot.week?.start === s.week.start &&
              p.status === "failed",
          ).length >= 3
        )
          continue;
        try {
          await publishWeek(u.id);
        } catch {
          /* Keep the durable failure record, no forged publication. */
        }
      }
    }
  };
  app.locals.runResearch = () =>
    store.researchMonitor.tick(options.researchReader);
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
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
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
  app.use(
    "/api/bug-tickets",
    (req, res, next) => {
      if (!store.sessionUser(tokenFrom(req)))
        return next(new DomainError("请先登录", 401));
      next();
    },
    express.json({ limit: "1mb" }),
  );
  app.use(
    "/api/profile/avatar",
    (req, _res, next) => {
      if (!store.sessionUser(tokenFrom(req)))
        return next(new DomainError("请先登录", 401));
      next();
    },
    express.json({ limit: "12mb" }),
  );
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
  // Retired feature URLs must not fall through to authentication or the SPA.
  app.use((req, res, next) => {
    const path = req.path;
    if (
      /^\/api\/(pet|companion|speech)(\/|$)/.test(path) ||
      /^\/pet-(connect|connected|chat-connect|chat-connected|speech-connect|speech-connected|connect\.js|connect\.css)$/.test(
        path,
      ) ||
      /^\/(desktop\/pet|src\/companion)(\/|$)/.test(path)
    ) {
      res.setHeader("Cache-Control", "no-store");
      res.status(410).json({ error: "该功能已移除，后续重新开发。" });
      return;
    }
    next();
  });
  app.use("/api", (req, res, next) => {
    const user = store.sessionUser(tokenFrom(req));
    if (!user) return next(new DomainError("请先登录", 401));
    res.locals.userId = user.id;
    next();
  });
  app.get("/api/actions", (_req, res) =>
    res.json({
      ...store.actions.read(res.locals.userId),
      model: provider.status(),
    }),
  );
  app.post("/api/actions/preferences", (req, res) =>
    res.json(store.actions.preferences(res.locals.userId, req.body)),
  );
  app.post("/api/actions/generate", async (req, res) =>
    res.json(
      await store.actions.generate(res.locals.userId, req.body, provider),
    ),
  );
  app.post("/api/actions/:id/decide", (req, res) => {
    const p = z
      .object({ accept: z.boolean(), growth: z.unknown().optional() })
      .strict()
      .parse(req.body);
    res.json(
      store.actions.decide(
        res.locals.userId,
        String(req.params.id),
        p.accept,
        p.growth,
      ),
    );
  });
  app.get("/api/tasks/:id/growth", (req, res) =>
    res.json(store.growth.read(res.locals.userId, String(req.params.id))),
  );
  app.post("/api/tasks/:id/growth", (req, res) =>
    res.json(
      store.growth.save(res.locals.userId, String(req.params.id), req.body),
    ),
  );
  app.post("/api/actions/publish-week", async (_req, res) =>
    res.json(await publishWeek(res.locals.userId)),
  );
  app.get("/api/personal-schedules", (_req, res) =>
    res.json(store.personal.read(res.locals.userId)),
  );
  app.post("/api/personal-schedules", (req, res) =>
    res.json(store.personal.write(res.locals.userId, req.body)),
  );
  app.post("/api/personal-schedules/sync", (_req, res) => {
    store.personal.tick(res.locals.userId);
    res.json({ ok: true });
  });
  registerAccountResetRoutes(app, store, options);
  registerProfileRoutes(app, store);
  registerMetricRoutes(app, store);
  registerPersonalityRoutes(app, store);
  registerInterestsRoutes(app, store);
  app.get("/api/hidden-tasks", (_req, res) =>
    res.json(store.hiddenTasks.read(res.locals.userId)),
  );
  app.post("/api/hidden-tasks", (req, res) =>
    res.json(store.hiddenTasks.write(res.locals.userId, req.body)),
  );
  app.get("/api/random-events", (_req, res) =>
    res.json(store.randomEvents.read(res.locals.userId)),
  );
  app.post("/api/random-events", (req, res) =>
    res.json(store.randomEvents.write(res.locals.userId, req.body)),
  );
  app.get("/api/calendar-reports/preview", (req, res) =>
    res.json(store.calendarReports.preview(res.locals.userId, req.query)),
  );
  app.get("/api/calendar-reports", (_req, res) =>
    res.json(store.calendarReports.list(res.locals.userId)),
  );
  app.get("/api/calendar-reports/:id", (req, res) =>
    res.json(
      store.calendarReports.detail(res.locals.userId, String(req.params.id)),
    ),
  );
  app.post("/api/calendar-reports", (req, res) =>
    res.json(store.calendarReports.save(res.locals.userId, req.body)),
  );
  app.get("/api/bug-tickets", (_req, res) =>
    res.json(store.bugTickets.list(res.locals.userId)),
  );
  app.get("/api/bug-tickets/:id", (req, res) =>
    res.json(store.bugTickets.detail(res.locals.userId, String(req.params.id))),
  );
  app.get("/api/bug-tickets/:id/attachments/:attachmentId", (req, res) => {
    const file = store.bugTickets.attachment(
      res.locals.userId,
      String(req.params.id),
      String(req.params.attachmentId),
    );
    res.attachment(file.name).type(file.mediaType).send(file.data);
  });
  app.post("/api/bug-tickets", (req, res) =>
    res.json(store.bugTickets.write(res.locals.userId, req.body)),
  );
  registerResearchRoutes(app, store, options.researchReader);
  app.post("/api/conversations/delete", (req, res) =>
    res.json(
      store.conversations.deleteArchives(
        res.locals.userId,
        deleteArchivesInput.parse(req.body),
      ),
    ),
  );
  app.get("/api/ai/usage", (_req, res) => {
    try {
      res.json(provider.usageSummary?.() ?? { available: false });
    } catch {
      res.status(503).json({ error: "费用统计暂不可用，请稍后刷新。" });
    }
  });
  app.get("/api/conversations", (req, res) => {
    const items = store.conversations.archives(
      res.locals.userId,
      req.query.beforeGeneration === undefined
        ? undefined
        : z.coerce
            .number()
            .int()
            .nonnegative()
            .parse(req.query.beforeGeneration),
    );
    res.json({
      preferences: store.conversations.preferences(res.locals.userId),
      archives: items,
      archiveNext:
        items.length === 100 ? Number(items.at(-1)!.generation) : null,
    });
  });
  app.get("/api/conversations/history", (req, res) =>
    res.json(
      store.conversations.history(
        res.locals.userId,
        z.coerce.number().int().min(0).parse(req.query.generation),
        req.query.before === undefined
          ? undefined
          : z.coerce.number().int().positive().parse(req.query.before),
      ),
    ),
  );
  app.post("/api/conversations/personality", (req, res) =>
    res.json(
      store.conversations.change(
        res.locals.userId,
        preferenceInput.parse(req.body),
      ),
    ),
  );
  app.post("/api/conversations/archive", (req, res) =>
    res.json(
      store.conversations.archive(
        res.locals.userId,
        archiveInput.parse(req.body),
      ),
    ),
  );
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
  app.use("/api/careers", requireFeature("careers"));
  app.use("/api/hidden-careers", requireFeature("careers"));
  app.get("/api/hidden-careers", (_req, res) =>
    res.json(store.hiddenCareers.read(res.locals.userId)),
  );
  app.get("/api/hidden-careers/history", (_req, res) =>
    res.json(store.hiddenCareers.history(res.locals.userId)),
  );
  app.post("/api/hidden-careers/check", (req, res) =>
    res.json(
      store.hiddenCareers.check(
        res.locals.userId,
        hiddenCheckInput.parse(req.body),
      ),
    ),
  );
  app.post("/api/hidden-careers/preferences", (req, res) =>
    res.json(
      store.hiddenCareers.preferences(
        res.locals.userId,
        hiddenPreferencesInput.parse(req.body),
      ),
    ),
  );
  app.get("/api/directions", (_req, res) =>
    res.json(store.careers.recommendations.read(res.locals.userId)),
  );
  app.get("/api/directions/:revision", (req, res) =>
    res.json(
      store.careers.recommendations.read(
        res.locals.userId,
        z.coerce
          .number()
          .int()
          .min(1)
          .max(Number.MAX_SAFE_INTEGER)
          .parse(req.params.revision),
      ),
    ),
  );
  app.post("/api/directions", (req, res) =>
    res.json(
      store.careers.recommendations.generate(res.locals.userId, req.body),
    ),
  );
  app.post("/api/directions/decision", (req, res) =>
    res.json(store.careers.recommendations.decide(res.locals.userId, req.body)),
  );
  app.get("/api/careers", (_req, res) =>
    res.json(store.careers.read(res.locals.userId)),
  );
  app.get("/api/careers/history", (_req, res) =>
    res.json(store.careers.history(res.locals.userId)),
  );
  app.post("/api/careers", (req, res) =>
    res.json(
      store.careers.save(res.locals.userId, careerInput.parse(req.body)),
    ),
  );
  app.use("/api/attributes", requireFeature("growth"));
  app.use("/api/decisions", requireFeature("decision"));
  app.use("/api/weaknesses", requireFeature("reports"));
  app.use("/api/growth-reports", requireFeature("reports"));
  const growthReports = new GrowthReportService(store, provider);
  app.get("/api/growth-reports", (_req, res) =>
    res.json({ items: store.growthReports.list(res.locals.userId) }),
  );
  app.get("/api/growth-reports/:id", (req, res) =>
    res.json(store.growthReports.detail(res.locals.userId, req.params.id)),
  );
  app.post("/api/growth-reports", async (req, res) =>
    res.json(await growthReports.generate(res.locals.userId, req.body)),
  );
  const weakness = new WeaknessService(store, provider),
    tools = new ToolService(store, provider, weakness);
  app.use("/api/ai/tools", requireFeature("reports"));
  app.get("/api/ai/tools", (_req, res) =>
    res.json({
      catalog: toolCatalog,
      items: store.toolRequests.list(res.locals.userId),
    }),
  );
  app.get("/api/ai/tools/:id", (req, res) =>
    res.json({
      request: store.toolRequests.detail(res.locals.userId, req.params.id),
      events: store.toolRequests.events(res.locals.userId, req.params.id),
    }),
  );
  app.post("/api/ai/tools/plan", async (req, res) =>
    res.json(await tools.plan(res.locals.userId, req.body)),
  );
  app.post("/api/ai/tools/:id/approve", async (req, res) =>
    res.json(
      await tools.approve(
        res.locals.userId,
        req.params.id,
        z
          .object({ revision: z.number().int().positive() })
          .strict()
          .parse(req.body).revision,
      ),
    ),
  );
  app.post("/api/ai/tools/:id/decide", (req, res) => {
    const input = z
      .object({
        revision: z.number().int().positive(),
        action: z.enum(["reject", "revoke"]),
      })
      .strict()
      .parse(req.body);
    res.json(
      store.toolRequests.decide(
        res.locals.userId,
        req.params.id,
        input.revision,
        input.action,
      ),
    );
  });
  registerWeaknessRoutes(app, store, provider, weakness);
  registerDecisionRoutes(app, store, provider);
  registerSystemRoutes(app, system);
  registerMemoryRoutes(app, store, system);
  registerGrowthRoutes(app, store);
  registerExpenseRoutes(app, store, provider);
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
