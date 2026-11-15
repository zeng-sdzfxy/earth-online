import type { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { User } from "../../src/shared.ts";
import type { PersonalProfile } from "../../src/profile/contracts.ts";
const input = z
  .object({
    revision: z.number().int().nonnegative(),
    nickname: z.string().trim().min(1).max(24),
    bio: z.string().trim().max(300),
  })
  .strict();
export function createProfile(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => User;
    rename: (id: string, name: string) => void;
    transaction: <T>(f: () => T) => T;
  },
) {
  function row(id: string) {
    return db
      .prepare("SELECT bio,avatar,revision FROM user_profiles WHERE user_id=?")
      .get(id) as
      { bio: string; avatar: string | null; revision: number } | undefined;
  }
  function read(id: string): PersonalProfile {
    const user = deps.requireUser(id),
      p = row(id);
    return {
      nickname: user.nickname,
      bio: p?.bio ?? "",
      timezone: user.timezone,
      createdAt: user.created_at,
      revision: p?.revision ?? 0,
      avatarUrl: p?.avatar ? `/api/profile/avatar?v=${p.revision}` : null,
    };
  }
  function write(
    id: string,
    revision: number,
    change: (p: {
      bio: string;
      avatar: string | null;
      revision: number;
    }) => void,
  ) {
    return deps.transaction(() => {
      const original = read(id);
      if (original.revision !== revision)
        throw new DomainError("资料已在其他页面更新，请重新加载后再编辑", 409);
      const p = row(id) ?? { bio: "", avatar: null, revision: 0 };
      change(p);
      db.prepare(
        "INSERT INTO user_profiles(user_id,bio,avatar,revision) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio,avatar=excluded.avatar,revision=excluded.revision",
      ).run(id, p.bio, p.avatar, p.revision + 1);
      return read(id);
    });
  }
  return {
    read,
    update(id: string, value: unknown) {
      const v = input.parse(value);
      return write(id, v.revision, (p) => {
        deps.rename(id, v.nickname);
        p.bio = v.bio;
      });
    },
    avatar(id: string) {
      read(id);
      const value = row(id)?.avatar;
      if (!value) throw new DomainError("尚未设置头像", 404);
      return Buffer.from(value, "base64");
    },
    async setAvatar(id: string, revision: number, data: Buffer, mime: string) {
      read(id);
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
        !data.length ||
        data.length > 8 * 1024 * 1024
      )
        throw new DomainError("头像须为8MB以内的JPG、PNG或WebP");
      let avatar: Buffer;
      try {
        const image = sharp(data, {
          limitInputPixels: 25_000_000,
          failOn: "warning",
        });
        const meta = await image.metadata();
        if (
          !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
          (meta.pages ?? 1) > 1
        )
          throw new Error();
        avatar = await image
          .rotate()
          .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 85 })
          .toBuffer();
      } catch {
        throw new DomainError("无法读取头像，请选择有效的静态照片");
      }
      return write(id, revision, (p) => {
        p.avatar = avatar.toString("base64");
      });
    },
    removeAvatar(id: string, revision: number) {
      return write(id, revision, (p) => {
        p.avatar = null;
      });
    },
  };
}
