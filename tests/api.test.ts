import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.ts";
import { createStore } from "../server/store.ts";

test("HTTP authentication, validation, CSRF, export privacy and logout", async () => {
  const store = createStore(":memory:");
  const app = createApp(store, { setupToken: "local-test-bootstrap" });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  let cookie = "";
  const request = (
    path: string,
    body?: unknown,
    extra: Record<string, string> = {},
  ) =>
    fetch(`${base}/api${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Cookie: cookie, ...extra },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  try {
    assert.equal((await request("/dashboard")).status, 401);
    const data = {
      nickname: "测试者",
      password: "long-test-password",
      timezone: "Asia/Shanghai",
      attributes: {},
    };
    assert.equal((await request("/auth/setup", data)).status, 403);
    const setup = await request("/auth/setup", {
      ...data,
      setupToken: "local-test-bootstrap",
    });
    assert.equal(setup.status, 201);
    assert.match(setup.headers.get("set-cookie")!, /HttpOnly/);
    cookie = setup.headers.get("set-cookie")!.split(";")[0];
    assert.equal((await request("/dashboard")).status, 200);
    assert.equal(
      (await request("/rewards", { title: "封印奖励", cost: 1 })).status,
      403,
    );
    assert.equal((await request("/skills/computer", { level: 1 })).status, 403);
    const sealed = await (await request("/dashboard")).json();
    assert.equal(sealed.features.rewards.requiredLevel, 5);
    assert.equal(sealed.features.rewards.unlocked, false);
    assert.deepEqual(sealed.rewards, []);
    assert.equal((await request("/tasks", { title: "x" })).status, 400);
    assert.equal(
      (
        await request(
          "/goals",
          { title: "x" },
          { Origin: "https://evil.example" },
        )
      ).status,
      403,
    );
    const exported = await (await request("/export")).text();
    assert.ok(!exported.includes("password_hash"));
    assert.ok(!exported.includes("token_hash"));
    assert.equal((await request("/auth/logout", {})).status, 200);
    assert.equal((await request("/dashboard")).status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
  }
});
