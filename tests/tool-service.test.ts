import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { SystemService } from "../server/system/service.ts";
import { WeaknessService } from "../server/weakness/service.ts";
import { ToolService } from "../server/tool-auth/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import { createApp } from "../server/app.ts";
function fixture() {
  const dir = "artifacts/phase2/tool-" + randomUUID();
  mkdirSync(dir, { recursive: true });
  const path = dir + "/source.sqlite";
  const store = createStore(path),
    user = store.createUser({
      nickname: "tool",
      password: "original-password",
      timezone: "Asia/Shanghai",
      attributes: { learning: 30 },
    });
  for (let i = 0; i < 11; i++) {
    const t = store.createTask(user.id, {
      title: "old " + i,
      type: "side",
      attribute: "learning",
      difficulty: "normal",
    });
    store.completeTask(user.id, t.id);
  }
  store.system.saveAnswers(user.id, {
    scales: {},
    direction: "学习",
    background: "基础",
    interests: "",
    constraints: "保持休息",
    availableMinutes: 30,
    sleepHours: 8,
  });
  store.system.saveAssessment(user.id, {
    summary: "合成",
    attributes: Object.fromEntries(
      ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "合成" }]),
    ),
    talent: {
      name: "合成",
      description: "合成",
      attribute: "learning",
      strength: 60,
    },
    route: {
      title: "学习",
      description: "保留",
      horizon: "三个月",
      steps: ["学习", "实践"],
    },
  });
  const contexts: any[] = [];
  const provider = {
    status: () => ({
      configured: true,
      model: "mock",
      region: "test",
      source: "test",
    }),
    chat: async () => "",
    json: async (i: string, c: any): Promise<any> => {
      contexts.push(c);
      if (c.allowedCall)
        return { ...c.allowedCall, reason: "申请范围明确，不自动执行其他行动" };
      if (i.includes("tasks"))
        return {
          tasks: [
            {
              title: "工具生成的小候选",
              attribute: "learning",
              difficulty: "easy",
              minutes: 10,
              rationale: "小范围验证",
            },
          ],
        };
      return {
        summary: "待核实观察",
        limitations: ["计划时长不是实测"],
        findings: [
          {
            id: "finding-1",
            title: "小范围尝试",
            observation: "证据有限",
            refs: [c.snapshot.evidence[0].id],
            alternatives: ["其他安排可能影响"],
            suggestion: "小范围尝试",
          },
        ],
      };
    },
  };
  const system = new SystemService(store, provider, () => 60);
  system.awaken(user.id);
  system.approveRoute(user.id);
  const weakness = new WeaknessService(store, provider),
    tools = new ToolService(store, provider, weakness);
  return { store, user, path, provider, weakness, tools, contexts };
}
async function candidate(f: ReturnType<typeof fixture>) {
  const scan = await f.weakness.scan(f.user.id, {
    days: 7,
    useMemory: false,
    consent: true,
    requestKey: randomUUID(),
  });
  return f.tools.plan(f.user.id, {
    requestKey: randomUUID(),
    intent: "根据这个观察生成候选，不发布",
    call: {
      tool: "weakness_candidate",
      args: { scanId: scan.id, findingId: "finding-1", revision: 0 },
    },
  });
}
test("AI planning sends selected parameters only; query waits for approval and never alters ledger or tasks", async () => {
  const f = fixture();
  try {
    f.store.system.message(
      f.user.id,
      "user",
      "private chat never to tool planner",
    );
    const before = f.store.dashboard(f.user.id),
      input = {
        requestKey: randomUUID(),
        intent: "查看近7天",
        call: { tool: "growth_summary", args: { days: 7 } },
      };
    const request = await f.tools.plan(f.user.id, input);
    assert.equal(request.status, "pending");
    assert.ok(!JSON.stringify(f.contexts).includes("private chat"));
    assert.deepEqual(await f.tools.plan(f.user.id, input), request);
    const count = f.contexts.length;
    const result = await f.tools.approve(
      f.user.id,
      request.id,
      request.revision,
    );
    assert.equal(result.result.snapshot.facts.netExp, 330);
    assert.equal(result.status, "succeeded");
    assert.equal(f.contexts.length, count);
    assert.deepEqual(await f.tools.approve(f.user.id, request.id, 1), result);
    assert.deepEqual(f.store.dashboard(f.user.id), before);
  } finally {
    f.store.close();
  }
});
test("AI cannot broaden tool name or argument scope and user keys cannot be reused for a new intent", async () => {
  const f = fixture();
  try {
    const body = {
      requestKey: randomUUID(),
      intent: "test",
      call: { tool: "growth_summary", args: { days: 7 } },
    };
    await f.tools.plan(f.user.id, body);
    await assert.rejects(
      f.tools.plan(f.user.id, { ...body, intent: "different" }),
      /标识/,
    );
    for (const output of [
      { tool: "shell", args: { command: "bad" }, reason: "x" },
      { tool: "growth_summary", args: { days: 30 }, reason: "x" },
      { tool: "growth_summary", args: { days: 7, sql: "bad" }, reason: "x" },
    ]) {
      f.provider.json = async () => output;
      await assert.rejects(
        f.tools.plan(f.user.id, { ...body, requestKey: randomUUID() }),
        /未授权/,
      );
    }
    assert.equal(f.store.toolRequests.list(f.user.id).length, 1);
  } finally {
    f.store.close();
  }
});
test("candidate tool generates exact pending candidate only and publication needs separate existing approval", async () => {
  const f = fixture();
  try {
    const r = await candidate(f),
      before = f.store.dashboard(f.user.id);
    const done = await f.tools.approve(f.user.id, r.id, r.revision);
    assert.equal(done.result.status, "pending");
    assert.equal(done.result.tasks[0].title, "工具生成的小候选");
    assert.deepEqual(f.store.dashboard(f.user.id), before);
    await f.tools.approve(f.user.id, r.id, 1);
    assert.equal(
      f.store.weaknesses.detail(f.user.id, done.result.scanId).proposals.length,
      1,
    );
    f.weakness.approve(f.user.id, done.result.id, done.result.revision);
    assert.ok(
      f.store
        .dashboard(f.user.id)
        .tasks.some((t) => t.title === "工具生成的小候选"),
    );
    assert.equal(f.store.dashboard(f.user.id).stats.exp, before.stats.exp);
  } finally {
    f.store.close();
  }
});
test("revoke running candidate prevents late candidate feedback and result from persisting", async () => {
  const f = fixture();
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    started = new Promise<void>((r) => (entered = r));
  try {
    const request = await candidate(f),
      old = f.provider.json;
    f.provider.json = async (i, c) => {
      if (i.includes("tasks")) {
        entered();
        await gate;
      }
      return old(i, c);
    };
    const executing = f.tools.approve(f.user.id, request.id, request.revision);
    await started;
    const running = f.store.toolRequests.detail(f.user.id, request.id);
    f.store.toolRequests.decide(
      f.user.id,
      request.id,
      running.revision,
      "revoke",
    );
    release();
    await assert.rejects(executing, /撤回|状态/);
    assert.equal(
      f.store.toolRequests.detail(f.user.id, request.id).status,
      "revoked",
    );
    const scan = f.store.weaknesses.list(f.user.id)[0];
    assert.equal(
      f.store.weaknesses.detail(f.user.id, scan.id).proposals.length,
      0,
    );
    assert.equal(
      f.store.weaknesses.detail(f.user.id, scan.id).feedback.length,
      0,
    );
  } finally {
    release?.();
    f.store.close();
  }
});
test("candidate and tool audit result roll back together on storage fault", async () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  try {
    const r = await candidate(f);
    db.exec(
      "CREATE TRIGGER fail_tool_result BEFORE UPDATE ON tool_requests WHEN NEW.status='succeeded' BEGIN SELECT RAISE(ABORT,'synthetic fault'); END;",
    );
    await assert.rejects(f.tools.approve(f.user.id, r.id, r.revision));
    assert.equal(f.store.toolRequests.detail(f.user.id, r.id).status, "failed");
    const scan = f.store.weaknesses.list(f.user.id)[0];
    assert.equal(
      f.store.weaknesses.detail(f.user.id, scan.id).proposals.length,
      0,
    );
    assert.equal(
      f.store.weaknesses.detail(f.user.id, scan.id).feedback.length,
      0,
    );
    assert.ok(
      !f.store.toolRequests
        .events(f.user.id, r.id)
        .some((e) => e.event === "succeeded"),
    );
  } finally {
    db.close();
    f.store.close();
  }
});
test("changed task constraints invalidate pending tool approval without invoking another model", async () => {
  const f = fixture();
  try {
    const r = await candidate(f),
      calls = f.contexts.length;
    f.store.createTask(f.user.id, {
      title: "new action",
      type: "side",
      attribute: "learning",
      difficulty: "easy",
    });
    await assert.rejects(f.tools.approve(f.user.id, r.id, r.revision), /变化/);
    assert.equal(f.contexts.length, calls);
    assert.equal(
      f.store.toolRequests.detail(f.user.id, r.id).status,
      "pending",
    );
  } finally {
    f.store.close();
  }
});
test("tool HTTP requires session and same origin and rejects direct action fields", async () => {
  const f = fixture(),
    server = createApp(f.store, { aiProvider: f.provider }).listen(
      0,
      "127.0.0.1",
    );
  await new Promise<void>((r) => server.once("listening", r));
  const a = server.address();
  assert.ok(a && typeof a !== "string");
  const base = `http://127.0.0.1:${a.port}`,
    headers = {
      Cookie: `earth_session=${f.store.createSession(f.user.id)}`,
      "Content-Type": "application/json",
    };
  try {
    assert.equal((await fetch(base + "/api/ai/tools")).status, 401);
    assert.equal(
      (
        await fetch(base + "/api/ai/tools/plan", {
          method: "POST",
          headers: { ...headers, Origin: "https://other.invalid" },
          body: "{}",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(base + "/api/ai/tools/plan", {
          method: "POST",
          headers,
          body: JSON.stringify({
            requestKey: randomUUID(),
            intent: "bad",
            call: { tool: "sql", args: { query: "bad" } },
          }),
        })
      ).status,
      400,
    );
    const response = await fetch(base + "/api/ai/tools", { headers });
    const body = await response.json();
    assert.equal(body.catalog.length, 2);
    assert.equal(body.items.length, 0);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.store.close();
  }
});
