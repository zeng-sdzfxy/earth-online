import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID, scryptSync, createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createIdentity } from "../server/identity/service.ts";
const input = {
  nickname: "Identity test",
  password: "identity-test-password",
  timezone: "Asia/Shanghai",
  attributes: { learning: 0 },
};
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
function fixture(register = true) {
  mkdirSync("artifacts/identity-tests", { recursive: true });
  const path = `artifacts/identity-tests/${randomUUID()}.sqlite`;
  let now = new Date("2026-10-23T04:00:00Z");
  const clock = () => now,
    store = createStore(path, clock),
    db = new DatabaseSync(path);
  const user = register ? store.createUser(input) : undefined;
  const identity = createIdentity(db, {
    clock,
    transaction: <T>(fn: () => T): T => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const value = fn();
        db.exec("COMMIT");
        return value;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    initialize: () => {
      throw new Error("No registration in read-only adapter");
    },
  });
  return {
    path,
    clock,
    store,
    db,
    user,
    identity,
    set: (v: string) => {
      now = new Date(v);
    },
    close: () => {
      db.close();
      store.close();
    },
  };
}
test("single-user registration returns safe fields and initializes only real attributes and default rewards", () => {
  const f = fixture(false);
  try {
    assert.equal(f.store.initialized(), false);
    assert.equal(f.store.authenticate(input.password), null);
    const user = f.store.createUser(input);
    assert.equal(f.store.initialized(), true);
    assert.deepEqual(Object.keys(user), [
      "id",
      "nickname",
      "timezone",
      "created_at",
    ]);
    assert.deepEqual(f.store.getUser(user.id), user);
    assert.throws(() => f.store.getUser("missing"), status(401));
    const before = f.store.exportData(user.id);
    assert.equal(before.tables.observations.length, 1);
    assert.equal(before.tables.reward_items.length, 3);
    assert.equal(before.tables.tasks.length, 0);
    assert.equal(before.tables.ledger.length, 0);
    assert.throws(() => f.store.createUser(input), status(409));
    assert.deepEqual(f.store.exportData(user.id), before);
  } finally {
    f.close();
  }
});
test("invalid internal registration inputs reject without creating an account", () => {
  const f = fixture(false);
  try {
    for (const bad of [
      { ...input, nickname: " " },
      { ...input, nickname: "x".repeat(25) },
      { ...input, password: "short" },
      { ...input, password: "x".repeat(129) },
      { ...input, timezone: "Not/AZone" },
    ]) {
      assert.throws(() => f.store.createUser(bad), status(400));
      assert.equal(f.store.initialized(), false);
    }
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM users").get()!.n, 0);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM reward_items").get()!.n,
      0,
    );
  } finally {
    f.close();
  }
});
test("registration callback failure rolls back account, observations and partially seeded rewards", () => {
  const f = fixture(false);
  try {
    f.db.exec(
      "CREATE TRIGGER registration_fault BEFORE INSERT ON reward_items WHEN (SELECT COUNT(*) FROM reward_items)=1 BEGIN SELECT RAISE(ABORT,'registration fault'); END",
    );
    assert.throws(() => f.store.createUser(input), /registration fault/);
    assert.equal(f.store.initialized(), false);
    for (const table of ["users", "observations", "reward_items", "sessions"])
      assert.equal(f.db.prepare(`SELECT COUNT(*) n FROM ${table}`).get()!.n, 0);
  } finally {
    f.close();
  }
});
test("authentication accepts legacy password encoding without rewriting it and rejects corrupt records safely", () => {
  const f = fixture();
  try {
    const salt = "0123456789abcdef0123456789abcdef",
      legacyPassword = "old-pass",
      encoded = `${salt}:${scryptSync(legacyPassword, salt, 64).toString("hex")}`;
    f.db
      .prepare("UPDATE users SET password_hash=? WHERE id=?")
      .run(encoded, f.user!.id);
    assert.deepEqual(f.store.authenticate(legacyPassword), f.user);
    assert.equal(f.store.authenticate("wrong"), null);
    assert.equal(
      f.db.prepare("SELECT password_hash FROM users").get()!.password_hash,
      encoded,
    );
    for (const malformed of [
      "test-only",
      "bad:00",
      `${salt}:not-hex`,
      `${salt}:${"ff".repeat(63)}`,
      `${encoded}:extra`,
    ]) {
      f.db
        .prepare("UPDATE users SET password_hash=? WHERE id=?")
        .run(malformed, f.user!.id);
      assert.equal(f.store.authenticate(legacyPassword), null);
    }
    f.db
      .prepare("UPDATE users SET password_hash=? WHERE id=?")
      .run(encoded, f.user!.id);
    f.db.exec("PRAGMA query_only=ON");
    assert.deepEqual(f.identity.authenticate(legacyPassword), f.user);
    assert.equal(
      f.db.prepare("SELECT password_hash FROM users").get()!.password_hash,
      encoded,
    );
  } finally {
    f.close();
  }
});
test("sessions survive reopening, revoke independently and expire at the exact seven-day boundary", () => {
  const f = fixture();
  try {
    const a = f.store.createSession(f.user!.id),
      b = f.store.createSession(f.user!.id);
    assert.notEqual(a, b);
    assert.deepEqual(f.store.sessionUser(a), f.user);
    assert.equal(f.store.sessionUser("invalid"), null);
    assert.throws(() => f.store.createSession("missing"), status(401));
    const before = f.store.exportData(f.user!.id);
    f.store.revokeSession(a);
    f.store.revokeSession(a);
    assert.equal(f.store.sessionUser(a), null);
    assert.deepEqual(f.store.sessionUser(b), f.user);
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(reopened.sessionUser(b), f.user);
      assert.deepEqual(reopened.authenticate(input.password), f.user);
    } finally {
      reopened.close();
    }
    f.set("2026-10-30T03:59:59.999Z");
    assert.deepEqual(f.store.sessionUser(b), f.user);
    f.set("2026-10-30T04:00:00.000Z");
    assert.equal(f.store.sessionUser(b), null);
    assert.deepEqual(f.store.exportData(f.user!.id).tables, before.tables);
    // Existing non-hex token values remain readable if their stored digest matches.
    f.db
      .prepare("INSERT INTO sessions VALUES(?,?,?)")
      .run(
        createHash("sha256").update("legacy-session").digest("hex"),
        f.user!.id,
        "2026-11-01T00:00:00Z",
      );
    assert.deepEqual(f.store.sessionUser("legacy-session"), f.user);
  } finally {
    f.close();
  }
});
test("two preopened stores cannot register a second host or reseed initial records", async () => {
  const f = fixture(false),
    other = createStore(f.path, f.clock);
  try {
    const results = await Promise.allSettled([
      Promise.resolve().then(() => f.store.createUser(input)),
      Promise.resolve().then(() => other.createUser(input)),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const failure = results.find((r) => r.status === "rejected");
    assert.ok(failure?.status === "rejected" && status(409)(failure.reason));
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM users").get()!.n, 1);
    assert.equal(
      f.db.prepare("SELECT COUNT(*) n FROM reward_items").get()!.n,
      3,
    );
  } finally {
    other.close();
    f.close();
  }
});
test("HTTP authentication retains setup token, secure cookies, CSRF and independent logout", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture(false);
  const app = createApp(f.store, {
    production: true,
    publicOrigin: "https://identity.test",
    setupToken: "identity-bootstrap-token",
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const post = (
    path: string,
    body: unknown,
    headers: Record<string, string> = {},
  ) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await post("/auth/setup", input)).status, 403);
    const setup = await post("/auth/setup", {
      ...input,
      setupToken: "identity-bootstrap-token",
    });
    assert.equal(setup.status, 201);
    const header = setup.headers.get("set-cookie")!;
    for (const flag of [
      /HttpOnly/,
      /Secure/,
      /SameSite=Strict/,
      /Max-Age=604800/,
    ])
      assert.match(header, flag);
    const initialCookie = header.split(";")[0],
      user = (await setup.json()).user;
    assert.equal(
      (
        await post("/auth/setup", {
          ...input,
          setupToken: "identity-bootstrap-token",
        })
      ).status,
      409,
    );
    assert.equal(
      (await post("/auth/login", { password: "wrong" })).status,
      401,
    );
    assert.equal(
      (
        await post(
          "/auth/login",
          { password: input.password },
          { Origin: "https://foreign.invalid" },
        )
      ).status,
      403,
    );
    const login = await post("/auth/login", { password: input.password });
    assert.equal(login.status, 200);
    const secondCookie = login.headers.get("set-cookie")!.split(";")[0];
    assert.deepEqual(
      (
        await (
          await fetch(base + "/auth/status", {
            headers: { Cookie: initialCookie },
          })
        ).json()
      ).user,
      user,
    );
    assert.equal(
      (await post("/auth/logout", {}, { Cookie: initialCookie })).status,
      200,
    );
    assert.equal(
      (await fetch(base + "/dashboard", { headers: { Cookie: initialCookie } }))
        .status,
      401,
    );
    assert.equal(
      (await fetch(base + "/dashboard", { headers: { Cookie: secondCookie } }))
        .status,
      200,
    );
    assert.ok(!JSON.stringify(user).includes("password_hash"));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
test("HTTP login rate limiting still rejects attempt twenty-one", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    for (let i = 1; i <= 21; i++) {
      const response: Response = await fetch(
        `http://127.0.0.1:${address.port}/api/auth/login`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: "wrong" }),
        },
      );
      assert.equal(response.status, i <= 20 ? 401 : 429);
    }
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
