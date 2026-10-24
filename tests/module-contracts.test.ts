import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import ts from "typescript";
import { createApp } from "../server/app.ts";
import { createStore, DomainError } from "../server/store.ts";
import { DomainError as CoreError } from "../server/domain/error.ts";
import { ATTRIBUTES, type Dashboard } from "../src/shared.ts";
import type { AIProvider } from "../server/system/bailian.ts";

test("server modules never load the composition root through runtime imports", () => {
  function files(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? files(join(dir, entry.name))
        : [join(dir, entry.name)],
    );
  }
  const violations: string[] = [];
  for (const file of files("server").filter((f) => f.endsWith(".ts"))) {
    if (file === join("server", "index.ts")) continue;
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const node of source.statements) {
      if (
        !ts.isImportDeclaration(node) ||
        !ts.isStringLiteral(node.moduleSpecifier)
      )
        continue;
      const clause = node.importClause;
      const onlyTypes =
        clause?.isTypeOnly ||
        (!clause?.name &&
          clause?.namedBindings &&
          ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.every((e) => e.isTypeOnly));
      const target = resolve(file, "..", node.moduleSpecifier.text);
      if (target === resolve("server/store.ts") && !onlyTypes)
        violations.push(file);
    }
  }
  assert.deepEqual(
    violations,
    [],
    "only the application entrypoint may load createStore; use type-only ports elsewhere",
  );
  assert.equal(
    DomainError,
    CoreError,
    "legacy re-export must retain instanceof identity",
  );
});

async function fixture() {
  mkdirSync("artifacts/m012-13", { recursive: true });
  const path = `artifacts/m012-13/${randomUUID()}.sqlite`;
  const clock = () => new Date("2026-10-24T04:00:00Z");
  let store = createStore(path, clock);
  const db = new DatabaseSync(path);
  let calls = 0;
  const provider: AIProvider = {
    status: () => ({
      configured: true,
      region: "beijing",
      model: "contract-test",
      source: "test",
    }),
    chat: async () => "Synthetic reply",
    json: async (instruction) => {
      calls++;
      return instruction.includes("初始画像")
        ? {
            summary: "Synthetic assessment",
            attributes: Object.fromEntries(
              ATTRIBUTES.map((a) => [
                a.key,
                { score: 55, reason: "Synthetic evidence" },
              ]),
            ),
            talent: {
              name: "Explorer",
              description: "Practice",
              attribute: "professional",
              strength: 80,
            },
            route: {
              title: "Small project",
              description: "Practice daily",
              horizon: "Three months",
              steps: ["Learn", "Build"],
            },
          }
        : {
            tasks: [
              {
                title: "Learn variables",
                attribute: "professional",
                difficulty: "normal",
                minutes: 15,
                rationale: "Approved route",
              },
            ],
          };
    },
  };
  const server = createApp(store, {
    aiProvider: provider,
    systemOptions: { clock, draw: () => 80 },
  }).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  let cookie = "";
  const request = (
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const setup = await request("/auth/setup", {
    nickname: "Contract test",
    password: "contract-test-password",
    timezone: "Asia/Shanghai",
    attributes: { learning: 0 },
  });
  assert.equal(setup.status, 201);
  cookie = setup.headers.get("set-cookie")!.split(";")[0];
  const user = (await setup.json()).user;
  const ready = async () => {
    const answers = {
      scales: Object.fromEntries(ATTRIBUTES.map((a) => [a.key, 2])),
      direction: "Programming",
      background: "Beginner",
      interests: "",
      constraints: "",
      availableMinutes: 30,
      sleepHours: 7,
    };
    for (const [path, body] of [
      ["/system/interview", answers],
      ["/system/awaken", {}],
      ["/system/route/approve", {}],
      ["/system/quests", {}],
    ] as const) {
      assert.equal((await request(path, body)).status, 200, path);
    }
    return store.dashboard(user.id).tasks[0];
  };
  return {
    get store() {
      return store;
    },
    db,
    user,
    request,
    ready,
    calls: () => calls,
    async reopen() {
      await new Promise<void>((r) => server.close(() => r()));
      store.close();
      store = createStore(path, clock);
    },
    async close() {
      if (server.listening)
        await new Promise<void>((r) => server.close(() => r()));
      db.close();
      store.close();
    },
  };
}

test("HTTP system lifecycle agrees with ledger, reports, export and reopened sessions", async () => {
  const f = await fixture();
  try {
    const task = await f.ready();
    const before = f.store.dashboard(f.user.id);
    assert.equal((await f.request("/system/quests", {})).status, 200);
    assert.equal(f.calls(), 2, "retry must not call the model again");
    for (let i = 0; i < 2; i++)
      assert.equal(
        (await f.request(`/tasks/${task.id}/complete`, {})).status,
        200,
      );
    const done = (await (await f.request("/dashboard")).json()) as Dashboard;
    assert.equal(done.stats.exp, task.exp);
    assert.equal(done.stats.coins, task.coins);
    assert.equal(done.stats.totalCompleted, 1);
    assert.equal(done.goals[0].done, 1);
    assert.equal(
      done.attributes.find((a) => a.key === task.attribute)!.score,
      55,
    );
    assert.equal(
      done.attributes.find((a) => a.key === task.attribute)!.practice,
      task.exp,
    );
    assert.equal((await f.request(`/tasks/${task.id}/undo`, {})).status, 200);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, 0);
    assert.equal(f.store.dashboard(f.user.id).achievements[0].unlocked, true);
    assert.equal(
      (await f.request(`/tasks/${task.id}/complete`, {})).status,
      200,
    );
    assert.equal(
      (
        await f.request("/feedback", {
          type: "bug",
          content: "Contract evidence",
        })
      ).status,
      201,
    );
    assert.equal(
      (await f.request(`/goals/${task.goal_id}/finish`, {})).status,
      200,
    );
    const response = await f.request("/export");
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-disposition")!,
      /earth-online-export.json/,
    );
    const exported = await response.json();
    assert.equal(exported.version, 1);
    assert.equal(exported.tables.ledger.length, 3);
    assert.equal(exported.tables.completions.length, 1);
    assert.equal(exported.tables.unlocks.length, 1);
    assert.equal(exported.tables.quest_batches.length, 1);
    assert.equal(exported.tables.feedback.length, 1);
    assert.equal(exported.tables.observations.length, ATTRIBUTES.length + 1);
    assert.equal(exported.tables.goals[0].status, "completed");
    assert.equal(exported.tables.reward_items.length, before.rewards.length);
    assert.ok(!JSON.stringify(exported).includes("password_hash"));
    assert.ok(!("sessions" in exported.tables));
    const token = (
      await f.request("/auth/login", { password: "contract-test-password" })
    ).headers
      .get("set-cookie")!
      .split(";")[0]
      .slice("earth_session=".length);
    const state = f.store.dashboard(f.user.id);
    await f.reopen();
    assert.equal(f.store.sessionUser(token)!.id, f.user.id);
    assert.equal(f.store.authenticate("contract-test-password")!.id, f.user.id);
    assert.deepEqual(f.store.dashboard(f.user.id), state);
    assert.deepEqual(
      JSON.parse(JSON.stringify(f.store.exportData(f.user.id))),
      exported,
    );
    assert.equal(
      state.stats.exp,
      task.exp,
      "goal finish and feedback do not award experience",
    );
  } finally {
    await f.close();
  }
});

test("HTTP completion failure rolls back tasks, ledger and achievements and permits retry", async () => {
  const f = await fixture();
  try {
    const task = await f.ready();
    const before = f.store.exportData(f.user.id);
    f.db.exec(
      "CREATE TABLE contract_fault(active INTEGER); INSERT INTO contract_fault VALUES(1); CREATE TRIGGER reject_contract_unlock BEFORE INSERT ON unlocks WHEN (SELECT active FROM contract_fault)=1 BEGIN SELECT RAISE(ABORT, 'synthetic unlock failure'); END",
    );
    const failed = await f.request(`/tasks/${task.id}/complete`, {});
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), {
      error: "服务器暂时无法处理请求，请稍后重试",
    });
    assert.deepEqual(f.store.exportData(f.user.id), before);
    f.db.exec("UPDATE contract_fault SET active=0");
    for (let i = 0; i < 2; i++)
      assert.equal(
        (await f.request(`/tasks/${task.id}/complete`, {})).status,
        200,
      );
    const exported = f.store.exportData(f.user.id);
    assert.equal(exported.tables.ledger.length, 1);
    assert.equal(exported.tables.unlocks.length, 1);
    assert.equal(f.store.dashboard(f.user.id).stats.exp, task.exp);
  } finally {
    await f.close();
  }
});

test("HTTP permission failures across modules preserve all business records", async () => {
  const f = await fixture();
  try {
    const task = await f.ready();
    const before = f.store.exportData(f.user.id);
    for (const [path, body] of [
      [`/tasks/${task.id}/complete`, {}],
      ["/system/quests", {}],
      ["/feedback", { type: "bug", content: "Rejected feedback" }],
    ] as const) {
      assert.equal((await f.request(path, body, { Cookie: "" })).status, 401);
      assert.equal(
        (await f.request(path, body, { Origin: "https://foreign.invalid" }))
          .status,
        403,
      );
    }
    assert.equal(
      (await f.request("/attributes", { learning: 90 })).status,
      403,
    );
    assert.equal(
      (await f.request("/rewards", { title: "Locked", cost: 1 })).status,
      403,
    );
    assert.equal(
      (await f.request("/skills/computer", { level: 1 })).status,
      403,
    );
    assert.equal(
      (await f.request(`/tasks/${randomUUID()}/complete`, {})).status,
      404,
    );
    assert.deepEqual(f.store.exportData(f.user.id), before);
    assert.equal(f.calls(), 2);
  } finally {
    await f.close();
  }
});

test("dashboard composition and export are read-only after reopening", async () => {
  const f = await fixture();
  try {
    const task = await f.ready();
    assert.equal(
      (await f.request(`/tasks/${task.id}/complete`, {})).status,
      200,
    );
    const data = f.store.exportData(f.user.id);
    await f.reopen();
    // Guard the store connection using persistent write-rejecting triggers.
    for (const table of Object.keys(data.tables)) {
      for (const action of ["INSERT", "UPDATE", "DELETE"])
        f.db.exec(
          `CREATE TRIGGER read_only_${table}_${action} BEFORE ${action} ON ${table} BEGIN SELECT RAISE(ABORT, 'read must not write'); END`,
        );
    }
    const first = f.store.dashboard(f.user.id);
    assert.deepEqual(f.store.dashboard(f.user.id), first);
    assert.deepEqual(f.store.exportData(f.user.id), data);
    assert.equal(first.stats.exp, task.exp);
  } finally {
    await f.close();
  }
});
