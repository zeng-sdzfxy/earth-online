import {
  randomUUID,
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { User } from "../../src/shared.ts";
import { DomainError } from "../domain/error.ts";
interface Registration {
  nickname: string;
  password: string;
  timezone: string;
  attributes: Record<string, number>;
}
interface Dependencies {
  clock: () => Date;
  transaction: <T>(operation: () => T) => T;
  initialize: (id: string, attributes: Record<string, number>) => void;
}
// Identity owns credentials and sessions. Domain initialization joins registration;
// it cannot commit separately or expose the password/session storage to a caller.
export function createIdentity(db: DatabaseSync, dependencies: Dependencies) {
  const { clock, transaction, initialize } = dependencies,
    stamp = () => clock().toISOString();
  function initialized() {
    return !!db.prepare("SELECT id FROM users LIMIT 1").get();
  }
  function getUser(id: string): User {
    const user = db
      .prepare("SELECT id,nickname,timezone,created_at FROM users WHERE id=?")
      .get(id) as User | undefined;
    if (!user) throw new DomainError("请重新登录", 401);
    return user;
  }
  const digest = (token: string) =>
    createHash("sha256").update(token).digest("hex");
  return {
    rename(id: string, nickname: string) {
      getUser(id);
      db.prepare("UPDATE users SET nickname=? WHERE id=?").run(nickname, id);
    },
    initialized,
    getUser,
    createUser(input: Registration): User {
      return transaction(() => {
        if (initialized()) throw new DomainError("系统已经初始化，请登录", 409);
        const nickname = input.nickname.trim();
        if (!nickname || nickname.length > 24)
          throw new DomainError("昵称须为 1–24 字");
        if (input.password.length < 10 || input.password.length > 128)
          throw new DomainError("密码须为 10–128 位");
        try {
          if (input.timezone.length > 80) throw new Error();
          new Intl.DateTimeFormat("en", { timeZone: input.timezone });
        } catch {
          throw new DomainError("无效时区");
        }
        const salt = randomBytes(16).toString("hex"),
          hash = scryptSync(input.password, salt, 64).toString("hex"),
          id = randomUUID();
        db.prepare(
          "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES(?,?,?,?,?)",
        ).run(id, nickname, `${salt}:${hash}`, input.timezone, stamp());
        initialize(id, input.attributes);
        return getUser(id);
      });
    },
    authenticate(password: string): User | null {
      const user = db
        .prepare("SELECT id,password_hash FROM users LIMIT 1")
        .get() as { id: string; password_hash: string } | undefined;
      if (!user || !/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(user.password_hash))
        return null;
      const [salt, expected] = user.password_hash.split(":");
      if (
        !timingSafeEqual(
          scryptSync(password, salt, 64),
          Buffer.from(expected, "hex"),
        )
      )
        return null;
      return getUser(user.id);
    },
    createSession(userId: string) {
      getUser(userId);
      const token = randomBytes(32).toString("hex");
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(token),
        userId,
        new Date(clock().getTime() + 7 * 86400000).toISOString(),
      );
      return token;
    },
    sessionUser(token: string): User | null {
      const session = db
        .prepare(
          "SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?",
        )
        .get(digest(token), stamp()) as { user_id: string } | undefined;
      return session ? getUser(session.user_id) : null;
    },
    revokeSession(token: string) {
      db.prepare("DELETE FROM sessions WHERE token_hash=?").run(digest(token));
    },
  };
}
