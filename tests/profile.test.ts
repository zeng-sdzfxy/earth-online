import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { createStore } from "../server/store.ts";

function fixture() {
  const store = createStore(":memory:");
  const user = store.createUser({
    nickname: "原昵称",
    password: "profile-password-2026",
    timezone: "Asia/Shanghai",
    attributes: {},
  });
  return { store, id: user.id };
}
test("profile update saves real identity atomically and rejects stale revisions", () => {
  const { store, id } = fixture();
  try {
    const before = store.dashboard(id).stats;
    assert.equal(store.profile.read(id).revision, 0);
    const p = store.profile.update(id, {
      revision: 0,
      nickname: " 新昵称 ",
      bio: "个人简介",
    });
    assert.equal(p.nickname, "新昵称");
    assert.equal(p.bio, "个人简介");
    assert.equal(store.getUser(id).nickname, "新昵称");
    assert.throws(() =>
      store.profile.update(id, { revision: 0, nickname: "覆盖", bio: "" }),
    );
    assert.equal(store.profile.read(id).nickname, "新昵称");
    assert.deepEqual(store.dashboard(id).stats, before);
  } finally {
    store.close();
  }
});
test("invalid owner, overlong and unknown profile fields are rejected", () => {
  const { store, id } = fixture();
  try {
    assert.throws(() => store.profile.read("unknown"));
    for (const input of [
      { nickname: "", bio: "" },
      { nickname: "x", bio: "x".repeat(301) },
      { nickname: "x", bio: "", timezone: "UTC" },
    ])
      assert.throws(() => store.profile.update(id, { revision: 0, ...input }));
    assert.equal(store.profile.read(id).revision, 0);
  } finally {
    store.close();
  }
});
test("avatar is decoded, normalized, metadata-free, and revision protected", async () => {
  const { store, id } = fixture();
  try {
    const png = await sharp({
      create: { width: 1200, height: 1100, channels: 3, background: "purple" },
    })
      .png()
      .toBuffer();
    const p = await store.profile.setAvatar(id, 0, png, "image/png");
    assert.equal(p.revision, 1);
    assert.ok(p.avatarUrl);
    const meta = await sharp(store.profile.avatar(id)).metadata();
    assert.ok(meta.width! <= 1024);
    assert.ok(!meta.exif);
    await assert.rejects(store.profile.setAvatar(id, 0, png, "image/png"));
    store.profile.removeAvatar(id, 1);
    assert.equal(store.profile.read(id).avatarUrl, null);
  } finally {
    store.close();
  }
});
test("disguised SVG, broken data and oversized avatar never replace previous state", async () => {
  const { store, id } = fixture();
  try {
    for (const [data, type] of [
      [Buffer.from("<svg/>"), "image/png"],
      [Buffer.from("broken"), "image/jpeg"],
      [Buffer.alloc(8 * 1024 * 1024 + 1), "image/png"],
    ] as const)
      await assert.rejects(store.profile.setAvatar(id, 0, data, type));
    assert.equal(store.profile.read(id).revision, 0);
  } finally {
    store.close();
  }
});
test("profile is included in owner export and account reset", () => {
  const { store, id } = fixture();
  try {
    store.profile.update(id, {
      revision: 0,
      nickname: "昵称",
      bio: "保留的简介",
    });
    assert.equal(store.exportData(id).tables.user_profiles.length, 1);
    store.resetAccount(id);
    assert.equal(store.initialized(), false);
  } finally {
    store.close();
  }
});
