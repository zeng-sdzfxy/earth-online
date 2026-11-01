import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createStore, DomainError } from "../server/store.ts";
import { createAchievements } from "../server/achievements/service.ts";
function fixture() {
  mkdirSync("artifacts/achievement-tests", { recursive: true });
  const path = `artifacts/achievement-tests/${randomUUID()}.sqlite`;
  let now = new Date("2026-10-23T04:00:00Z");
  const clock = () => now;
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Achievement test",
    password: "achievement-test-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 42 },
  });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  const achievements = createAchievements(db, {
    requireUser: store.getUser,
    clock,
  });
  const task = store.createTask(user.id, {
    title: "Daily action",
    type: "daily",
    difficulty: "easy",
    attribute: "learning",
  });
  return {
    path,
    store,
    user,
    db,
    task,
    achievements,
    clock,
    advance: () => {
      now = new Date(now.getTime() + 2 * 86400000);
    },
    close: () => {
      db.close();
      store.close();
    },
  };
}
test("all four achievement boundaries use effective completion counts, not consecutive days", () => {
  const f = fixture();
  const thresholds = [1, 10, 30, 100],
    keys = ["first_step", "steady_ten", "long_game", "hundred"];
  try {
    for (let count = 0; count <= 100; count++) {
      if (count) {
        f.advance();
        f.store.completeTask(f.user.id, f.task.id);
        f.store.completeTask(f.user.id, f.task.id);
      }
      if (![0, 1, 9, 10, 29, 30, 99, 100].includes(count)) continue;
      const state = f.store.dashboard(f.user.id),
        list = f.achievements.list(f.user.id);
      assert.deepEqual(list, state.achievements);
      assert.deepEqual(
        list.filter((a) => a.kind === "count").map((a) => a.key),
        keys,
      );
      assert.deepEqual(
        list.filter((a) => a.kind === "count").map((a) => a.unlocked),
        thresholds.map((n) => count >= n),
      );
      assert.deepEqual(
        list.filter((a) => a.kind === "count").map((a) => a.progress),
        thresholds.map((n) => Math.min(count, n)),
      );
      assert.equal(state.stats.totalCompleted, count);
      assert.equal(state.stats.exp, count * 15);
      assert.equal(state.stats.coins, count * 5);
      assert.ok(state.stats.streak <= 1);
      assert.equal(f.store.exportData(f.user.id).tables.ledger.length, count);
    }
  } finally {
    f.close();
  }
});
test("undo, recompletion, archiving and restart preserve first unlock and never grant achievement currency", () => {
  const f = fixture();
  try {
    f.store.completeTask(f.user.id, f.task.id);
    const unlocks = f.store.exportData(f.user.id).tables.unlocks;
    const first = f.achievements.list(f.user.id)[0];
    f.store.undoTask(f.user.id, f.task.id);
    f.store.undoTask(f.user.id, f.task.id);
    const reversed = f.achievements.list(f.user.id)[0];
    assert.equal(reversed.progress, 0);
    assert.equal(reversed.unlocked, true);
    assert.equal(reversed.unlockedAt, first.unlockedAt);
    f.advance();
    f.store.completeTask(f.user.id, f.task.id);
    f.store.archiveTask(f.user.id, f.task.id);
    const state = f.store.dashboard(f.user.id);
    assert.equal(state.achievements[0].progress, 1);
    assert.equal(state.stats.exp, 15);
    assert.equal(state.stats.coins, 5);
    assert.deepEqual(f.store.exportData(f.user.id).tables.unlocks, unlocks);
    const before = f.store.exportData(f.user.id).tables;
    const reopened = createStore(f.path, f.clock);
    try {
      assert.deepEqual(
        reopened.dashboard(f.user.id).achievements,
        state.achievements,
      );
      assert.deepEqual(reopened.exportData(f.user.id).tables, before);
      assert.equal(
        reopened.authenticate("achievement-test-password")?.id,
        f.user.id,
      );
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("listing is read-only, does not backfill awards and retains unknown legacy honors", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
      )
      .run(
        randomUUID(),
        f.user.id,
        f.task.id,
        "2026-10-22",
        "2026-10-22",
        "2026-10-22T01:00:00Z",
      );
    f.db
      .prepare("INSERT INTO unlocks VALUES(?,?,?)")
      .run(f.user.id, "legacy_honor", "2020-01-01T00:00:00Z");
    const before = f.store.exportData(f.user.id).tables;
    for (let i = 0; i < 2; i++) {
      const list = f.achievements.list(f.user.id);
      assert.equal(list[0].progress, 1);
      assert.equal(list[0].unlocked, false);
      assert.equal(list[0].unlockedAt, null);
      assert.deepEqual(f.store.dashboard(f.user.id).achievements, list);
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    }
  } finally {
    f.close();
  }
});
test("achievement operations reject unknown identity without reading or writing another user's progress", () => {
  const f = fixture();
  try {
    f.store.completeTask(f.user.id, f.task.id);
    const before = f.store.exportData(f.user.id).tables;
    for (const id of ["foreign", "' OR 1=1 --"]) {
      for (const operation of [f.achievements.list, f.achievements.refresh])
        assert.throws(
          () => operation(id),
          (e: unknown) => e instanceof DomainError && e.status === 401,
        );
    }
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
  } finally {
    f.close();
  }
});
test("achievement failure rolls back completion and ledger; retry succeeds exactly once", () => {
  const f = fixture();
  try {
    f.db.exec(
      "CREATE TABLE injected_fault(enabled INTEGER NOT NULL); INSERT INTO injected_fault VALUES(1); CREATE TRIGGER fail_achievement BEFORE INSERT ON unlocks WHEN NEW.achievement='first_step' AND (SELECT enabled FROM injected_fault)=1 BEGIN SELECT RAISE(ABORT,'injected achievement failure'); END;",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.store.completeTask(f.user.id, f.task.id),
      /injected achievement failure/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("UPDATE injected_fault SET enabled=0;");
    f.store.completeTask(f.user.id, f.task.id);
    f.store.completeTask(f.user.id, f.task.id);
    const after = f.store.exportData(f.user.id).tables;
    assert.equal(after.unlocks.length, 1);
    assert.equal(after.ledger.length, 1);
    assert.equal(after.completions.length, 1);
  } finally {
    f.close();
  }
});
test("direct refresh is atomic across multiple eligible awards and preserves timestamps on retry", () => {
  const f = fixture();
  try {
    for (let i = 0; i < 30; i++)
      f.db
        .prepare(
          "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
        )
        .run(
          randomUUID(),
          f.user.id,
          f.task.id,
          new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
          "2026-10-22",
          "2026-10-22T01:00:00Z",
        );
    f.db.exec(
      "CREATE TABLE injected_fault(enabled INTEGER NOT NULL); INSERT INTO injected_fault VALUES(1); CREATE TRIGGER fail_achievement BEFORE INSERT ON unlocks WHEN NEW.achievement='long_game' AND (SELECT enabled FROM injected_fault)=1 BEGIN SELECT RAISE(ABORT,'injected achievement failure'); END;",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(
      () => f.achievements.refresh(f.user.id),
      /injected achievement failure/,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("UPDATE injected_fault SET enabled=0;");
    f.achievements.refresh(f.user.id);
    const unlocked = f.store.exportData(f.user.id).tables;
    assert.equal(unlocked.unlocks.length, 3);
    assert.equal(unlocked.ledger.length, 0);
    f.advance();
    f.achievements.refresh(f.user.id);
    assert.deepEqual(f.store.exportData(f.user.id).tables, unlocked);
  } finally {
    f.close();
  }
});

import { createApp } from "../server/app.ts";
test("HTTP keeps LV3 gating, concurrent completion idempotency and permanent honor after undo", async () => {
  const f = fixture();
  const server = createApp(f.store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  const get = () => fetch(base + "/dashboard", { headers: { Cookie: cookie } });
  const post = (
    id: string,
    action: string,
    headers: Record<string, string> = {},
  ) =>
    fetch(`${base}/tasks/${id}/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        ...headers,
      },
      body: "{}",
    });
  try {
    assert.equal((await fetch(base + "/dashboard")).status, 401);
    for (let i = 0; i < 9; i++) {
      const task = f.store.createTask(f.user.id, {
        title: `Normal action ${i}`,
        type: "side",
        difficulty: "normal",
        attribute: "learning",
      });
      f.store.completeTask(f.user.id, task.id);
    }
    const boundary = f.store.createTask(f.user.id, {
      title: "Boundary",
      type: "side",
      difficulty: "hard",
      attribute: "learning",
    });
    const sealed = await (await get()).json();
    assert.equal(sealed.stats.level, 2);
    assert.deepEqual(sealed.achievements, []);
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(
      (
        await post(boundary.id, "complete", {
          Origin: "https://foreign.invalid",
        })
      ).status,
      403,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    const results = await Promise.all([
      post(boundary.id, "complete"),
      post(boundary.id, "complete"),
    ]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200],
    );
    const state = await (await get()).json();
    assert.equal(state.stats.exp, 330);
    assert.equal(state.stats.coins, 110);
    assert.equal(state.stats.totalCompleted, 10);
    assert.equal(state.achievements.length, 6);
    assert.equal(state.achievements[1].unlocked, true);
    assert.deepEqual(
      Object.keys(state.achievements[1]).sort(),
      [
        "kind",
        "key",
        "name",
        "description",
        "target",
        "progress",
        "unlocked",
        "unlockedAt",
      ].sort(),
    );
    const honors = f.store.exportData(f.user.id).tables.unlocks;
    assert.equal((await post(boundary.id, "undo")).status, 200);
    assert.deepEqual((await (await get()).json()).achievements, []);
    assert.equal(f.store.dashboard(f.user.id).achievements[1].progress, 9);
    assert.equal(f.store.dashboard(f.user.id).achievements[1].unlocked, true);
    assert.deepEqual(f.store.exportData(f.user.id).tables.unlocks, honors);
    assert.equal((await post(boundary.id, "complete")).status, 200);
    assert.deepEqual(f.store.exportData(f.user.id).tables.unlocks, honors);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    f.close();
  }
});
