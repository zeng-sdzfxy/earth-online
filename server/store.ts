import { createTaskGrowth } from "./tasks/growth.ts";
import { createActions } from "./tasks/actions.ts";
import { createPersonalSchedules } from "./tasks/personal.ts";
import { createBugTickets } from "./bug-tickets/service.ts";
import { createCalendarReports } from "./calendar-reports/service.ts";
import { createExpenses } from "./expenses/service.ts";
import { createProfile } from "./profile/service.ts";
import { createRandomEvents } from "./random-events/service.ts";
import { createHiddenTasks } from "./hidden-tasks/service.ts";
import { createInterest } from "./interests/service.ts";
import { createPersonality } from "./personality/service.ts";
import { seedAttributeDefinitions } from "./attributes/defaults.ts";
import { createAttributeDefinitions } from "./attributes/service.ts";
import { createAttributeHistory } from "./observations/history.ts";
import { createSubdimensions } from "./metrics/service.ts";
import { createResearchMonitor } from "./research/monitor.ts";
import { createResearch } from "./research/service.ts";
import { createHiddenCareers } from "./hidden-careers/service.ts";
import { createCareers } from "./careers/service.ts";
import { createToolRequests } from "./tool-auth/repository.ts";
import { resetHost } from "./maintenance.ts";
import { createGrowthReports } from "./growth-report/repository.ts";
import { createConversations } from "./conversation/service.ts";
import { DatabaseSync } from "node:sqlite";
import type { Dashboard } from "../src/shared.ts";
import { createAchievements } from "./achievements/service.ts";
import { createDataExport } from "./data-export/service.ts";
import { createDecisions } from "./decision/repository.ts";
import { createWeaknesses } from "./weakness/repository.ts";
import { inspectMigrationState, migrateDatabase } from "./db/migrations.ts";
import { dateInZone } from "./domain/rules.ts";
import { createFeedback } from "./feedback/service.ts";
import { createGoals } from "./goals/service.ts";
import { createLifeChapters } from "./goals/life-chapters.ts";
import { createIdentity } from "./identity/service.ts";
import { createLedger } from "./ledger/service.ts";
import { createMemories } from "./memory/service.ts";
import { createObservations } from "./observations/service.ts";
import { createReports } from "./reports/service.ts";
import { createRewards } from "./rewards/service.ts";
import { createSkills } from "./skills/service.ts";
import { welcomeMessage } from "./system/messages.ts";
import { systemRepository } from "./system/repository.ts";
import { createQuestPublisher } from "./tasks/publishing.ts";
import { createTaskOperations } from "./tasks/service.ts";
import { DomainError } from "./domain/error.ts";
export { DomainError } from "./domain/error.ts";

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
  let transactionDepth = 0;
  function transaction<T>(fn: () => T): T {
    const nested = transactionDepth > 0;
    const name = `store_nested_${transactionDepth}`;
    db.exec(nested ? `SAVEPOINT ${name}` : "BEGIN IMMEDIATE");
    transactionDepth++;
    try {
      const value = fn();
      db.exec(nested ? `RELEASE ${name}` : "COMMIT");
      return value;
    } catch (error) {
      db.exec(nested ? `ROLLBACK TO ${name}; RELEASE ${name}` : "ROLLBACK");
      throw error;
    } finally {
      transactionDepth--;
    }
  }
  const identity = createIdentity(db, {
    clock,
    transaction,
    initialize: (id, attributes) => {
      seedAttributeDefinitions(db, id, clock().toISOString());
      observations.selfReport(id, attributes);
      rewards.initializeDefaults(id);
    },
  });
  const getUser = identity.getUser;
  const subdimensions = createSubdimensions(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const research = createResearch(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const researchMonitor = createResearchMonitor(db, {
    requireUser: getUser,
    clock,
    transaction,
    research,
  });
  const weaknesses = createWeaknesses(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const decisions = createDecisions(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const toolRequests = createToolRequests(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const growthReports = createGrowthReports(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const conversations = createConversations(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const memories = createMemories(db, {
    clock,
    requireUser: getUser,
    transaction,
  });
  const today = (id: string) => dateInZone(clock(), getUser(id).timezone);
  const feedback = createFeedback(db, { requireUser: getUser, clock });
  const dataExport = createDataExport(db, { clock });
  const ledger = createLedger(db, { requireUser: getUser, clock, today });
  const expenses = createExpenses(db, {
    requireUser: getUser,
    clock,
    transaction,
  });
  const balance = ledger.balance;
  const reports = createReports(db, { requireUser: getUser, clock, ledger });
  const achievements = createAchievements(db, { requireUser: getUser, clock });
  const skills = createSkills(db, getUser, clock);
  const hiddenCareers = createHiddenCareers(db, {
    requireUser: getUser,
    skills: (id) => skills.snapshot(id),
    clock,
    transaction,
  });
  const careers = createCareers(db, {
    requireUser: getUser,
    skills: (id) => skills.list(id),
    clock,
    transaction,
  });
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
  const lifeChapters = createLifeChapters(db, {
    requireUser: getUser,
    clock,
    transaction,
    createGoal: goals.create,
    finishGoal: goals.finish,
  });
  const issueQuests = createQuestPublisher(db, {
    clock,
    today,
    transaction,
    profile: system.profile,
    message: system.message,
  });
  const availableMinutes = (id: string) => {
    const value =
      db
        .prepare(
          "SELECT json_extract(answers_json,'$.availableMinutes') value FROM interview_drafts WHERE user_id=?",
        )
        .get(id) ??
      db
        .prepare(
          "SELECT json_extract(answers_json,'$.availableMinutes') value FROM assessment_revisions WHERE user_id=? ORDER BY rowid DESC LIMIT 1",
        )
        .get(id) ??
      db
        .prepare(
          "SELECT json_extract(answers_json,'$.availableMinutes') value FROM system_profiles WHERE user_id=?",
        )
        .get(id);
    return typeof value?.value === "number" ? value.value : null;
  };
  const personal = createPersonalSchedules(db, {
    requireUser: getUser,
    clock,
    transaction,
    awardCompletion: ledger.awardCompletion,
    reverseCompletion: ledger.reverseCompletion,
    refreshAchievements: achievements.refresh,
  });
  const actions = createActions(db, {
    requireUser: getUser,
    clock,
    transaction,
    complete: tasks.completeTask,
    allowed: personal.allowed,
    backfill: (id, taskId, day) => {
      personal.write(id, {
        revision: personal.read(id).revision,
        requestKey: crypto.randomUUID(),
        operation: { kind: "backfill", taskId, day },
      });
    },
    observe: observations.actionAssessment,
  });
  const store = {
    profile: createProfile(db, {
      requireUser: getUser,
      rename: identity.rename,
      transaction,
    }),
    growth: createTaskGrowth(db, { requireUser: getUser, clock, transaction }),
    actions,
    personal,
    bugTickets: createBugTickets(db, {
      requireUser: getUser,
      clock,
      transaction,
    }),
    calendarReports: createCalendarReports(db, {
      requireUser: getUser,
      clock,
      transaction,
    }),
    expenses,
    randomEvents: createRandomEvents(db, {
      requireUser: getUser,
      clock,
      transaction,
      availableMinutes,
      publish: tasks.publishHidden,
    }),
    hiddenTasks: createHiddenTasks(db, {
      requireUser: getUser,
      clock,
      transaction,
      availableMinutes,
      publish: (id, input) => tasks.publishHidden(id, input),
    }),
    interests: createInterest(db, { clock, requireUser: getUser, transaction }),
    personality: createPersonality(db, {
      clock,
      requireUser: getUser,
      transaction,
    }),
    attributeDefinitions: createAttributeDefinitions(db, {
      requireUser: getUser,
      clock,
      transaction,
    }),
    attributeHistory: createAttributeHistory(db, {
      clock,
      requireUser: getUser,
    }).read,
    subdimensions,
    researchMonitor,
    research,
    hiddenCareers,
    careers,
    conversations,
    growthReports,
    toolRequests,
    weaknesses,
    decisions,
    memories,
    readiness() {
      const state = inspectMigrationState(db);
      if (state.pending.length) throw new Error("Database requires migration");
      db.prepare("SELECT id FROM users LIMIT 1").get();
      return { status: "ready" as const, schemaVersion: state.current };
    },
    issueQuests(...args: Parameters<typeof issueQuests>) {
      if (!personal.allowed(args[0]))
        throw new DomainError("今天休息或已暂停，不发布新任务");
      return issueQuests(...args);
    },
    system,
    approveSystemRoute: goals.approveRoute,
    close() {
      db.close();
    },
    initialized: identity.initialized,
    getUser,
    createUser: identity.createUser,
    registerAccount(input: Parameters<typeof identity.createUser>[0]) {
      return transaction(() => {
        const user = identity.createUser(input);
        system.message(user.id, "system", welcomeMessage(user.nickname));
        return { user, token: identity.createSession(user.id) };
      });
    },
    authenticate: identity.authenticate,
    createSession: identity.createSession,
    sessionUser: identity.sessionUser,
    revokeSession: identity.revokeSession,
    resetAccount(userId: string) {
      // Only the authenticated confirmation service exposes this operation over
      // HTTP. Keep the original all-or-nothing maintenance transaction intact.
      getUser(userId);
      return resetHost(db, userId);
    },
    createGoal: goals.create,
    lifeChapters,
    finishGoal: goals.finish,
    createTask: tasks.createTask,
    archiveTask: tasks.archiveTask,
    completeTask: tasks.completeTask,
    undoTask: tasks.undoTask,
    assess: observations.selfReport,
    createReward: rewards.create,
    redeem: rewards.redeem,
    updateSkill: skills.update,
    saveSkillTree: skills.save,
    skillTreeHistory: skills.history,
    feedback: feedback.create,
    dashboard(userId: string): Dashboard {
      return {
        ...reports.read(userId),
        achievements: achievements.list(userId),
        rewards: rewards.list(userId),
        redemptions: rewards.history(userId),
        ...skills.snapshot(userId),
      };
    },
    exportData: dataExport.read,
  };
  // Recognize existing valid streak history once. GET projections stay read-only;
  // only the two new honor keys can be appended, with discovery time as unlocked_at.
  try {
    transaction(() => {
      for (const row of db.prepare("SELECT id FROM users").all() as {
        id: string;
      }[])
        achievements.refresh(row.id, true);
    });
  } catch (error) {
    db.close();
    throw error;
  }
  return store;
}
export type Store = ReturnType<typeof createStore>;
