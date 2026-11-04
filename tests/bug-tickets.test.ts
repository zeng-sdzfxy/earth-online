import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==";
const fields = () => ({
  title: "合成按钮无法保存",
  steps: "1. 打开设置 2. 点击保存",
  expected: "应显示保存成功",
  actual: "按钮没有响应",
  appVersion: "0.1.0 开发版（本人填报）",
  environment: "合成Windows/Chromium",
  redactedLog: "",
});
function fixture() {
  mkdirSync("artifacts/bug-tickets", { recursive: true });
  const path = `artifacts/bug-tickets/${randomUUID()}.sqlite`,
    store = createStore(path),
    user = store.createUser({
      nickname: "Tickets test",
      password: "Tickets-test-2026",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    }),
    db = new DatabaseSync(path);
  const write = (operation: unknown, key = randomUUID()) =>
    store.bugTickets.write(user.id, { requestKey: key, operation });
  const create = (attachments: unknown[] = []) =>
    write({
      kind: "create",
      fields: fields(),
      attachments,
      consent: true,
      mediaConsent: attachments.length > 0,
    });
  return {
    path,
    store,
    user,
    db,
    write,
    create,
    detail: (id: string) => store.bugTickets.detail(user.id, id),
    close() {
      db.close();
      store.close();
    },
  };
}
test("tickets are LV1 read only before creation and create leaves all other private business data intact", () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "INSERT INTO system_profiles(user_id,answers_json,assessment_json,updated_at) VALUES(?,'broken private answers','broken private assessment','now')",
      )
      .run(f.user.id);
    const before = f.store.exportData(f.user.id).tables;
    assert.equal(f.store.bugTickets.list(f.user.id).tickets.length, 0);
    assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    const r = f.create(),
      d = f.detail(r.id);
    assert.equal(d.revision, 1);
    assert.equal(d.status, "open");
    assert.deepEqual(d.fields, fields());
    assert.equal(d.versions.length, 1);
    assert.equal(d.versions[0].schemaVersion, 23);
    const after = f.store.exportData(f.user.id).tables;
    for (const name in before)
      if (!name.startsWith("bug_ticket"))
        assert.deepEqual(after[name], before[name], name);
  } finally {
    f.close();
  }
});
test("body log and attachments require separate confirmation and strict fields", () => {
  const f = fixture();
  try {
    for (const operation of [
      {
        kind: "create",
        fields: fields(),
        attachments: [],
        consent: false,
        mediaConsent: false,
      },
      {
        kind: "create",
        fields: { ...fields(), redactedLog: "普通脱敏日志" },
        attachments: [],
        consent: true,
        mediaConsent: false,
      },
      {
        kind: "create",
        fields: fields(),
        attachments: [
          { name: "screen.png", mediaType: "image/png", base64: png },
        ],
        consent: true,
        mediaConsent: false,
      },
      {
        kind: "create",
        fields: { ...fields(), actual: "" },
        attachments: [],
        consent: true,
        mediaConsent: false,
      },
      {
        kind: "create",
        fields: fields(),
        attachments: [],
        consent: true,
        mediaConsent: false,
        reward: 999,
      },
    ])
      assert.throws(() => f.write(operation));
    assert.equal(f.store.bugTickets.list(f.user.id).tickets.length, 0);
  } finally {
    f.close();
  }
});
test("PNG and UTF8 attachments are private exact bytes, frozen and participate in export", () => {
  const f = fixture();
  try {
    const text = Buffer.from(
        "已检查的合成日志\nerror: render unavailable",
        "utf8",
      ),
      r = f.create([
        { name: "合成截图.png", mediaType: "image/png", base64: png },
        {
          name: "sanitized.log",
          mediaType: "text/plain",
          base64: text.toString("base64"),
        },
      ]),
      d = f.detail(r.id);
    assert.equal(d.attachments.length, 2);
    assert.ok(!("base64" in d.attachments[0]));
    const a = f.store.bugTickets.attachment(
      f.user.id,
      r.id,
      d.attachments[0].id,
    );
    assert.deepEqual(a.data, Buffer.from(png, "base64"));
    assert.equal(a.byteLength, a.data.length);
    const log = f.store.bugTickets.attachment(
      f.user.id,
      r.id,
      d.attachments[1].id,
    );
    assert.deepEqual(log.data, text);
    assert.equal(
      f.store.exportData(f.user.id).tables.bug_ticket_attachments.length,
      2,
    );
    assert.throws(() =>
      f.store.bugTickets.attachment("missing", r.id, d.attachments[0].id),
    );
    assert.throws(() =>
      f.store.bugTickets.attachment(
        f.user.id,
        randomUUID(),
        d.attachments[0].id,
      ),
    );
  } finally {
    f.close();
  }
});
test("invalid PNG, forged base64, traversal names, oversized and binary text cannot be stored", () => {
  const f = fixture();
  try {
    for (const file of [
      {
        name: "token=synthetic-secret.png",
        mediaType: "image/png",
        base64: png,
      },
      { name: "../secret.png", mediaType: "image/png", base64: png },
      {
        name: "bad.png",
        mediaType: "image/png",
        base64: Buffer.from("<svg onload=evil>").toString("base64"),
      },
      { name: "bad.txt", mediaType: "text/plain", base64: "!!!!" },
      {
        name: "bad.log",
        mediaType: "text/plain",
        base64: Buffer.from([0xff, 0, 0]).toString("base64"),
      },
      {
        name: "large.log",
        mediaType: "text/plain",
        base64: Buffer.alloc(262145, 65).toString("base64"),
      },
      {
        name: "bad.html",
        mediaType: "text/html",
        base64: Buffer.from("text").toString("base64"),
      },
    ])
      assert.throws(() => f.create([file]));
    const damaged = Buffer.from(png, "base64");
    damaged[40] ^= 1;
    assert.throws(() =>
      f.create([
        {
          name: "broken.png",
          mediaType: "image/png",
          base64: damaged.toString("base64"),
        },
      ]),
    );
    assert.equal(f.store.bugTickets.list(f.user.id).tickets.length, 0);
  } finally {
    f.close();
  }
});
test("common secrets and full archive markers are refused without persisting or echoing content", () => {
  const f = fixture();
  try {
    for (const log of [
      "password=synthetic-sensitive-value",
      "Authorization: Bearer synthetic-token-123456789",
      "-----BEGIN PRIVATE KEY-----",
      '{"answers_json":{"private":true}}',
    ]) {
      assert.throws(
        () =>
          f.write({
            kind: "create",
            fields: { ...fields(), redactedLog: log },
            attachments: [],
            consent: true,
            mediaConsent: true,
          }),
        (e) =>
          e instanceof Error &&
          !e.message.includes("synthetic-sensitive-value"),
      );
      assert.throws(() =>
        f.create([
          {
            name: "sanitized.txt",
            mediaType: "text/plain",
            base64: Buffer.from(log).toString("base64"),
          },
        ]),
      );
    }
    assert.equal(f.store.bugTickets.list(f.user.id).tickets.length, 0);
  } finally {
    f.close();
  }
});
test("corrections and personal status changes preserve prior versions and frozen attachments", () => {
  const f = fixture();
  try {
    const r = f.create([
        { name: "screen.png", mediaType: "image/png", base64: png },
      ]),
      first = f.detail(r.id);
    f.write({
      kind: "revise",
      id: r.id,
      revision: 1,
      fields: { ...fields(), steps: "修正后的完整复现步骤" },
      note: "补充遗漏步骤",
      consent: true,
      mediaConsent: false,
    });
    f.write({
      kind: "status",
      id: r.id,
      revision: 2,
      status: "verifying",
      note: "本人改动后等待实际验证",
    });
    f.write({
      kind: "status",
      id: r.id,
      revision: 3,
      status: "closed",
      note: "本人验证后关闭",
    });
    f.write({
      kind: "status",
      id: r.id,
      revision: 4,
      status: "open",
      note: "发现再次出现，重新排查",
    });
    const d = f.detail(r.id);
    assert.equal(d.revision, 5);
    assert.equal(d.status, "open");
    assert.deepEqual(d.attachments, first.attachments);
    assert.deepEqual(d.versions[0].fields, first.fields);
    assert.equal(d.versions[1].note, "补充遗漏步骤");
    assert.equal(d.versions[3].status, "closed");
  } finally {
    f.close();
  }
});
test("stale revision and UUID collisions cannot duplicate or overwrite ticket versions", () => {
  const f = fixture();
  try {
    const operation = {
        kind: "create",
        fields: fields(),
        attachments: [],
        consent: true,
        mediaConsent: false,
      },
      key = randomUUID(),
      r = f.write(operation, key);
    assert.deepEqual(f.write(operation, key), r);
    assert.throws(() =>
      f.write(
        { ...operation, fields: { ...fields(), title: "不同内容" } },
        key,
      ),
    );
    const status = {
        kind: "status",
        id: r.id,
        revision: 1,
        status: "investigating",
        note: "本人开始排查",
      },
      statusKey = randomUUID(),
      result = f.write(status, statusKey);
    assert.deepEqual(f.write(status, statusKey), result);
    assert.throws(() => f.write({ ...status, status: "closed" }));
    assert.equal(f.detail(r.id).versions.length, 2);
  } finally {
    f.close();
  }
});
test("attachment, first version and audit failures roll back the entire creation", () => {
  for (const table of [
    "bug_ticket_attachments",
    "bug_ticket_versions",
    "bug_ticket_operations",
  ]) {
    const f = fixture();
    try {
      const before = f.store.exportData(f.user.id).tables;
      f.db.exec(
        `CREATE TRIGGER ticket_fault BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT,'fault'); END`,
      );
      assert.throws(() =>
        f.create([{ name: "screen.png", mediaType: "image/png", base64: png }]),
      );
      assert.deepEqual(f.store.exportData(f.user.id).tables, before);
    } finally {
      f.close();
    }
  }
});

test("large valid text attachments and owner byte cap preserve room for no-file tickets", () => {
  const f = fixture();
  try {
    const file = {
      name: "sanitized.log",
      mediaType: "text/plain",
      base64: Buffer.alloc(262144, 65).toString("base64"),
    };
    for (let i = 0; i < 16; i++) f.create([file, file]);
    assert.throws(
      () =>
        f.create([{ ...file, base64: Buffer.from("more").toString("base64") }]),
      /8MiB/,
    );
    const r = f.create();
    assert.equal(f.detail(r.id).attachments.length, 0);
    assert.equal(f.store.bugTickets.list(f.user.id).tickets.length, 17);
  } finally {
    f.close();
  }
});
test("50-ticket limit and 20-version limit still allow final personal closure and reads", () => {
  const f = fixture();
  try {
    const r = f.create();
    for (let v = 1; v < 20; v++)
      f.write({
        kind: "status",
        id: r.id,
        revision: v,
        status: v % 2 ? "investigating" : "open",
        note: "本人排查标记",
      });
    assert.throws(
      () =>
        f.write({
          kind: "revise",
          id: r.id,
          revision: 20,
          fields: fields(),
          note: "停止新正文",
          consent: true,
          mediaConsent: false,
        }),
      /20/,
    );
    f.write({
      kind: "status",
      id: r.id,
      revision: 20,
      status: "closed",
      note: "达到上限后本人最后关闭",
    });
    assert.equal(f.detail(r.id).revision, 21);
    assert.throws(
      () =>
        f.write({
          kind: "status",
          id: r.id,
          revision: 21,
          status: "open",
          note: "不能继续重开",
        }),
      /20/,
    );
    for (let i = 1; i < 50; i++) f.create();
    assert.throws(() => f.create(), /50/);
    assert.equal(f.store.bugTickets.list(f.user.id).tickets.length, 50);
    assert.equal(f.detail(r.id).status, "closed");
  } finally {
    f.close();
  }
});
test("revision audit failure preserves original fields and corrupt stored bytes cannot be downloaded", () => {
  const f = fixture();
  try {
    const r = f.create([
        { name: "screen.png", mediaType: "image/png", base64: png },
      ]),
      before = f.detail(r.id);
    f.db.exec(
      "CREATE TRIGGER revision_fault BEFORE INSERT ON bug_ticket_operations BEGIN SELECT RAISE(ABORT,'fault'); END",
    );
    assert.throws(() =>
      f.write({
        kind: "revise",
        id: r.id,
        revision: 1,
        fields: { ...fields(), title: "不能部分修改" },
        note: "故障回滚",
        consent: true,
        mediaConsent: false,
      }),
    );
    assert.deepEqual(f.detail(r.id), before);
    f.db
      .prepare(
        "UPDATE bug_ticket_attachments SET base64='QQ==' WHERE ticket_id=?",
      )
      .run(r.id);
    assert.throws(
      () =>
        f.store.bugTickets.attachment(
          f.user.id,
          r.id,
          before.attachments[0].id,
        ),
      /完整性/,
    );
  } finally {
    f.close();
  }
});
test("v21 upgrade and encrypted restore retain original password, frozen versions and attachment bytes", async () => {
  const { runMigrations, migrations } =
      await import("../server/db/migrations.ts"),
    { createBackup, restoreBackup } =
      await import("../server/recovery/service.ts");
  const oldPath = `artifacts/bug-tickets/old-${randomUUID()}.sqlite`,
    oldDb = new DatabaseSync(oldPath);
  runMigrations(
    oldDb,
    migrations.filter((m) => m.version <= 21),
  );
  oldDb.exec(
    "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES('old','Old','unchanged','UTC','2020-01-01')",
  );
  oldDb.close();
  const old = createStore(oldPath);
  try {
    assert.equal(old.readiness().schemaVersion, 23);
    assert.equal(old.bugTickets.list("old").tickets.length, 0);
    const c = new DatabaseSync(oldPath);
    assert.equal(
      c.prepare("SELECT password_hash FROM users").get()!.password_hash,
      "unchanged",
    );
    c.close();
  } finally {
    old.close();
  }
  const f = fixture();
  try {
    const r = f.create([
      { name: "screen.png", mediaType: "image/png", base64: png },
    ]);
    f.write({
      kind: "status",
      id: r.id,
      revision: 1,
      status: "investigating",
      note: "本人恢复后继续排查",
    });
    const before = f.store.exportData(f.user.id).tables,
      bundle = `artifacts/bug-tickets/${randomUUID()}.eobak`;
    await createBackup(f.path, bundle, "Tickets-backup-2026");
    const restored = await restoreBackup(
        bundle,
        `artifacts/bug-tickets/restored-${randomUUID()}`,
        "Tickets-backup-2026",
      ),
      store = createStore(restored.databasePath);
    try {
      assert.equal(store.authenticate("Tickets-test-2026")?.id, f.user.id);
      assert.deepEqual(store.exportData(f.user.id).tables, before);
      const d = store.bugTickets.detail(f.user.id, r.id);
      assert.equal(d.revision, 2);
      assert.deepEqual(
        store.bugTickets.attachment(f.user.id, r.id, d.attachments[0].id).data,
        Buffer.from(png, "base64"),
      );
    } finally {
      store.close();
    }
    const reopened = createStore(f.path);
    try {
      assert.deepEqual(
        reopened.bugTickets.detail(f.user.id, r.id),
        f.detail(r.id),
      );
    } finally {
      reopened.close();
    }
  } finally {
    f.close();
  }
});
test("ticket HTTP is private same-origin no-store, supports scoped large uploads and never calls models", async () => {
  const { createApp } = await import("../server/app.ts"),
    f = fixture();
  let calls = 0;
  const app = createApp(f.store, {
    aiProvider: {
      status: () => ({
        configured: true,
        model: "test",
        region: "test",
        source: "test",
      }),
      chat: async () => {
        calls++;
        throw Error("no AI");
      },
      json: async () => {
        calls++;
        throw Error("no AI");
      },
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  const port = (server.address() as { port: number }).port,
    base = `http://127.0.0.1:${port}`,
    cookie = `earth_session=${f.store.createSession(f.user.id)}`;
  try {
    assert.equal((await fetch(base + "/api/bug-tickets")).status, 401);
    const op = {
        kind: "create",
        fields: fields(),
        attachments: [
          {
            name: "large.log",
            mediaType: "text/plain",
            base64: Buffer.alloc(150000, 65).toString("base64"),
          },
        ],
        consent: true,
        mediaConsent: true,
      },
      body = { requestKey: randomUUID(), operation: op };
    const post = (data: unknown, origin = base) =>
      fetch(base + "/api/bug-tickets", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    assert.equal((await post(body, "https://foreign.example")).status, 403);
    const created = await post(body);
    assert.equal(created.status, 200, await created.clone().text());
    const result = await created.json(),
      d = f.detail(result.id),
      url =
        base +
        `/api/bug-tickets/${result.id}/attachments/${d.attachments[0].id}`;
    assert.equal((await fetch(url)).status, 401);
    const file = await fetch(url, { headers: { cookie } });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("cache-control"), "no-store");
    assert.equal(file.headers.get("x-content-type-options"), "nosniff");
    assert.ok(
      file.headers.get("content-disposition")?.startsWith("attachment;"),
    );
    assert.equal((await file.arrayBuffer()).byteLength, 150000);
    assert.equal(
      (
        await post({
          ...body,
          requestKey: randomUUID(),
          operation: { ...op, files: "not allowed" },
        })
      ).status,
      400,
    );
    const oversized = await fetch(base + "/api/bug-tickets", {
      method: "POST",
      headers: { cookie, origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ padding: "x".repeat(1100000) }),
    });
    assert.equal(oversized.status, 413);
    const other = await fetch(base + "/api/feedback", {
      method: "POST",
      headers: { cookie, origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "suggestion", content: "x".repeat(150000) }),
    });
    assert.equal(other.status, 413);
    assert.equal(calls, 0);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    f.close();
  }
});

test("content and media confirmation are retained with the exact submitted version", () => {
  const f = fixture();
  try {
    const r = f.create([
      { name: "screen.png", mediaType: "image/png", base64: png },
    ]);
    assert.deepEqual(f.detail(r.id).versions[0].consent, {
      body: true,
      media: true,
    });
    f.write({
      kind: "status",
      id: r.id,
      revision: 1,
      status: "investigating",
      note: "状态记录不追加媒体授权",
    });
    assert.equal(f.detail(r.id).versions[1].consent, null);
  } finally {
    f.close();
  }
});
