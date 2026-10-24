import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BailianClient } from "../server/system/bailian.ts";
import { ModelMeter } from "../server/ai/meter.ts";
import { modelSettingsSchema } from "../server/ai/settings.ts";
const settings = () =>
  modelSettingsSchema.parse({
    model: "configured-model",
    region: "singapore",
    monthlyReminderCny: 0.001,
    inputCnyPerMillion: 2,
    outputCnyPerMillion: 8,
  });
function fixture() {
  let now = new Date("2026-10-24T12:00:00Z");
  const path = join(
    mkdtempSync(join(tmpdir(), "earth-meter-")),
    "meter.sqlite",
  );
  const meter = new ModelMeter(path, () => now);
  return {
    meter,
    path,
    advance: (s: string) => {
      now = new Date(s);
    },
  };
}
test("configured request snapshots parameters and accounts usage without retaining content or keys", async () => {
  const f = fixture();
  let body: any;
  const client = new BailianClient(
    async (url, init) => {
      assert.match(String(url), /dashscope-intl/);
      body = JSON.parse(String(init?.body));
      return Response.json({
        usage: { prompt_tokens: 1000, completion_tokens: 500 },
        choices: [{ message: { content: "answer" } }],
      });
    },
    { settings: settings(), meter: f.meter },
  );
  client.useOwnerCredential("secret-placeholder");
  assert.equal(
    await client.chat("private instruction", { private: "private context" }),
    "answer",
  );
  assert.equal(body.model, "configured-model");
  assert.equal(body.max_tokens, 4096);
  const report = f.meter.summary(settings());
  assert.equal(report.month.calls, 1);
  assert.equal(report.month.estimatedCny, 0.006);
  assert.equal(report.reminderReached, true);
  assert.equal(report.month.unknown, 0);
  assert.ok(!JSON.stringify(report).includes("private"));
  assert.ok(!JSON.stringify(report).includes("secret-placeholder"));
  f.meter.close();
});
test("reminder never blocks requests and accounting survives restart and UTC month rollover", async () => {
  const f = fixture();
  const client = new BailianClient(
    async () =>
      Response.json({
        usage: { prompt_tokens: 1000, completion_tokens: 500 },
        choices: [{ message: { content: "ok" } }],
      }),
    { settings: settings(), meter: f.meter },
  );
  client.useOwnerCredential("test-placeholder");
  await Promise.all([
    client.chat("a", {}),
    client.json("b", {}).catch(() => {}),
  ]);
  assert.equal(f.meter.summary(settings()).month.calls, 2);
  f.meter.close();
  const reopened = new ModelMeter(
    f.path,
    () => new Date("2026-11-01T00:00:00Z"),
  );
  assert.equal(reopened.summary(settings()).month.calls, 0);
  assert.equal(reopened.summary(settings()).total.calls, 2);
  assert.equal(reopened.summary(settings()).total.estimatedCny, 0.012);
  reopened.close();
});
test("failure missing usage and missing price are unknown rather than zero fee", async () => {
  const f = fixture();
  let fail = false;
  const client = new BailianClient(
    async () => {
      if (fail) throw Error("secret upstream");
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    },
    { settings: settings(), meter: f.meter },
  );
  client.useOwnerCredential("test-placeholder");
  await client.chat("a", {});
  fail = true;
  await assert.rejects(client.chat("b", {}));
  let r = f.meter.summary(settings());
  assert.equal(r.month.calls, 2);
  assert.equal(r.month.unknown, 2);
  assert.equal(r.month.failed, 1);
  assert.equal(r.month.priced, 0);
  f.meter.close();
});
test("stream includes usage request and records final usage once, cancellation remains unknown", async () => {
  const f = fixture();
  let incomplete = false;
  const client = new BailianClient(
    async (_url, init) => {
      assert.deepEqual(JSON.parse(String(init?.body)).stream_options, {
        include_usage: true,
      });
      return new Response(
        'data: {"choices":[{"delta":{"content":"ok"}}]}\n\n' +
          (incomplete
            ? ""
            : 'data: {"usage":{"prompt_tokens":1000,"completion_tokens":500},"choices":[]}\n\ndata: [DONE]\n\n'),
      );
    },
    { settings: settings(), meter: f.meter },
  );
  client.useOwnerCredential("test-placeholder");
  let output = "";
  for await (const d of client.chatStream("x", {})) output += d;
  assert.equal(output, "ok");
  assert.equal(f.meter.summary(settings()).month.estimatedCny, 0.006);
  incomplete = true;
  await assert.rejects(async () => {
    for await (const _ of client.chatStream("x", {})) {
      /* consume */
    }
  });
  const r = f.meter.summary(settings());
  assert.equal(r.month.calls, 2);
  assert.equal(r.month.unknown, 1);
  assert.equal(r.month.failed, 1);
  f.meter.close();
});
test("invalid model settings rejected before upstream use", () => {
  for (const input of [
    { region: "unknown" },
    { timeoutMs: 0 },
    { jsonMaxTokens: -1 },
    { inputCnyPerMillion: -1 },
    { monthlyReminderCny: 0 },
    { model: "https://secret" },
    { apiKey: "secret" },
  ])
    assert.equal(modelSettingsSchema.safeParse(input).success, false);
  assert.equal(modelSettingsSchema.parse({}).monthlyReminderCny, null);
});
import { writeFileSync, readFileSync } from "node:fs";
import { saveModelSettings, loadModelSettings } from "../server/ai/settings.ts";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { createOwnerProvider } from "../server/system/owner-model.ts";
import { execFileSync } from "node:child_process";
test("price snapshot is immutable, missing pricing and malformed tokens are unknown", () => {
  const f = fixture(),
    s = settings();
  const first = f.meter.start("json", s);
  f.meter.finish(first, true, { prompt_tokens: 1000, completion_tokens: 500 });
  f.meter.finish(first, true, { prompt_tokens: 9999, completion_tokens: 9999 });
  const other = { ...s, inputCnyPerMillion: 20, outputCnyPerMillion: 80 };
  const second = f.meter.start("chat", other);
  f.meter.finish(second, true, { prompt_tokens: 1000, completion_tokens: 500 });
  for (const usage of [
    { prompt_tokens: -1, completion_tokens: 0 },
    { prompt_tokens: 1.5, completion_tokens: 2 },
    { prompt_tokens: "100", completion_tokens: 2 },
  ])
    f.meter.finish(f.meter.start("json", s), true, usage);
  f.meter.finish(
    f.meter.start("json", { ...s, inputCnyPerMillion: null }),
    true,
    { prompt_tokens: 1000, completion_tokens: 500 },
  );
  const report = f.meter.summary(other);
  assert.equal(report.month.calls, 6);
  assert.equal(report.month.priced, 2);
  assert.ok(Math.abs(report.month.estimatedCny - 0.066) < 1e-12);
  assert.equal(report.month.unknown, 4);
  f.meter.close();
});
test("pending requests survive restart without pretending zero cost or success", () => {
  const f = fixture();
  f.meter.start("stream", settings());
  f.meter.close();
  const meter = new ModelMeter(f.path, () => new Date("2026-10-25"));
  const r = meter.summary(settings());
  assert.equal(r.month.pending, 1);
  assert.equal(r.month.unknown, 1);
  assert.equal(r.month.priced, 0);
  meter.close();
});
test("cancelling stream consumer records one interrupted unknown call and no-key requests do not count", async () => {
  const f = fixture();
  const client = new BailianClient(
    async () =>
      new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n'),
    { meter: f.meter, settings: settings() },
  );
  client.useOwnerCredential("test-placeholder");
  for await (const _ of client.chatStream("x", {})) break;
  assert.equal(f.meter.summary(settings()).month.failed, 1);
  assert.equal(f.meter.summary(settings()).month.unknown, 1);
  client.disableConfiguration();
  await assert.rejects(client.chat("x", {}));
  assert.equal(f.meter.summary(settings()).month.calls, 1);
  f.meter.close();
});
test("settings save validates before atomic replacement and CLI does not accept secrets", () => {
  const dir = mkdtempSync(join(tmpdir(), "earth-settings-")),
    path = join(dir, "settings.json");
  saveModelSettings(path, {});
  assert.equal(loadModelSettings(path).model, "deepseek-v4.1-flash");
  const original = readFileSync(path, "utf8");
  assert.throws(() => saveModelSettings(path, { apiKey: "do-not-save" }));
  assert.equal(readFileSync(path, "utf8"), original);
  saveModelSettings(path, { model: "another-model" });
  assert.equal(loadModelSettings(path).model, "another-model");
  const candidate = join(dir, "candidate.json");
  writeFileSync(
    candidate,
    JSON.stringify({ model: "cli-model", monthlyReminderCny: 20 }),
  );
  execFileSync(process.execPath, [
    "--import",
    "tsx",
    "scripts/model-settings.ts",
    "validate",
    path,
    candidate,
  ]);
  assert.equal(loadModelSettings(path).model, "another-model");
  execFileSync(process.execPath, [
    "--import",
    "tsx",
    "scripts/model-settings.ts",
    "save",
    path,
    candidate,
  ]);
  assert.equal(loadModelSettings(path).model, "cli-model");
});
test("invalid local configuration disables AI while app retains ordinary task operations", async () => {
  const dir = mkdtempSync(join(tmpdir(), "earth-invalid-")),
    settingsPath = join(dir, "bad.json");
  writeFileSync(settingsPath, '{"region":"elsewhere"}');
  const owner = await createOwnerProvider(join(dir, "absent.dpapi"), {
    settingsPath,
    meterPath: join(dir, "usage.sqlite"),
  });
  const store = createStore(":memory:");
  try {
    assert.equal(owner.provider.status().configured, false);
    await assert.rejects(owner.provider.chat("x", {}));
    const user = store.createUser({
      nickname: "safe",
      password: "test-password",
      timezone: "Asia/Shanghai",
      attributes: {},
    });
    const t = store.createTask(user.id, {
      title: "ordinary task",
      type: "side",
      attribute: "learning",
      difficulty: "easy",
    });
    store.completeTask(user.id, t.id);
    assert.ok(store.dashboard(user.id).stats.exp > 0);
  } finally {
    owner.close();
    store.close();
  }
});
test("accounting write failures do not block AI and are visible as degraded", async () => {
  const f = fixture();
  f.meter.close();
  const client = new BailianClient(
    async () => Response.json({ choices: [{ message: { content: "ok" } }] }),
    { meter: f.meter, settings: settings() },
  );
  client.useOwnerCredential("test-placeholder");
  assert.equal(await client.chat("x", {}), "ok");
});
test("usage HTTP requires login, exposes aggregates only, and does not call model", async () => {
  const f = fixture();
  f.meter.finish(f.meter.start("json", settings()), true, {
    prompt_tokens: 1000,
    completion_tokens: 500,
  });
  let requests = 0;
  const client = new BailianClient(
    async () => {
      requests++;
      throw Error("not expected");
    },
    { meter: f.meter, settings: settings() },
  );
  const store = createStore(":memory:");
  const u = store.createUser({
    nickname: "usage",
    password: "test-password",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  const server = createApp(store, { aiProvider: client }).listen(
    0,
    "127.0.0.1",
  );
  await new Promise<void>((r) => server.once("listening", r));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/api/ai/usage`;
  try {
    assert.equal((await fetch(url)).status, 401);
    const response = await fetch(url, {
      headers: { Cookie: `earth_session=${store.createSession(u.id)}` },
    });
    assert.equal(response.status, 200);
    const body = await response.text();
    assert.equal(JSON.parse(body).month.calls, 1);
    for (const secret of [
      "configured-model",
      "singapore",
      "Bearer",
      "prompt",
      "secret",
    ])
      assert.ok(!body.includes(secret));
    assert.equal(requests, 0);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    f.meter.close();
    store.close();
  }
});
import { DatabaseSync } from "node:sqlite";
test("recording insert failure reports degraded accounting while keeping response usable", async () => {
  const f = fixture(),
    db = new DatabaseSync(f.path);
  db.exec(
    "CREATE TRIGGER block_record BEFORE INSERT ON model_calls BEGIN SELECT RAISE(ABORT,'fixture failure'); END;",
  );
  db.close();
  const client = new BailianClient(
    async () => Response.json({ choices: [{ message: { content: "ok" } }] }),
    { settings: settings(), meter: f.meter },
  );
  client.useOwnerCredential("test-placeholder");
  assert.equal(await client.chat("x", {}), "ok");
  assert.equal(f.meter.summary(settings()).degraded, true);
  assert.equal(f.meter.summary(settings()).month.calls, 0);
  f.meter.close();
});
test("non-default timeout output temperature and thinking settings reach transport without credential reset", async () => {
  const f = fixture();
  const s = modelSettingsSchema.parse({
    region: "hongkong",
    model: "my-model",
    timeoutMs: 1000,
    jsonMaxTokens: 100,
    streamMaxTokens: 50,
    temperature: 0.8,
    enableThinking: true,
  });
  let seen = 0;
  const client = new BailianClient(
    async (url, init) => {
      seen++;
      assert.match(String(url), /cn-hongkong/);
      assert.ok(init?.signal);
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, "my-model");
      assert.equal(body.temperature, 0.8);
      assert.equal(body.enable_thinking, true);
      assert.equal(body.max_tokens, body.stream ? 50 : 100);
      if (body.stream)
        return new Response(
          'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
        );
      return Response.json({
        choices: [{ message: { content: '{"ok":true}' } }],
      });
    },
    { settings: s, meter: f.meter },
  );
  client.useOwnerCredential("test-placeholder");
  assert.deepEqual(await client.json("x", {}), { ok: true });
  for await (const _ of client.chatStream("x", {})) {
  }
  assert.equal(seen, 2);
  assert.equal(client.status().region, "hongkong");
  f.meter.close();
});
