import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.ts";
import { createStore } from "../server/store.ts";

test("expense HTTP routes authenticate, validate, and expose idempotent create/edit/delete flows", async () => {
  const store = createStore(":memory:", () => new Date("2026-11-09T02:00:00Z"));
  const user = store.createUser({
    nickname: "HTTP记账测试",
    password: "http-expense-test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const token = store.createSession(user.id);
  let aiCalls = 0;
  const app = createApp(store, {
    aiProvider: {
      status: () => ({
        configured: true,
        region: "beijing",
        model: "test",
        source: "test",
      }),
      json: async () => {
        aiCalls++;
        return { categoryKey: "other" };
      },
      chat: async () => "",
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api/expenses`;
  const request = (path: string, method = "GET", body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        Cookie: `earth_session=${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  try {
    assert.equal((await fetch(`${base}?month=2026-11`)).status, 401);
    assert.equal((await request("?month=bad")).status, 400);
    const createdResponse = await request("", "POST", {
      requestKey: randomUUID(),
      amountFen: 3550,
      description: "一家新开的店",
      localDate: "2026-11-09",
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.equal(created.categoryKey, null);
    assert.equal(
      (
        await request("", "POST", {
          requestKey: randomUUID(),
          amountFen: 0,
          description: "无效",
          localDate: "2026-11-09",
        })
      ).status,
      400,
    );

    assert.equal(
      (
        await request(`/${created.id}/classify`, "POST", {
          consent: false,
          expectedRevision: 1,
        })
      ).status,
      403,
    );
    assert.equal(aiCalls, 0);
    const edit = await request(`/${created.id}`, "PATCH", {
      expectedRevision: 1,
      amountFen: 3650,
      categoryKey: "education",
    });
    assert.equal(edit.status, 200);
    assert.equal(
      (await (await request("?month=2026-11")).json()).summary.totalFen,
      3650,
    );
    assert.equal(
      (await request(`/${created.id}`, "DELETE", { expectedRevision: 2 }))
        .status,
      200,
    );
    assert.equal(
      (await (await request("?month=2026-11")).json()).summary.totalFen,
      0,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    store.close();
  }
});
