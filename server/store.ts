import { DatabaseSync } from "node:sqlite";
import {
  randomUUID,
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { schema } from "./db/schema.ts";
import { migrateSystem } from "./system/migrations.ts";
import { featureAccess } from "../src/system/contracts.ts";
import { systemRepository } from "./system/repository.ts";
import {
  ATTRIBUTES,
  REWARDS,
  ACHIEVEMENTS,
  SKILLS,
  dateInZone,
  shiftDate,
  levelFor,
} from "./domain/rules.ts";
import type {
  Dashboard,
  User,
  Task,
  Goal,
  Reward,
  Redemption,
  Difficulty,
  TaskType,
} from "../src/shared.ts";

export class DomainError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function createStore(
  path: string,
  clock: () => Date = () => new Date(),
) {
  const db = new DatabaseSync(path);
  db.exec(schema);
  migrateSystem(db);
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
  const balance = (id: string) =>
    one<{ exp: number; coins: number }>(
      "SELECT COALESCE(SUM(exp),0) exp, COALESCE(SUM(coins),0) coins FROM ledger WHERE user_id=?",
      id,
    )!;
  function requireTask(userId: string, id: string) {
    const task = one<Task & { archived: number }>(
      "SELECT * FROM tasks WHERE id=? AND user_id=?",
      id,
      userId,
    );
    if (!task) throw new DomainError("任务不存在", 404);
    return task;
  }
  const occurrence = (task: Task, day: string) =>
    task.type === "daily" ? day : "once";
  function refreshAchievements(userId: string) {
    const { count } = one<{ count: number }>(
      "SELECT COUNT(*) count FROM completions WHERE user_id=? AND reversed=0",
      userId,
    )!;
    for (const item of ACHIEVEMENTS)
      if (count >= item.target)
        run(
          "INSERT OR IGNORE INTO unlocks VALUES(?,?,?)",
          userId,
          item.key,
          stamp(),
        );
  }
  function addLedger(
    userId: string,
    source: string,
    exp: number,
    coins: number,
    attribute: string | null,
    practice: number,
    day = today(userId),
  ) {
    run(
      "INSERT INTO ledger(id,user_id,source,exp,coins,attribute,practice,local_date,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
      randomUUID(),
      userId,
      source,
      exp,
      coins,
      attribute,
      practice,
      day,
      stamp(),
    );
  }
  const store = {
    issueQuests(
      userId: string,
      drafts: import("../src/system/contracts.ts").QuestDraft[],
      day: string,
      reason: string,
    ) {
      return transaction(() => {
        if (today(userId) !== day)
          throw new DomainError("已进入新的任务日期，请重新请求");
        if (!reason && store.system.hasBatch(userId, day)) return;
        const profile = store.system.profile(userId);
        if (profile.routeStatus !== "approved" || !profile.goalId)
          throw new DomainError("请先确认主线");
        if (reason)
          run(
            "UPDATE tasks SET archived=1 WHERE user_id=? AND origin='system' AND scheduled_date=? AND id NOT IN (SELECT task_id FROM completions WHERE user_id=? AND reversed=0)",
            userId,
            day,
            userId,
          );
        const revision = store.system.batchCount(userId, day) + 1;
        run(
          "INSERT INTO quest_batches VALUES(?,?,?,?,?,?)",
          randomUUID(),
          userId,
          day,
          revision,
          reason || "daily_publish",
          stamp(),
        );
        for (const draft of drafts) {
          const reward = REWARDS[draft.difficulty],
            bonus =
              profile.talent?.attribute === draft.attribute
                ? profile.talent.bonusPercent
                : 0;
          run(
            "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at,origin,scheduled_date,rationale,minutes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            randomUUID(),
            userId,
            profile.goalId,
            draft.title,
            "daily",
            draft.difficulty,
            draft.attribute,
            Math.round(reward.exp * (1 + bonus / 100)),
            reward.coins,
            stamp(),
            "system",
            day,
            draft.rationale,
            draft.minutes,
          );
        }
      });
    },
    system: systemRepository(db, clock),
    approveSystemRoute(userId: string, proposalId?: string) {
      return transaction(() => {
        const profile = store.system.profile(userId);
        if (proposalId && proposalId !== profile.routeProposalId)
          throw new DomainError("请查看最新路线方案后再确认", 409);
        if (profile.goalId && profile.routeStatus === "approved")
          return { id: profile.goalId };
        if (!profile.assessment || !profile.talent)
          throw new DomainError("请先完成问答与天赋觉醒");
        const route = profile.assessment.route;
        const goal = store.createGoal(userId, {
          title: route.title,
          description: `${route.description}\n周期：${route.horizon}\n${route.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
          targetDate: "",
        });
        if (profile.goalId)
          run(
            "UPDATE goals SET status='paused' WHERE id=? AND user_id=?",
            profile.goalId,
            userId,
          );
        store.system.approve(userId, goal.id, profile.routeProposalId);
        return goal;
      });
    },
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
        for (const [title, cost] of [
          ["一杯喜欢的饮品", 50],
          ["安心看一场电影", 120],
          ["给自己的小礼物", 300],
        ] as const)
          run(
            "INSERT INTO reward_items VALUES(?,?,?,?,?)",
            randomUUID(),
            id,
            title,
            cost,
            stamp(),
          );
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
    createGoal(
      userId: string,
      input: { title: string; description: string; targetDate: string },
    ) {
      const id = randomUUID();
      run(
        "INSERT INTO goals(id,user_id,title,description,target_date,created_at) VALUES(?,?,?,?,?,?)",
        id,
        userId,
        input.title,
        input.description,
        input.targetDate,
        stamp(),
      );
      return { id };
    },
    finishGoal(userId: string, id: string) {
      if (
        !run(
          "UPDATE goals SET status='completed' WHERE id=? AND user_id=?",
          id,
          userId,
        ).changes
      )
        throw new DomainError("目标不存在", 404);
    },
    createTask(
      userId: string,
      input: {
        title: string;
        type: TaskType;
        difficulty: Difficulty;
        attribute: string;
        goalId?: string;
      },
    ) {
      if (
        input.goalId &&
        !one(
          "SELECT id FROM goals WHERE id=? AND user_id=? AND status='active'",
          input.goalId,
          userId,
        )
      )
        throw new DomainError("目标不存在或已完成", 404);
      const id = randomUUID(),
        reward = REWARDS[input.difficulty];
      run(
        "INSERT INTO tasks(id,user_id,goal_id,title,type,difficulty,attribute,exp,coins,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        id,
        userId,
        input.goalId || null,
        input.title,
        input.type,
        input.difficulty,
        input.attribute,
        reward.exp,
        reward.coins,
        stamp(),
      );
      return { id };
    },
    archiveTask(userId: string, id: string) {
      requireTask(userId, id);
      run("UPDATE tasks SET archived=1 WHERE id=? AND user_id=?", id, userId);
    },
    completeTask(userId: string, id: string) {
      return transaction(() => {
        const task = requireTask(userId, id);
        if (task.archived) throw new DomainError("任务已归档");
        const day = today(userId),
          key = occurrence(task, day);
        if (task.origin === "system" && task.scheduled_date !== day)
          throw new DomainError("该任务不是今日日期，无法领取奖励");
        const existing = one<{
          id: string;
          reversed: number;
          revision: number;
        }>(
          "SELECT * FROM completions WHERE task_id=? AND occurrence=?",
          id,
          key,
        );
        if (existing && !existing.reversed) return;
        const completionId = existing?.id ?? randomUUID(),
          revision = existing ? existing.revision + 1 : 1;
        if (existing)
          run(
            "UPDATE completions SET reversed=0,revision=?,completed_at=?,local_date=? WHERE id=?",
            revision,
            stamp(),
            day,
            completionId,
          );
        else
          run(
            "INSERT INTO completions(id,user_id,task_id,occurrence,local_date,completed_at) VALUES(?,?,?,?,?,?)",
            completionId,
            userId,
            id,
            key,
            day,
            stamp(),
          );
        addLedger(
          userId,
          `complete:${completionId}:${revision}`,
          task.exp,
          task.coins,
          task.attribute,
          task.exp,
        );
        refreshAchievements(userId);
      });
    },
    undoTask(userId: string, id: string) {
      return transaction(() => {
        const task = requireTask(userId, id),
          key = occurrence(task, today(userId));
        const completion = one<{
          id: string;
          revision: number;
          local_date: string;
        }>(
          "SELECT * FROM completions WHERE task_id=? AND occurrence=? AND reversed=0",
          id,
          key,
        );
        if (!completion) return;
        if (balance(userId).coins < task.coins)
          throw new DomainError("奖励系统币已使用，余额不足，无法撤销");
        run("UPDATE completions SET reversed=1 WHERE id=?", completion.id);
        addLedger(
          userId,
          `undo:${completion.id}:${completion.revision}`,
          -task.exp,
          -task.coins,
          task.attribute,
          -task.exp,
          completion.local_date,
        );
      });
    },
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
    createReward(userId: string, input: { title: string; cost: number }) {
      const id = randomUUID();
      run(
        "INSERT INTO reward_items VALUES(?,?,?,?,?)",
        id,
        userId,
        input.title,
        input.cost,
        stamp(),
      );
      return { id };
    },
    redeem(userId: string, itemId: string, requestKey: string) {
      transaction(() => {
        const existing = one<{ item_id: string }>(
          "SELECT item_id FROM redemptions WHERE user_id=? AND request_key=?",
          userId,
          requestKey,
        );
        if (existing) {
          if (existing.item_id !== itemId)
            throw new DomainError("请求标识已用于其他兑换", 409);
          return;
        }
        const item = one<Reward>(
          "SELECT * FROM reward_items WHERE id=? AND user_id=?",
          itemId,
          userId,
        );
        if (!item) throw new DomainError("奖励不存在", 404);
        if (balance(userId).coins < item.cost)
          throw new DomainError("系统币不足，再完成一些任务吧");
        const id = randomUUID();
        run(
          "INSERT INTO redemptions VALUES(?,?,?,?,?,?,?)",
          id,
          userId,
          itemId,
          requestKey,
          item.title,
          item.cost,
          stamp(),
        );
        addLedger(userId, `redeem:${id}`, 0, -item.cost, null, 0);
      });
    },
    updateSkill(userId: string, key: string, level: number) {
      const skill = SKILLS.find((s) => s.key === key);
      if (!skill) throw new DomainError("技能不存在", 404);
      const progress = all<{ skill: string; level: number }>(
        "SELECT skill,level FROM skill_progress WHERE user_id=?",
        userId,
      );
      if (
        level > 0 &&
        !skill.prerequisites.every((p) =>
          progress.some((s) => s.skill === p && s.level >= 1),
        )
      )
        throw new DomainError("请先掌握前置技能");
      if (
        level === 0 &&
        SKILLS.some(
          (s) =>
            s.prerequisites.includes(key) &&
            progress.some((p) => p.skill === s.key && p.level > 0),
        )
      )
        throw new DomainError("已有后续技能，请先调整后续技能");
      run(
        "INSERT INTO skill_progress VALUES(?,?,?,?) ON CONFLICT(user_id,skill) DO UPDATE SET level=excluded.level,updated_at=excluded.updated_at",
        userId,
        key,
        level,
        stamp(),
      );
    },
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
      const user = getUser(userId),
        day = today(userId),
        totals = balance(userId);
      const completions = all<{
        task_id: string;
        occurrence: string;
        local_date: string;
      }>(
        "SELECT task_id,occurrence,local_date FROM completions WHERE user_id=? AND reversed=0",
        userId,
      );
      const tasks = all<Task>(
        "SELECT id,title,type,difficulty,attribute,goal_id,created_at,exp,coins,origin,scheduled_date,rationale,minutes FROM tasks WHERE user_id=? AND archived=0 AND (origin='legacy' OR scheduled_date=?) ORDER BY created_at DESC,rowid DESC",
        userId,
        day,
      ).map((t) => ({
        ...t,
        completed: completions.some(
          (c) => c.task_id === t.id && c.occurrence === occurrence(t, day),
        ),
      }));
      const goals = all<Goal>(
        "SELECT id,title,description,target_date,status FROM goals WHERE user_id=? ORDER BY created_at DESC",
        userId,
      ).map((g) => ({
        ...g,
        total: tasks.filter((t) => t.goal_id === g.id).length,
        done: tasks.filter((t) => t.goal_id === g.id && t.completed).length,
      }));
      const attributes = ATTRIBUTES.map((a) => {
        const values = all<{ score: number; created_at: string }>(
          "SELECT score,created_at FROM observations WHERE user_id=? AND attribute=? ORDER BY created_at DESC,rowid DESC LIMIT 2",
          userId,
          a.key,
        );
        const practice = one<{ value: number }>(
          "SELECT COALESCE(SUM(practice),0) value FROM ledger WHERE user_id=? AND attribute=?",
          userId,
          a.key,
        )!.value;
        return {
          ...a,
          score: values[0]?.score ?? null,
          previous: values[1]?.score ?? null,
          assessedAt: values[0]?.created_at ?? null,
          practice,
        };
      });
      const unlocked = all<{ achievement: string; unlocked_at: string }>(
        "SELECT * FROM unlocks WHERE user_id=?",
        userId,
      );
      const achievements = ACHIEVEMENTS.map((a) => ({
        ...a,
        progress: Math.min(completions.length, a.target),
        unlocked: unlocked.some((u) => u.achievement === a.key),
        unlockedAt:
          unlocked.find((u) => u.achievement === a.key)?.unlocked_at ?? null,
      }));
      const activity = Array.from({ length: 30 }, (_, i) => {
        const date = shiftDate(day, i - 29);
        return {
          date,
          count: completions.filter((c) => c.local_date === date).length,
          exp: one<{ value: number }>(
            "SELECT COALESCE(SUM(exp),0) value FROM ledger WHERE user_id=? AND local_date=?",
            userId,
            date,
          )!.value,
        };
      });
      const days = new Set(completions.map((c) => c.local_date));
      let streak = 0,
        cursor = days.has(day) ? day : shiftDate(day, -1);
      while (days.has(cursor)) {
        streak++;
        cursor = shiftDate(cursor, -1);
      }
      const skillProgress = all<{ skill: string; level: number }>(
        "SELECT skill,level FROM skill_progress WHERE user_id=?",
        userId,
      );
      return {
        features: featureAccess(levelFor(totals.exp).level),
        user,
        today: day,
        stats: {
          ...totals,
          ...levelFor(totals.exp),
          totalCompleted: completions.length,
          todayCompleted: completions.filter((c) => c.local_date === day)
            .length,
          streak,
        },
        tasks,
        goals,
        attributes,
        achievements,
        rewards: all<Reward>(
          "SELECT id,title,cost FROM reward_items WHERE user_id=? ORDER BY cost",
          userId,
        ),
        redemptions: all<Redemption>(
          "SELECT id,title,cost,created_at FROM redemptions WHERE user_id=? ORDER BY created_at DESC,rowid DESC",
          userId,
        ),
        activity,
        skills: SKILLS.map((s) => ({
          ...s,
          level: skillProgress.find((p) => p.skill === s.key)?.level ?? 0,
          available: s.prerequisites.every((key) =>
            skillProgress.some((p) => p.skill === key && p.level >= 1),
          ),
        })),
        feedback: all(
          "SELECT id,type,content,status,created_at FROM feedback WHERE user_id=? ORDER BY created_at DESC",
          userId,
        ),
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
