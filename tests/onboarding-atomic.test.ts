import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createApp } from "../server/app.ts";
import { createStore } from "../server/store.ts";
import { ATTRIBUTES } from "../src/shared.ts";

mkdirSync("artifacts/mvp-closeout", { recursive: true });

for (const faultTable of ["system_messages", "sessions"]) {
  test(`HTTP registration retries after ${faultTable} failure without leaving an unusable initialized account`, async () => {
    const path = `artifacts/mvp-closeout/${randomUUID()}.sqlite`;
    const store = createStore(path);
    const db = new DatabaseSync(path);
    db.exec(
      `CREATE TABLE injected_fault(active INTEGER); INSERT INTO injected_fault VALUES(1); CREATE TRIGGER fail_welcome BEFORE INSERT ON ${faultTable} WHEN (SELECT active FROM injected_fault)=1 BEGIN SELECT RAISE(ABORT,'synthetic welcome failure'); END`,
    );
    const server = createApp(store).listen(0, "127.0.0.1");
    await new Promise<void>((r) => server.once("listening", r));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const input = {
      nickname: "Atomic host",
      password: "atomic-password-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    };
    const send = () =>
      fetch(`http://127.0.0.1:${address.port}/api/auth/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
    try {
      assert.equal((await send()).status, 500);
      assert.equal(store.initialized(), false);
      for (const table of [
        "users",
        "sessions",
        "observations",
        "reward_items",
        "system_messages",
      ])
        assert.equal(
          db.prepare(`SELECT COUNT(*) n FROM ${table}`).get()!.n,
          0,
          table,
        );
      db.exec("UPDATE injected_fault SET active=0");
      const response = await send();
      assert.equal(response.status, 201);
      assert.ok(response.headers.get("set-cookie"));
      assert.equal(
        db.prepare("SELECT COUNT(*) n FROM system_messages").get()!.n,
        1,
      );
      assert.ok(store.authenticate(input.password));
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
      db.close();
      store.close();
    }
  });
}

test("assessment and completion notice commit together so message failure remains retryable", () => {
  const path = `artifacts/mvp-closeout/${randomUUID()}.sqlite`;
  const store = createStore(path);
  const db = new DatabaseSync(path);
  const user = store.createUser({
    nickname: "Assessment",
    password: "atomic-password-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const result = {
    summary: "Synthetic",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "Test" }]),
    ),
    talent: {
      name: "Explorer",
      description: "Practice",
      attribute: "learning",
      strength: 50,
    },
    route: {
      title: "Project",
      description: "Learn",
      horizon: "Month",
      steps: ["Read", "Build"],
    },
  };
  db.exec(
    "CREATE TABLE injected_fault(active INTEGER); INSERT INTO injected_fault VALUES(1); CREATE TRIGGER fail_notice BEFORE INSERT ON system_messages WHEN (SELECT active FROM injected_fault)=1 BEGIN SELECT RAISE(ABORT,'synthetic notice failure'); END",
  );
  try {
    assert.throws(() => store.system.saveAssessment(user.id, result));
    assert.equal(store.system.profile(user.id).assessment, null);
    assert.equal(store.exportData(user.id).tables.observations.length, 0);
    db.exec("UPDATE injected_fault SET active=0");
    store.system.saveAssessment(user.id, result);
    store.system.saveAssessment(user.id, result);
    assert.equal(store.exportData(user.id).tables.observations.length, 11);
    assert.equal(store.system.messages(user.id).length, 1);
    const answers = {
      scales: {},
      direction: "Programming",
      background: "Beginner",
      interests: "",
      constraints: "",
      availableMinutes: 30,
      sleepHours: 7,
    };
    db.exec("UPDATE injected_fault SET active=1");
    assert.throws(() => store.system.saveRevision(user.id, answers, result));
    assert.equal(
      store.exportData(user.id).tables.assessment_revisions.length,
      0,
    );
    assert.equal(store.exportData(user.id).tables.observations.length, 11);
    db.exec("UPDATE injected_fault SET active=0");
    store.system.saveRevision(user.id, answers, result);
    store.system.saveRevision(user.id, answers, result);
    assert.equal(
      store.exportData(user.id).tables.assessment_revisions.length,
      1,
    );
    assert.equal(store.exportData(user.id).tables.observations.length, 22);
    assert.equal(store.system.messages(user.id).length, 2);
  } finally {
    db.close();
    store.close();
  }
});
