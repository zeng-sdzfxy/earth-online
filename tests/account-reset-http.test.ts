import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { z } from "zod";
import { createStore, DomainError } from "../server/store.ts";
import { registerAccountResetRoutes } from "../server/http/account-reset.ts";

test("reset HTTP rejects unauthenticated/CSRF/query/extra fields and only final live-session confirmation clears account", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "HTTP隔离",
    password: "Reset-http-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const session = store.createSession(user.id);
  const app = express();
  app.use(express.json());
  registerAccountResetRoutes(app, store);
  app.use(
    (
      e: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      res
        .status(
          e instanceof DomainError
            ? e.status
            : e instanceof z.ZodError
              ? 400
              : 500,
        )
        .json({ error: e instanceof Error ? e.message : "error" });
    },
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  const post = (
    path: string,
    body: unknown,
    extra: Record<string, string> = {},
    authenticated = true,
  ) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authenticated ? { Cookie: `earth_session=${session}` } : {}),
        ...extra,
      },
      body: JSON.stringify(body),
    });
  const prepare = { password: "Reset-http-password", confirmation: "重新觉醒" };
  try {
    assert.equal(
      (await post("/api/account/reset/prepare", prepare, {}, false)).status,
      401,
    );
    assert.equal(
      (
        await post("/api/account/reset/prepare", prepare, {
          Origin: "https://evil.example",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await post("/api/account/reset/prepare", prepare, {
          "Sec-Fetch-Site": "cross-site",
        })
      ).status,
      403,
    );
    assert.equal(
      (await post("/api/account/reset/prepare?userId=forged", prepare)).status,
      400,
    );
    assert.equal(
      (
        await post("/api/account/reset/prepare", {
          ...prepare,
          userId: "forged",
        })
      ).status,
      400,
    );
    const p = await post("/api/account/reset/prepare", prepare, {
      Origin: base,
    });
    assert.equal(p.status, 200);
    assert.equal(p.headers.get("cache-control"), "no-store");
    const value = await p.json();
    assert.ok(value.token);
    assert.equal(store.initialized(), true);
    assert.equal(
      (
        await post("/api/account/reset/commit", {
          token: value.token,
          confirmation: "取消",
        })
      ).status,
      400,
    );
    assert.equal(store.initialized(), true);
    const result = await post("/api/account/reset/commit", {
      token: value.token,
      confirmation: "重新觉醒",
    });
    assert.equal(result.status, 200);
    assert.match(result.headers.get("set-cookie") ?? "", /earth_session=;/);
    assert.equal(store.initialized(), false);
    assert.equal(
      (
        await post("/api/account/reset/commit", {
          token: value.token,
          confirmation: "重新觉醒",
        })
      ).status,
      401,
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
    store.close();
  }
});
