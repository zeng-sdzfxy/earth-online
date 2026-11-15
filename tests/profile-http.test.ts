import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import sharp from "sharp";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
test("profile HTTP protects identity, CSRF, avatar access and optimistic writes", async () => {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "个人",
    password: "profile-http-test",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const token = store.createSession(user.id);
  const server = createApp(store).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const headers = {
    cookie: `earth_session=${token}`,
    "Content-Type": "application/json",
  };
  try {
    assert.equal((await fetch(base + "/api/profile")).status, 401);
    assert.equal((await fetch(base + "/api/profile/avatar")).status, 401);
    assert.equal(
      (
        await fetch(base + "/api/profile", {
          method: "PATCH",
          headers: { ...headers, Origin: "https://foreign.example" },
          body: JSON.stringify({ revision: 0, nickname: "x", bio: "" }),
        })
      ).status,
      403,
    );
    const saved = await fetch(base + "/api/profile", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ revision: 0, nickname: "已保存", bio: "简介" }),
    });
    assert.equal(saved.status, 200);
    assert.equal(
      (
        await fetch(base + "/api/profile", {
          method: "PATCH",
          headers,
          body: JSON.stringify({ revision: 0, nickname: "覆盖", bio: "" }),
        })
      ).status,
      409,
    );
    const image = await sharp({
      create: { width: 40, height: 60, channels: 3, background: "gold" },
    })
      .png()
      .toBuffer();
    const avatar = await fetch(base + "/api/profile/avatar", {
      method: "PUT",
      headers,
      body: JSON.stringify({
        revision: 1,
        mime: "image/png",
        data: image.toString("base64"),
      }),
    });
    assert.equal(avatar.status, 200);
    const result = await fetch(base + "/api/profile/avatar", { headers });
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(result.headers.get("content-type"), "image/webp");
    assert.ok((await result.arrayBuffer()).byteLength > 0);
    store.revokeSession(token);
    assert.equal(
      (await fetch(base + "/api/profile/avatar", { headers })).status,
      401,
    );
  } finally {
    server.close();
    await once(server, "close");
    store.close();
  }
});
