import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
function fixture(timezone = "Asia/Shanghai") {
  const dir = `artifacts/p003/unit-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const file = dir + "/test.sqlite",
    now = new Date("2026-10-25T02:00:00Z");
  const store = createStore(file, () => now),
    db = new DatabaseSync(file);
  const user = store.createUser({
    nickname: "任务提醒合成",
    password: "Pet-reminder-test-2026",
    timezone,
    attributes: { learning: 40 },
  });
  const task = (
    title: string,
    type: "daily" | "main" | "side" = "daily",
    day?: string,
  ) => {
    const t = store.createTask(user.id, {
      title,
      type,
      difficulty: "easy",
      attribute: "learning",
    });
    if (day)
      db.prepare(
        "UPDATE tasks SET origin='system',scheduled_date=? WHERE id=?",
      ).run(day, t.id);
    return t;
  };
  return {
    store,
    db,
    user,
    task,
    close() {
      db.close();
      store.close();
    },
  };
}
test("pet task projection reads only today's scheduled or daily unfinished tasks without mutation", () => {
  const f = fixture();
  try {
    const daily = f.task("今日每日"),
      scheduled = f.task("今日安排", "main", "2026-10-25");
    f.task("跨日长期主线", "main");
    f.task("明日安排", "main", "2026-10-26");
    f.task("过期安排", "main", "2026-10-24");
    const done = f.task("已完成");
    f.store.completeTask(f.user.id, done.id);
    const reverted = f.task("撤销后未完成");
    f.store.completeTask(f.user.id, reverted.id);
    f.store.undoTask(f.user.id, reverted.id);
    const archived = f.task("已归档");
    f.store.archiveTask(f.user.id, archived.id);
    f.store.system.message(f.user.id, "user", "private-chat-not-for-pet");
    const before = f.store.exportData(f.user.id),
      result = f.store.petTasks(f.user.id);
    assert.deepEqual(
      result.pending.map((t) => t.id).sort(),
      [daily.id, scheduled.id, reverted.id].sort(),
    );
    assert.deepEqual(Object.keys(result).sort(), [
      "asOf",
      "pending",
      "timezone",
      "today",
    ]);
    assert.deepEqual(Object.keys(result.pending[0]).sort(), ["id", "title"]);
    assert.equal(JSON.stringify(result).includes("private-chat"), false);
    assert.deepEqual(f.store.exportData(f.user.id), before);
  } finally {
    f.close();
  }
});
test("pet daily completions use the account local date", () => {
  const f = fixture("America/Los_Angeles");
  try {
    f.task("当地每日");
    f.task("UTC当天不是当地今天", "main", "2026-10-25");
    assert.equal(f.store.petTasks(f.user.id).today, "2026-10-24");
    assert.deepEqual(
      f.store.petTasks(f.user.id).pending.map((t) => t.title),
      ["当地每日"],
    );
  } finally {
    f.close();
  }
});
test("HTTP task bridge keeps existing identity, rejects scope parameters and foreign origins", async () => {
  const f = fixture();
  const app = createApp(f.store),
    server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("address");
  const base = `http://127.0.0.1:${address.port}`,
    cookie = "earth_session=" + f.store.createSession(f.user.id);
  try {
    f.task("只读提醒");
    assert.equal((await fetch(base + "/api/pet/tasks/today")).status, 401);
    const res = await fetch(base + "/api/pet/tasks/today", {
      headers: { Cookie: cookie },
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control")!, /no-store/);
    assert.equal((await res.json()).pending[0].title, "只读提醒");
    assert.equal(
      (
        await fetch(base + "/api/pet/tasks/today?userId=other", {
          headers: { Cookie: cookie },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(base + "/api/pet/tasks/today", {
          headers: { Cookie: cookie, Origin: "https://foreign.invalid" },
        })
      ).status,
      403,
    );
    const connect = await fetch(base + "/pet-connect");
    assert.equal(connect.status, 200);
    assert.match(await connect.text(), /今日未完成任务/);
    assert.equal((await fetch(base + "/pet-connect.js")).status, 200);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});
