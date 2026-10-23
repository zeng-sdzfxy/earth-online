import { createGoals } from "./goals/service.ts";
import { createReports } from "./reports/service.ts";
import { createAchievements } from "./achievements/service.ts";
import { createQuestPublisher } from "./tasks/publishing.ts";
import { createLedger } from "./ledger/service.ts";
import { createTaskOperations } from "./tasks/service.ts";
import { createRewards } from "./rewards/service.ts";
import { DomainError } from "./domain/error.ts";
export { DomainError } from "./domain/error.ts";
import { createSkills } from "./skills/service.ts";
import { DatabaseSync } from "node:sqlite";
import {
  randomUUID,
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { migrateDatabase } from "./db/migrations.ts";
import { systemRepository } from "./system/repository.ts";
import { ATTRIBUTES, dateInZone } from "./domain/rules.ts";
import type { Dashboard, User } from "../src/shared.ts";

export function createStore(
  path: string,
  clock: () => Date = () => new Date(),
) {
  const db = new DatabaseSync(path);
  try {
    migrateDatabase(db);
  } catch (error) {
    db.close();
    throw error;
  }
  const stamp = () => clock().toISOString();
  type Params = (string | number | null)[];
  function all<T>(sql: string, ...params: Params): T[] {
    return db.prepare(sql).all(...params) as unknown as T[];
  }
  function one<T>(sql: string, ...params: Params): T | undefined {
    return db.prepare(sql).get(...params) as unknown as T | undefined;
  }
  const run = (sql: string, ...params: Params) =>
    db.prepare(sql).run(...params);
  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function getUser(id: string): User {
    const user = one<User>(
      "SELECT id,nickname,timezone,created_at FROM users WHERE id=?",
      id,
    );
    if (!user) throw new DomainError("请重新登录", 401);
    return user;
  }
  const today = (id: string) => dateInZone(clock(), getUser(id).timezone);
  const ledger = createLedger(db, { requireUser: getUser, clock, today });
  const balance = ledger.balance;
  const reports = createReports(db, { requireUser: getUser, clock, ledger });
  const achievements = createAchievements(db, { requireUser: getUser, clock });
  const skills = createSkills(db, getUser, clock);
  const rewards = createRewards(db, {
    requireUser: getUser,
    clock,
    transaction,
    balance,
    debit: ledger.debitRedemption,
  });
  const tasks = createTaskOperations(db, {
    requireUser: getUser,
    clock,
    today,
    transaction,
    awardCompletion: ledger.awardCompletion,
    reverseCompletion: ledger.reverseCompletion,
    refreshAchievements: achievements.refresh,
  });
  const system = systemRepository(db, clock);
  const goals = createGoals(db, {
    requireUser: getUser,
    clock,
    transaction,
    profile: system.profile,
    approve: system.approve,
  });
  const issueQuests = createQuestPublisher(db, {
    clock,
    today,
    transaction,
    profile: system.profile,
    message: system.message,
  });
  const store = {
    issueQuests,
    system,
    approveSystemRoute: goals.approveRoute,
    close() {
      db.close();
    },
    initialized() {
      return !!one("SELECT id FROM users LIMIT 1");
    },
    getUser,
    createUser(input: {
      nickname: string;
      password: string;
      timezone: string;
      attributes: Record<string, number>;
    }) {
      return transaction(() => {
        if (store.initialized())
          throw new DomainError("系统已经初始化，请登录", 409);
        const salt = randomBytes(16).toString("hex");
        const hash = scryptSync(input.password, salt, 64).toString("hex");
        const id = randomUUID();
        run(
          "INSERT INTO users(id,nickname,password_hash,timezone,created_at) VALUES(?,?,?,?,?)",
          id,
          input.nickname,
          `${salt}:${hash}`,
          input.timezone,
          stamp(),
        );
        for (const attribute of ATTRIBUTES) {
          const score = input.attributes[attribute.key];
          if (score !== undefined)
            run(
              "INSERT INTO observations(id,user_id,attribute,score,created_at) VALUES(?,?,?,?,?)",
              randomUUID(),
              id,
              attribute.key,
              score,
              stamp(),
            );
        }
        rewards.initializeDefaults(id);
        return getUser(id);
      });
    },
    authenticate(password: string) {
      const user = one<User & { password_hash: string }>(
        "SELECT * FROM users LIMIT 1",
      );
      if (!user) return null;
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
      const token = randomBytes(32).toString("hex");
      run(
        "INSERT INTO sessions VALUES(?,?,?)",
        createHash("sha256").update(token).digest("hex"),
        userId,
        new Date(clock().getTime() + 7 * 86400000).toISOString(),
      );
      return token;
    },
    sessionUser(token: string) {
      const session = one<{ user_id: string }>(
        "SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?",
        createHash("sha256").update(token).digest("hex"),
        stamp(),
      );
      return session ? getUser(session.user_id) : null;
    },
    revokeSession(token: string) {
      run(
        "DELETE FROM sessions WHERE token_hash=?",
        createHash("sha256").update(token).digest("hex"),
      );
    },
    createGoal: goals.create,
    finishGoal: goals.finish,
    createTask: tasks.createTask,
    archiveTask: tasks.archiveTask,
    completeTask: tasks.completeTask,
    undoTask: tasks.undoTask,
    assess(userId: string, values: Record<string, number>) {
      transaction(() => {
        for (const a of ATTRIBUTES)
          if (values[a.key] !== undefined)
            run(
              "INSERT INTO observations(id,user_id,attribute,score,created_at) VALUES(?,?,?,?,?)",
              randomUUID(),
              userId,
              a.key,
              values[a.key],
              stamp(),
            );
      });
    },
    createReward: rewards.create,
    redeem: rewards.redeem,
    updateSkill: skills.update,
    feedback(userId: string, type: string, content: string) {
      run(
        "INSERT INTO feedback(id,user_id,type,content,created_at) VALUES(?,?,?,?,?)",
        randomUUID(),
        userId,
        type,
        content,
        stamp(),
      );
    },
    dashboard(userId: string): Dashboard {
      return {
        ...reports.read(userId),
        achievements: achievements.list(userId),
        rewards: rewards.list(userId),
        redemptions: rewards.history(userId),
        skills: skills.list(userId),
      };
    },
    exportData(userId: string) {
      const tables = [
        "goals",
        "tasks",
        "completions",
        "ledger",
        "observations",
        "unlocks",
        "reward_items",
        "redemptions",
        "skill_progress",
        "feedback",
        "system_profiles",
        "system_messages",
        "quest_batches",
        "system_publish_jobs",
        "route_proposals",
        "interview_drafts",
        "assessment_revisions",
        "talent_growth",
        "talent_challenges",
        "talent_challenge_steps",
      ];
      return {
        format: "earth-online-export",
        version: 1,
        exportedAt: stamp(),
        user: getUser(userId),
        tables: Object.fromEntries(
          tables.map((table) => [
            table,
            all(`SELECT * FROM ${table} WHERE user_id=?`, userId),
          ]),
        ),
      };
    },
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;
