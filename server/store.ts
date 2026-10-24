import { createIdentity } from "./identity/service.ts";
import { createDataExport } from "./data-export/service.ts";
import { createFeedback } from "./feedback/service.ts";
import { createObservations } from "./observations/service.ts";
import { createGoals } from "./goals/service.ts";
import { createReports } from "./reports/service.ts";
import { createAchievements } from "./achievements/service.ts";
import { createQuestPublisher } from "./tasks/publishing.ts";
import { createLedger } from "./ledger/service.ts";
import { createTaskOperations } from "./tasks/service.ts";
import { createRewards } from "./rewards/service.ts";
export { DomainError } from "./domain/error.ts";
import { createSkills } from "./skills/service.ts";
import { DatabaseSync } from "node:sqlite";
import { migrateDatabase } from "./db/migrations.ts";
import { systemRepository } from "./system/repository.ts";
import { dateInZone } from "./domain/rules.ts";
import type { Dashboard } from "../src/shared.ts";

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
  const observations = createObservations(db, { clock });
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
  const identity = createIdentity(db, {
    clock,
    transaction,
    initialize: (id, attributes) => {
      observations.selfReport(id, attributes);
      rewards.initializeDefaults(id);
    },
  });
  const getUser = identity.getUser;
  const today = (id: string) => dateInZone(clock(), getUser(id).timezone);
  const feedback = createFeedback(db, { requireUser: getUser, clock });
  const dataExport = createDataExport(db, { clock });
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
    initialized: identity.initialized,
    getUser,
    createUser: identity.createUser,
    authenticate: identity.authenticate,
    createSession: identity.createSession,
    sessionUser: identity.sessionUser,
    revokeSession: identity.revokeSession,
    createGoal: goals.create,
    finishGoal: goals.finish,
    createTask: tasks.createTask,
    archiveTask: tasks.archiveTask,
    completeTask: tasks.completeTask,
    undoTask: tasks.undoTask,
    assess: observations.selfReport,
    createReward: rewards.create,
    redeem: rewards.redeem,
    updateSkill: skills.update,
    feedback: feedback.create,
    dashboard(userId: string): Dashboard {
      return {
        ...reports.read(userId),
        achievements: achievements.list(userId),
        rewards: rewards.list(userId),
        redemptions: rewards.history(userId),
        skills: skills.list(userId),
      };
    },
    exportData: dataExport.read,
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;
