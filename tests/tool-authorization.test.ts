import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
function fixture() {
  let now = new Date("2026-10-24T10:00:00Z");
  const store = createStore(":memory:", () => now);
  const user = store.createUser({
    nickname: "auth",
    password: "test-password",
    timezone: "UTC",
    attributes: {},
  });
  return {
    store,
    user,
    advance: () => (now = new Date("2026-10-24T10:11:00Z")),
  };
}
test("tool authorization denies unknown tools and never executes before approval, repeated completion only once", () => {
  const f = fixture();
  try {
    assert.throws(() =>
      f.store.toolRequests.propose(f.user.id, {
        requestKey: randomUUID(),
        tool: "sql",
        args: {},
        reason: "x",
        context: {},
      }),
    );
    const r = f.store.toolRequests.propose(f.user.id, {
      requestKey: randomUUID(),
      tool: "growth_summary",
      args: { days: 7 },
      reason: "查看近7天确定性统计",
      context: { day: "2026-10-24" },
    });
    let effects = 0;
    assert.throws(() =>
      f.store.toolRequests.complete(f.user.id, r.id, () => ++effects),
    );
    assert.equal(effects, 0);
    const active = f.store.toolRequests.begin(f.user.id, r.id, r.revision);
    const done = f.store.toolRequests.complete(f.user.id, r.id, () => ({
      value: ++effects,
    }));
    assert.equal(done.status, "succeeded");
    const again = f.store.toolRequests.begin(
      f.user.id,
      r.id,
      active.revision + 1,
    );
    assert.equal(again.status, "succeeded");
    assert.equal(effects, 1);
    assert.ok(
      f.store.toolRequests
        .events(f.user.id, r.id)
        .some((e: any) => e.event === "approved"),
    );
  } finally {
    f.store.close();
  }
});
test("rejected revoked expired or foreign tool requests cannot invoke work", () => {
  const f = fixture();
  try {
    for (const action of ["reject", "revoke"] as const) {
      const r = f.store.toolRequests.propose(f.user.id, {
        requestKey: randomUUID(),
        tool: "growth_summary",
        args: { days: 7 },
        reason: "read",
        context: {},
      });
      f.store.toolRequests.decide(f.user.id, r.id, r.revision, action);
      assert.throws(() =>
        f.store.toolRequests.begin(f.user.id, r.id, r.revision + 1),
      );
    }
    const r = f.store.toolRequests.propose(f.user.id, {
      requestKey: randomUUID(),
      tool: "growth_summary",
      args: { days: 7 },
      reason: "read",
      context: {},
    });
    assert.throws(() => f.store.toolRequests.detail("missing", r.id));
    f.advance();
    assert.equal(
      f.store.toolRequests.detail(f.user.id, r.id).status,
      "expired",
    );
    assert.throws(() =>
      f.store.toolRequests.begin(f.user.id, r.id, r.revision),
    );
  } finally {
    f.store.close();
  }
});
test("revoking running authorization rejects late side effects and transaction errors roll back result and work", () => {
  const f = fixture();
  try {
    const r = f.store.toolRequests.propose(f.user.id, {
      requestKey: randomUUID(),
      tool: "growth_summary",
      args: { days: 7 },
      reason: "read",
      context: {},
    });
    const a = f.store.toolRequests.begin(f.user.id, r.id, r.revision);
    f.store.toolRequests.decide(f.user.id, r.id, a.revision, "revoke");
    let work = false;
    assert.throws(() =>
      f.store.toolRequests.complete(f.user.id, r.id, () => (work = true)),
    );
    assert.equal(work, false);
    const r2 = f.store.toolRequests.propose(f.user.id, {
      requestKey: randomUUID(),
      tool: "growth_summary",
      args: { days: 7 },
      reason: "read",
      context: {},
    });
    f.store.toolRequests.begin(f.user.id, r2.id, r2.revision);
    assert.throws(() =>
      f.store.toolRequests.complete(f.user.id, r2.id, () => {
        f.store.feedback(f.user.id, "bug", "should roll back");
        throw Error("fixture");
      }),
    );
    assert.equal(f.store.dashboard(f.user.id).feedback.length, 0);
    assert.equal(
      f.store.toolRequests.detail(f.user.id, r2.id).status,
      "running",
    );
  } finally {
    f.store.close();
  }
});
