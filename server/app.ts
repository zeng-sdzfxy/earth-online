import express from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ATTRIBUTES } from "./domain/rules.ts";
import { DomainError } from "./domain/error.ts";
import type { Store } from "./store.ts";
import type { FeatureKey } from "../src/system/contracts.ts";
import { BailianClient, type AIProvider } from "./system/bailian.ts";
import {
  SystemService,
  interviewSchema,
  interviewDraftSchema,
} from "./system/service.ts";

const text = z
  .string()
  .trim()
  .min(1, "请输入内容")
  .max(160, "内容不能超过 160 字");
const attributes = z
  .record(z.string(), z.number().int().min(0).max(100))
  .refine(
    (values) =>
      Object.keys(values).every((key) => ATTRIBUTES.some((a) => a.key === key)),
    "未知属性",
  );
const timezone = z
  .string()
  .max(80)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "无效时区");
const setup = z.object({
  nickname: text.max(24),
  password: z.string().min(10, "密码至少 10 位").max(128),
  timezone,
  attributes: attributes.default({}),
  setupToken: z.string().max(200).optional(),
});
const task = z.object({
  title: text,
  type: z.enum(["main", "side", "daily"]),
  difficulty: z.enum(["easy", "normal", "hard"]),
  attribute: z
    .string()
    .refine((key) => ATTRIBUTES.some((a) => a.key === key), "请选择成长方向"),
  goalId: z.string().uuid().optional(),
});
const goal = z.object({
  title: text,
  description: z.string().trim().max(2000).default(""),
  targetDate: z
    .string()
    .refine(
      (value) =>
        !value ||
        (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(Date.parse(value)) &&
          new Date(value).toISOString().slice(0, 10) === value),
      "无效目标日期",
    )
    .default(""),
});
function tokenFrom(request: express.Request) {
  return (
    request.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("earth_session="))
      ?.slice(14) ?? ""
  );
}
export function createApp(
  store: Store,
  options: {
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
  const cookie = {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: !!options.production,
    path: "/",
    maxAge: 7 * 86400000,
  };
  app.get("/api/health", (_req, res) =>
    res.json({
      status: "ok",
      version: "0.1.0",
      systemReady: provider.status().configured,
    }),
  );
  app.get("/api/auth/status", (req, res) =>
    res.json({
      initialized: store.initialized(),
      user: store.sessionUser(tokenFrom(req)),
      requiresSetupToken: !!options.setupToken,
    }),
  );
  app.post("/api/auth/setup", (req, res) => {
    const input = setup.parse(req.body);
    if (options.setupToken) {
      const actual = Buffer.from(input.setupToken ?? ""),
        expected = Buffer.from(options.setupToken);
      if (
        actual.length !== expected.length ||
        !timingSafeEqual(actual, expected)
      )
        throw new DomainError("初始化口令错误", 403);
    }
    const user = store.createUser(input);
    system.welcome(user.id, user.nickname);
    res
      .cookie("earth_session", store.createSession(user.id), cookie)
      .status(201)
      .json({ user });
  });
  app.post("/api/auth/login", (req, res) => {
    const { password } = z
      .object({ password: z.string().min(1).max(128) })
      .parse(req.body);
    const user = store.authenticate(password);
    if (!user) throw new DomainError("密码不正确", 401);
    res
      .cookie("earth_session", store.createSession(user.id), cookie)
      .json({ user });
  });
  app.post("/api/auth/logout", (req, res) => {
    store.revokeSession(tokenFrom(req));
    res.clearCookie("earth_session", cookie).json({ ok: true });
  });
  app.use("/api", (req, res, next) => {
    const user = store.sessionUser(tokenFrom(req));
    if (!user) return next(new DomainError("请先登录", 401));
    res.locals.userId = user.id;
    next();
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
  app.get("/api/system/state", (_req, res) =>
    res.json(system.state(res.locals.userId)),
  );
  app.post("/api/system/quests", async (_req, res) =>
    res.json(await system.publish(res.locals.userId)),
  );
  app.post("/api/system/quests/adjust", async (req, res) => {
    const input = z
      .object({ reason: z.string().trim().min(2).max(1000) })
      .parse(req.body);
    res.json(await system.publish(res.locals.userId, input.reason));
  });
  app.post("/api/system/command/stream", async (req, res) => {
    const { text } = z
      .object({ text: z.string().trim().min(1).max(2000) })
      .parse(req.body);
    const controller = new AbortController();
    const close = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on("close", close);
    res.status(200).set({
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const send = (event: unknown) => {
      if (!res.destroyed) res.write(JSON.stringify(event) + "\n");
    };
    const heartbeat = setInterval(() => send({ type: "ping" }), 15000);
    try {
      send({ type: "ready" });
      await system.command(
        res.locals.userId,
        text,
        (delta) => send({ type: "delta", text: delta }),
        controller.signal,
      );
      send({ type: "done" });
    } catch (error) {
      if (!controller.signal.aborted)
        send({
          type: "error",
          error:
            error instanceof DomainError
              ? error.message
              : "回复连接中断，已显示内容可能不完整，请重试。",
        });
    } finally {
      clearInterval(heartbeat);
      res.off("close", close);
      res.end();
    }
  });
  app.post("/api/system/command", async (req, res) => {
    const input = z
      .object({ text: z.string().trim().min(1).max(2000) })
      .parse(req.body);
    res.json(await system.command(res.locals.userId, input.text));
  });
  app.post("/api/system/interview/draft", (req, res) => {
    system.saveDraft(res.locals.userId, interviewDraftSchema.parse(req.body));
    res.json({ ok: true });
  });
  app.post("/api/system/interview", async (req, res) =>
    res.json(
      await system.assess(res.locals.userId, interviewSchema.parse(req.body)),
    ),
  );
  app.post("/api/system/interview/reassess", async (req, res) =>
    res.json(
      await system.assess(
        res.locals.userId,
        interviewSchema.parse(req.body),
        true,
      ),
    ),
  );
  app.post("/api/system/awaken", (_req, res) =>
    res.json(system.awaken(res.locals.userId)),
  );
  app.post("/api/system/talent/challenge", (_req, res) =>
    res.json(system.startTalentChallenge(res.locals.userId)),
  );
  app.post("/api/system/talent/challenge/record", (req, res) => {
    const input = z
      .object({
        challengeId: z.string().uuid(),
        proof: z.string().trim().min(20).max(1500),
      })
      .parse(req.body);
    res.json(
      system.recordTalentStep(
        res.locals.userId,
        input.challengeId,
        input.proof,
      ),
    );
  });
  app.post("/api/system/route/approve", (req, res) => {
    const input = z
      .object({ proposalId: z.string().max(80).default("initial") })
      .parse(req.body);
    res.json(system.approveRoute(res.locals.userId, input.proposalId));
  });
  app.post("/api/system/route/review", async (req, res) => {
    const input = z
      .object({ reason: z.string().trim().min(2).max(1000) })
      .parse(req.body);
    res.json(await system.reviewRoute(res.locals.userId, input.reason));
  });
  app.post("/api/system/route/reject", (req, res) => {
    const input = z.object({ proposalId: z.string().max(80) }).parse(req.body);
    system.rejectRoute(res.locals.userId, input.proposalId);
    res.json({ ok: true });
  });
  app.get("/api/dashboard", (_req, res) => {
    const result = store.dashboard(res.locals.userId);
    if (!result.features.rewards.unlocked) {
      result.rewards = [];
      result.redemptions = [];
    }
    if (!result.features.skills.unlocked) result.skills = [];
    if (!result.features.achievements.unlocked) result.achievements = [];
    if (!result.features.growth.unlocked)
      result.attributes = result.attributes.map((a) => ({
        ...a,
        previous: null,
      }));
    if (!result.features.reports.unlocked) result.activity = [];
    res.json(result);
  });
  app.post("/api/goals", (req, _res) => {
    goal.parse(req.body);
    throw new DomainError("主线由系统提出，等待宿主确认", 403);
  });
  app.post("/api/goals/:id/finish", (req, res) => {
    store.finishGoal(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/tasks", (req, _res) => {
    task.parse(req.body);
    throw new DomainError("任务由系统发布，请向系统请求今日任务", 403);
  });
  app.post("/api/tasks/:id/complete", (req, res) => {
    store.completeTask(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/tasks/:id/undo", (req, res) => {
    store.undoTask(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/tasks/:id/archive", (req, res) => {
    store.archiveTask(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/attributes", (req, res) => {
    store.assess(res.locals.userId, attributes.parse(req.body));
    res.json({ ok: true });
  });
  app.post("/api/rewards", (req, res) =>
    res
      .status(201)
      .json(
        store.createReward(
          res.locals.userId,
          z
            .object({ title: text, cost: z.number().int().min(1).max(100000) })
            .parse(req.body),
        ),
      ),
  );
  app.post("/api/rewards/:id/redeem", (req, res) => {
    const { requestKey } = z
      .object({ requestKey: z.string().uuid() })
      .parse(req.body);
    store.redeem(res.locals.userId, String(req.params.id), requestKey);
    res.json({ ok: true });
  });
  app.post("/api/skills/:key", (req, res) => {
    const { level } = z
      .object({ level: z.number().int().min(0).max(5) })
      .parse(req.body);
    store.updateSkill(res.locals.userId, String(req.params.key), level);
    res.json({ ok: true });
  });
  app.post("/api/feedback", (req, res) => {
    const input = z
      .object({
        type: z.enum(["suggestion", "bug"]),
        content: z.string().trim().min(3).max(2000),
      })
      .parse(req.body);
    store.feedback(res.locals.userId, input.type, input.content);
    res.status(201).json({ ok: true });
  });
  app.get("/api/export", (_req, res) => {
    res
      .attachment("earth-online-export.json")
      .json(store.exportData(res.locals.userId));
  });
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
