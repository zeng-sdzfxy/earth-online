import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createStore, DomainError } from "../server/store.ts";
import { createAccountReset } from "../server/account-reset.ts";
import { SystemService } from "../server/system/service.ts";

const password = "Reset-isolated-password";
const status = (n: number) => (e: unknown) =>
  e instanceof DomainError && e.status === n;
function fixture(file = false) {
  let now = Date.parse("2026-10-25T04:00:00Z");
  if (file) mkdirSync("artifacts/account-reset", { recursive: true });
  const path = file
    ? `artifacts/account-reset/${randomUUID()}.sqlite`
    : ":memory:";
  const store = createStore(path, () => new Date(now));
  const user = store.createUser({
    nickname: "重置隔离",
    password,
    timezone: "Asia/Shanghai",
    attributes: { learning: 63 },
  });
  const session = store.createSession(user.id);
  const second = store.createSession(user.id);
  const reset = createAccountReset(store, () => now);
  return {
    store,
    user,
    session,
    second,
    reset,
    path,
    advance: (ms: number) => {
      now += ms;
    },
  };
}
test("reset preparation is read-only and confirmed reset clears all old data and sessions, then permits fresh registration", () => {
  const f = fixture();
  try {
    const task = f.store.createTask(f.user.id, {
      title: "旧任务",
      type: "side",
      difficulty: "normal",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, task.id);
    f.store.system.message(f.user.id, "user", "旧对话");
    f.store.memories.add(f.user.id, {
      content: "旧记忆",
      kind: "manual",
      sensitive: false,
    });
    f.store.expenses.create(f.user.id, {
      requestKey: randomUUID(),
      amountFen: 1000,
      description: "旧消费",
      localDate: "2026-10-25",
    });
    const before = f.store.exportData(f.user.id);
    const p = f.reset.prepare(f.session, {
      password,
      confirmation: "重新觉醒",
    });
    assert.equal(
      p.expiresAt,
      new Date(Date.parse("2026-10-25T04:00:00Z") + 60_000).toISOString(),
    );
    assert.deepEqual(f.store.exportData(f.user.id), before);
    assert.deepEqual(
      f.reset.commit(f.session, { token: p.token, confirmation: "重新觉醒" }),
      { ok: true },
    );
    assert.equal(f.store.initialized(), false);
    assert.equal(f.store.authenticate(password), null);
    assert.equal(f.store.sessionUser(f.session), null);
    assert.equal(f.store.sessionUser(f.second), null);
    assert.throws(() => f.store.getUser(f.user.id), status(401));
    assert.throws(
      () =>
        f.reset.commit(f.session, { token: p.token, confirmation: "重新觉醒" }),
      status(401),
    );
    const fresh = f.store.registerAccount({
      nickname: "新宿主",
      password,
      timezone: "Asia/Shanghai",
      attributes: {},
    });
    assert.notEqual(fresh.user.id, f.user.id);
    const d = f.store.dashboard(fresh.user.id);
    assert.equal(d.stats.level, 1);
    assert.equal(d.stats.exp, 0);
    assert.equal(d.stats.coins, 0);
    assert.equal(d.tasks.length, 0);
    assert.equal(f.store.memories.list(fresh.user.id).length, 0);
    assert.equal(f.store.system.profile(fresh.user.id).talent, null);
  } finally {
    f.store.close();
  }
});
test("reset requires exact phrase, valid existing password and authenticated live session; guessing is rate limited", () => {
  const f = fixture();
  try {
    assert.throws(
      () => f.reset.prepare("", { password, confirmation: "重新觉醒" }),
      status(401),
    );
    assert.throws(() =>
      f.reset.prepare(f.session, { password, confirmation: "确认" }),
    );
    for (let i = 0; i < 5; i++)
      assert.throws(
        () =>
          f.reset.prepare(f.session, {
            password: "wrong",
            confirmation: "重新觉醒",
          }),
        status(401),
      );
    assert.throws(
      () => f.reset.prepare(f.session, { password, confirmation: "重新觉醒" }),
      status(429),
    );
    assert.equal(f.store.initialized(), true);
    f.advance(15 * 60_000 + 1);
    assert.ok(
      f.reset.prepare(f.session, { password, confirmation: "重新觉醒" }).token,
    );
  } finally {
    f.store.close();
  }
});
test("confirmation tokens expire, are session bound, replace prior requests and cannot be reused after logout", () => {
  const f = fixture();
  try {
    const a = f.reset.prepare(f.session, {
      password,
      confirmation: "重新觉醒",
    });
    assert.throws(
      () =>
        f.reset.commit(f.second, { token: a.token, confirmation: "重新觉醒" }),
      status(409),
    );
    const b = f.reset.prepare(f.session, {
      password,
      confirmation: "重新觉醒",
    });
    assert.throws(
      () =>
        f.reset.commit(f.session, { token: a.token, confirmation: "重新觉醒" }),
      status(409),
    );
    f.advance(60_000);
    assert.throws(
      () =>
        f.reset.commit(f.session, { token: b.token, confirmation: "重新觉醒" }),
      status(409),
    );
    const c = f.reset.prepare(f.session, {
      password,
      confirmation: "重新觉醒",
    });
    f.store.revokeSession(f.session);
    assert.throws(
      () =>
        f.reset.commit(f.session, { token: c.token, confirmation: "重新觉醒" }),
      status(401),
    );
    assert.equal(f.store.initialized(), true);
  } finally {
    f.store.close();
  }
});
test("reset transaction rolls back all child rows and sessions if final account deletion fails", () => {
  const f = fixture(true);
  const db = new DatabaseSync(f.path);
  try {
    const task = f.store.createTask(f.user.id, {
      title: "不能丢的任务",
      type: "side",
      difficulty: "normal",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, task.id);
    f.store.system.message(f.user.id, "user", "不能丢的历史");
    const before = f.store.exportData(f.user.id);
    db.exec(
      "CREATE TRIGGER reset_failure BEFORE DELETE ON users BEGIN SELECT RAISE(ABORT,'synthetic reset failure'); END",
    );
    const p = f.reset.prepare(f.session, {
      password,
      confirmation: "重新觉醒",
    });
    assert.throws(
      () =>
        f.reset.commit(f.session, { token: p.token, confirmation: "重新觉醒" }),
      /synthetic reset failure/,
    );
    assert.deepEqual(f.store.exportData(f.user.id), before);
    assert.equal(f.store.sessionUser(f.session)?.id, f.user.id);
    assert.equal(f.store.sessionUser(f.second)?.id, f.user.id);
    assert.equal(
      db.prepare("PRAGMA integrity_check").get()?.integrity_check,
      "ok",
    );
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally {
    db.close();
    f.store.close();
  }
});
test("in-flight real system chat cannot recreate old messages or memory after reset and new registration", async () => {
  const f = fixture();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const provider = {
    status: () => ({
      configured: true,
      model: "mock",
      region: "test",
      source: "test",
    }),
    json: async () => ({ candidates: [] }),
    chat: async () => {
      await gate;
      return "不得复活的回复";
    },
  };
  try {
    const service = new SystemService(f.store, provider);
    const pending = service.command(f.user.id, "你好，旧宿主的问题");
    const assertion = assert.rejects(pending);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const p = f.reset.prepare(f.session, {
      password,
      confirmation: "重新觉醒",
    });
    f.reset.commit(f.session, { token: p.token, confirmation: "重新觉醒" });
    const fresh = f.store.registerAccount({
      nickname: "新宿主",
      password,
      timezone: "Asia/Shanghai",
      attributes: {},
    });
    release();
    await assertion;
    assert.ok(
      !JSON.stringify(f.store.exportData(fresh.user.id)).includes("不得复活"),
    );
    assert.ok(
      !JSON.stringify(f.store.exportData(fresh.user.id)).includes(
        "旧宿主的问题",
      ),
    );
  } finally {
    release();
    f.store.close();
  }
});
