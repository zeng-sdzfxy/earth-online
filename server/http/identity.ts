import express from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { Store } from "../store.ts";
import { setup, tokenFrom } from "./contracts.ts";

export function registerIdentityRoutes(
  app: express.Express,
  store: Pick<
    Store,
    | "initialized"
    | "sessionUser"
    | "registerAccount"
    | "authenticate"
    | "createSession"
    | "revokeSession"
  >,
  options: { production?: boolean; setupToken?: string },
) {
  const cookie = {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: !!options.production,
    path: "/",
    maxAge: 7 * 86400000,
  };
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
    const { user, token } = store.registerAccount(input);
    res.cookie("earth_session", token, cookie).status(201).json({ user });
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
}
