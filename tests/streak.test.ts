import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { actionStreak } from "../server/achievements/streak.ts";
import { shiftDate } from "../server/domain/rules.ts";

function fixture(start = "2026-12-01T04:00:00Z", timezone = "Asia/Shanghai") {
  mkdirSync("artifacts/g006", { recursive: true });
  const path = `artifacts/g006/${randomUUID()}.sqlite`;
  let now = new Date(start);
  const clock = () => now;
  const store = createStore(path, clock);
  const user = store.createUser({
    nickname: "Streak isolated",
    password: "Streak-test-2026",
    timezone,
    attributes: { learning: 42 },
  });
  const db = new DatabaseSync(path);
  const task = store.createTask(user.id, {
    title: "Action",
    type: "daily",
    difficulty: "easy",
    attribute: "learning",
  });
  const state = () => store.dashboard(user.id);
  return {
    path,
    clock,
    store,
    user,
    db,
    task,
    state,
    at: (value: string) => {
      now = new Date(value);
    },
    complete: () => store.completeTask(user.id, task.id),
    undo: () => store.undoTask(user.id, task.id),
    close: () => {
      db.close();
      store.close();
    },
  };
}

test("calendar streak handles empty, gaps, today pending, duplicates, future and invalid dates", () => {
  assert.deepEqual(actionStreak([], "2026-01-01"), {
    streak: 0,
    longestStreak: 0,
    lastActionDate: null,
  });
  assert.deepEqual(
    actionStreak(
      [
        "2025-12-30",
        "2025-12-31",
        "2025-12-31",
        "2026-01-02",
        "2025-02-29",
        "2025-2-01",
        "bad",
      ],
      "2026-01-01",
    ),
    { streak: 2, longestStreak: 2, lastActionDate: "2025-12-31" },
  );
  assert.deepEqual(
    actionStreak(["2024-02-28", "2024-02-29", "2024-03-01"], "2024-03-01"),
    { streak: 3, longestStreak: 3, lastActionDate: "2024-03-01" },
  );
  assert.equal(
    actionStreak(["2024-02-28", "2024-03-01"], "2024-03-01").streak,
    1,
  );
  assert.deepEqual(actionStreak(["2025-12-30", "2025-12-31"], "2026-01-02"), {
    streak: 0,
    longestStreak: 2,
    lastActionDate: "2025-12-31",
  });
});

test("same-day tasks count once; partial/full undo recomputes both streaks", () => {
  const f = fixture();
  try {
    assert.equal(f.state().stats.longestStreak, 0);
    f.complete();
    f.complete();
    const second = f.store.createTask(f.user.id, {
      title: "Second",
      type: "side",
      difficulty: "easy",
      attribute: "learning",
    });
    f.store.completeTask(f.user.id, second.id);
    assert.equal(f.state().stats.streak, 1);
    assert.equal(f.state().stats.totalCompleted, 2);
    f.undo();
    assert.equal(f.state().stats.streak, 1);
    f.store.undoTask(f.user.id, second.id);
    assert.equal(f.state().stats.streak, 0);
    assert.equal(f.state().stats.longestStreak, 0);
    f.at("2026-12-02T04:00:00Z");
    f.complete();
    assert.equal(f.state().stats.longestStreak, 1);
  } finally {
    f.close();
  }
});

test("7/30 boundaries, permanent honors, exact rewards and restart persistence", () => {
  const f = fixture();
  try {
    for (let i = 0; i < 30; i++) {
      f.at(`${shiftDate("2026-12-01", i)}T04:00:00Z`);
      f.complete();
      f.complete();
      const state = f.state();
      assert.equal(state.stats.streak, i + 1);
      assert.equal(state.stats.longestStreak, i + 1);
      for (const target of [7, 30]) {
        const a = state.achievements.find((a) => a.key === `streak_${target}`)!;
        assert.equal(a.progress, Math.min(i + 1, target));
        assert.equal(a.unlocked, i + 1 >= target);
      }
      assert.equal(state.stats.exp, (i + 1) * 15);
      assert.equal(state.stats.coins, (i + 1) * 5);
    }
    const honors = f.store.exportData(f.user.id).tables.unlocks;
    f.undo();
    f.undo();
    assert.equal(f.state().stats.streak, 29);
    assert.equal(f.state().stats.longestStreak, 29);
    const thirty = f.state().achievements.find((a) => a.key === "streak_30")!;
    assert.equal(thirty.progress, 29);
    assert.equal(thirty.unlocked, true);
    f.complete();
    f.store.archiveTask(f.user.id, f.task.id);
    f.at("2027-01-01T04:00:00Z");
    assert.equal(f.state().stats.streak, 0);
    assert.equal(f.state().stats.longestStreak, 30);
    assert.equal(
      f.state().achievements.find((a) => a.key === "streak_30")!.progress,
      0,
    );
    assert.deepEqual(f.store.exportData(f.user.id).tables.unlocks, honors);
    const before = f.store.exportData(f.user.id).tables;
    for (let i = 0; i < 2; i++) {
      const reopened = createStore(f.path, f.clock);
      try {
        assert.deepEqual(reopened.dashboard(f.user.id), f.state());
        assert.deepEqual(reopened.exportData(f.user.id).tables, before);
        assert.equal(reopened.authenticate("Streak-test-2026")?.id, f.user.id);
      } finally {
        reopened.close();
      }
    }
  } finally {
    f.close();
  }
});

test("local midnight and DST use account calendar rather than UTC or 24-hour durations", () => {
  for (const [zone, moments] of [
    ["Asia/Shanghai", ["2026-12-31T15:59:00Z", "2026-12-31T16:00:00Z"]],
    [
      "America/New_York",
      ["2026-03-08T04:59:00Z", "2026-03-08T05:00:00Z", "2026-03-09T04:00:00Z"],
    ],
    [
      "America/New_York",
      ["2026-11-01T03:59:00Z", "2026-11-01T04:00:00Z", "2026-11-02T05:00:00Z"],
    ],
  ] as const) {
    const f = fixture(moments[0], zone);
    try {
      for (let i = 0; i < moments.length; i++) {
        f.at(moments[i]);
        f.complete();
        assert.equal(f.state().stats.streak, i + 1);
      }
      assert.equal(f.state().stats.longestStreak, moments.length);
    } finally {
      f.close();
    }
  }
});

test("historical local_date is authoritative; startup recognizes only new streak honors once", () => {
  const f = fixture("2027-01-10T04:00:00Z");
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
          `old-${i}`,
          shiftDate("2026-12-01", i),
          "2027-01-10T04:00:00Z",
        );
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.state().stats.longestStreak, 30);
    assert.equal(f.state().stats.streak, 0);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before); // GET stays read-only
    for (let i = 0; i < 2; i++) {
      const reopened = createStore(f.path, f.clock);
      try {
        const after = reopened.exportData(f.user.id).tables;
        assert.deepEqual(after.completions, before.completions);
        assert.deepEqual(after.ledger, before.ledger);
        assert.deepEqual(after.users, before.users);
        assert.deepEqual(after.unlocks.map((a: any) => a.achievement).sort(), [
          "streak_30",
          "streak_7",
        ]);
        for (const a of after.unlocks as any[])
          assert.equal(a.unlocked_at, "2027-01-10T04:00:00.000Z");
      } finally {
        reopened.close();
      }
      f.at("2027-01-11T04:00:00Z");
    }
    // Reversing the middle of the valid history changes longest, never deletes honors.
    f.db
      .prepare(
        "UPDATE completions SET reversed=1 WHERE local_date='2026-12-15'",
      )
      .run();
    assert.equal(f.state().stats.longestStreak, 15);
    assert.equal(
      f.state().achievements.find((a) => a.key === "streak_30")!.unlocked,
      true,
    );
  } finally {
    f.close();
  }
});

test("streak unlock failure rolls back completion and ledger, and retry unlocks once", () => {
  const f = fixture();
  try {
    for (let i = 0; i < 6; i++) {
      f.at(`${shiftDate("2026-12-01", i)}T04:00:00Z`);
      f.complete();
    }
    f.at("2026-12-07T04:00:00Z");
    f.db.exec(
      "CREATE TABLE streak_fault(enabled INTEGER); INSERT INTO streak_fault VALUES(1); CREATE TRIGGER fail_streak BEFORE INSERT ON unlocks WHEN NEW.achievement='streak_7' AND (SELECT enabled FROM streak_fault)=1 BEGIN SELECT RAISE(ABORT,'streak fault'); END;",
    );
    const before = f.store.exportData(f.user.id).tables;
    assert.throws(f.complete, /streak fault/);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    f.db.exec("UPDATE streak_fault SET enabled=0");
    f.complete();
    f.complete();
    assert.equal(f.state().stats.streak, 7);
    assert.equal(f.state().stats.exp, 105);
    assert.equal(
      f.store
        .exportData(f.user.id)
        .tables.unlocks.filter((a: any) => a.achievement === "streak_7").length,
      1,
    );
  } finally {
    f.close();
  }
});
