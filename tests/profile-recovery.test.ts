import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.ts";
import { migrations, runMigrations } from "../server/db/migrations.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
test("v26 to v27 only appends personal profile and preserves all previous rows", () => {
  const db = new DatabaseSync(":memory:");
  try {
    runMigrations(db, migrations.slice(0, 26));
    const names = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
      )
      .all()
      .map((x) => String(x.name));
    const before = names.map((n) => db.prepare(`SELECT * FROM ${n}`).all());
    assert.deepEqual(runMigrations(db, migrations.slice(0, 27)), {
      from: 26,
      to: 27,
      applied: [27],
    });
    names.forEach((n, i) =>
      assert.deepEqual(
        n === "schema_versions"
          ? db.prepare(`SELECT * FROM ${n} WHERE version<=26`).all()
          : db.prepare(`SELECT * FROM ${n}`).all(),
        before[i],
      ),
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) n FROM user_profiles").get()?.n,
      0,
    );
  } finally {
    db.close();
  }
});
test("nickname, bio and actual avatar survive restart and encrypted recovery with old password", async () => {
  const dir = `artifacts/p009/recovery-${randomUUID()}`;
  mkdirSync(dir, { recursive: true });
  const path = dir + "/source.sqlite";
  let store = createStore(path);
  try {
    const user = store.createUser({
      nickname: "原名",
      password: "persist-profile-test",
      timezone: "Asia/Shanghai",
      attributes: { learning: 0 },
    });
    store.profile.update(user.id, {
      revision: 0,
      nickname: "新名",
      bio: "保留简介",
    });
    const avatar = await sharp({
      create: { width: 100, height: 100, channels: 3, background: "purple" },
    })
      .png()
      .toBuffer();
    await store.profile.setAvatar(user.id, 1, avatar, "image/png");
    const expected = store.profile.read(user.id),
      bytes = store.profile.avatar(user.id);
    store.close();
    store = createStore(path);
    assert.deepEqual(store.profile.read(user.id), expected);
    assert.deepEqual(store.profile.avatar(user.id), bytes);
    await createBackup(path, dir + "/backup.eobackup", "backup-profile-test");
    const restored = await restoreBackup(
      dir + "/backup.eobackup",
      dir + "/restored",
      "backup-profile-test",
    );
    const copy = createStore(restored.databasePath);
    try {
      assert.equal(copy.authenticate("persist-profile-test")?.id, user.id);
      assert.deepEqual(copy.profile.read(user.id), expected);
      assert.deepEqual(copy.profile.avatar(user.id), bytes);
    } finally {
      copy.close();
    }
  } finally {
    store.close();
  }
});
