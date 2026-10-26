import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { DomainError } from "./domain/error.ts";
import type { Store } from "./store.ts";

const confirmation = z.literal("重新觉醒");
export const resetPrepareInput = z
  .object({
    password: z.string().min(1).max(128),
    confirmation,
  })
  .strict();
export const resetCommitInput = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    confirmation,
  })
  .strict();

// Password verification and the final irreversible action are separate requests.
// Nonces stay in memory, expire on restart, and are bound to one live session.
export function createAccountReset(
  store: Pick<Store, "sessionUser" | "authenticate" | "resetAccount">,
  clock: () => number = Date.now,
) {
  const pending = new Map<
    string,
    { userId: string; session: string; expires: number }
  >();
  const failures = new Map<string, { count: number; until: number }>();
  const digest = (value: string) =>
    createHash("sha256").update(value).digest("hex");
  function prune() {
    const now = clock();
    for (const [key, value] of pending)
      if (value.expires <= now) pending.delete(key);
    for (const [key, value] of failures)
      if (value.until <= now) failures.delete(key);
  }
  function userFor(session: string) {
    const user = store.sessionUser(session);
    if (!user) throw new DomainError("请先登录原账号", 401);
    return user;
  }
  return {
    prepare(session: string, input: unknown) {
      const user = userFor(session);
      const value = resetPrepareInput.parse(input);
      prune();
      const failure = failures.get(user.id);
      if (failure && failure.count >= 5)
        throw new DomainError("密码确认尝试过于频繁，请 15 分钟后重试", 429);
      if (store.authenticate(value.password)?.id !== user.id) {
        failures.set(user.id, {
          count: (failure?.count ?? 0) + 1,
          until: failure?.until ?? clock() + 15 * 60_000,
        });
        throw new DomainError("原账号密码不正确，尚未清除任何数据", 401);
      }
      failures.delete(user.id);
      const sessionKey = digest(session);
      for (const [key, entry] of pending)
        if (entry.session === sessionKey) pending.delete(key);
      if (pending.size >= 128)
        throw new DomainError("确认申请过多，请稍后重试", 429);
      const token = randomBytes(32).toString("hex");
      const expires = clock() + 60_000;
      pending.set(digest(token), {
        userId: user.id,
        session: sessionKey,
        expires,
      });
      return { token, expiresAt: new Date(expires).toISOString() };
    },
    commit(session: string, input: unknown) {
      const user = userFor(session);
      const value = resetCommitInput.parse(input);
      prune();
      const key = digest(value.token);
      const entry = pending.get(key);
      if (
        !entry ||
        entry.userId !== user.id ||
        entry.session !== digest(session)
      )
        throw new DomainError("重置确认已失效，请重新验证原密码", 409);
      // Synchronous transaction revalidates the exact account and deletes all
      // dependent rows. A failure leaves both the account and nonce retryable.
      store.resetAccount(user.id);
      for (const [nonce, candidate] of pending)
        if (candidate.userId === user.id) pending.delete(nonce);
      failures.delete(user.id);
      return { ok: true as const };
    },
  };
}
