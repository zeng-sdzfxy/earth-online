import type { DatabaseSync } from "node:sqlite";
import { randomUUID, createHash } from "node:crypto";
import type {
  Awakening,
  InitialAssessment,
  InterviewAnswers,
  SystemProfile,
} from "../../src/system/contracts.ts";
import {
  TALENT_RULES,
  GRADE_ORDER,
  talentGrade,
  type TalentGrade,
} from "../../src/system/talent.ts";
import { DomainError } from "../store.ts";
import { dateInZone } from "../domain/rules.ts";
export function systemRepository(db: DatabaseSync, clock: () => Date) {
  const stamp = () => clock().toISOString();
  const read = (userId: string) =>
    db.prepare("SELECT * FROM system_profiles WHERE user_id=?").get(userId) as
      Record<string, string> | undefined;
  const ensure = (userId: string) =>
    db
      .prepare(
        "INSERT OR IGNORE INTO system_profiles(user_id,updated_at) VALUES(?,?)",
      )
      .run(userId, stamp());
  function profile(userId: string): SystemProfile {
    const row = read(userId);
    const proposal = db
      .prepare(
        "SELECT id,route_json FROM route_proposals WHERE user_id=? AND status IN ('pending','approved') ORDER BY rowid DESC LIMIT 1",
      )
      .get(userId) as { id: string; route_json: string } | undefined;
    const revision = db
      .prepare(
        "SELECT assessment_json,answers_json FROM assessment_revisions WHERE user_id=? ORDER BY rowid DESC LIMIT 1",
      )
      .get(userId) as
      { assessment_json: string; answers_json: string } | undefined;
    const assessment = revision
      ? JSON.parse(revision.assessment_json)
      : row?.assessment_json
        ? JSON.parse(row.assessment_json)
        : null;
    if (assessment && proposal)
      assessment.route = JSON.parse(proposal.route_json);
    const draft = db
      .prepare("SELECT answers_json FROM interview_drafts WHERE user_id=?")
      .get(userId) as { answers_json: string } | undefined;
    const initialTalent = row?.assessment_json
      ? JSON.parse(row.assessment_json).talent
      : null;
    const original: Awakening | null = row?.talent_json
      ? JSON.parse(row.talent_json)
      : null;
    const growth = db
      .prepare("SELECT rank FROM talent_growth WHERE user_id=?")
      .get(userId) as { rank: TalentGrade } | undefined;
    const rank = original ? (growth?.rank ?? talentGrade(original)) : null;
    const talent =
      original && rank
        ? {
            ...original,
            rank,
            bonusPercent:
              growth || original.ruleVersion === 2
                ? TALENT_RULES[rank].bonus
                : original.bonusPercent,
            name:
              original.rank === "NONE" && rank !== "NONE"
                ? (initialTalent?.name ?? "行动探索者")
                : original.name,
            description:
              original.rank === "NONE" && rank !== "NONE"
                ? (initialTalent?.description ?? "通过行动逐渐觉醒的成长线索")
                : original.description,
          }
        : null;
    return {
      routeProposalId: proposal?.id ?? "initial",
      answers: draft
        ? JSON.parse(draft.answers_json)
        : revision
          ? JSON.parse(revision.answers_json)
          : row?.answers_json
            ? JSON.parse(row.answers_json)
            : null,
      assessment,
      talent,
      talentGrowth: challengeState(userId),
      routeStatus: row?.route_status ?? "pending",
      goalId: row?.goal_id ?? null,
    };
  }
  function day(userId: string) {
    const user = db
      .prepare("SELECT timezone FROM users WHERE id=?")
      .get(userId) as { timezone: string } | undefined;
    if (!user) throw new DomainError("宿主不存在", 404);
    return dateInZone(clock(), user.timezone);
  }
  function challengeState(userId: string) {
    const challenge = db
      .prepare(
        "SELECT * FROM talent_challenges WHERE user_id=? ORDER BY rowid DESC LIMIT 1",
      )
      .get(userId) as
      | {
          id: string;
          from_rank: string;
          target_rank: string;
          required_steps: number;
          status: string;
        }
      | undefined;
    if (!challenge) return null;
    const count = Number(
      db
        .prepare(
          "SELECT COUNT(*) count FROM talent_challenge_steps WHERE challenge_id=? AND user_id=?",
        )
        .get(challenge.id, userId)?.count ?? 0,
    );
    return {
      id: challenge.id,
      fromRank: challenge.from_rank,
      targetRank: challenge.target_rank,
      requiredSteps: challenge.required_steps,
      completedSteps: count,
      status: challenge.status,
      recordedToday: !!db
        .prepare(
          "SELECT id FROM talent_challenge_steps WHERE user_id=? AND local_date=?",
        )
        .get(userId, day(userId)),
      nextAction: [
        "选择一个与你的优势方向有关、20 分钟内可完成的小练习，记录起点与困难。",
        "完成一次刻意练习：聚焦上次的困难，保存作品或过程记录。",
        "检验与复盘：比较起点和结果，写出一个具体改进及下一步。",
      ][count % 3],
    };
  }
  return {
    startTalentChallenge(userId: string) {
      const p = profile(userId);
      if (!p.talent) throw new DomainError("请先完成首次觉醒");
      const grade = talentGrade(p.talent);
      if (grade === "S") throw new DomainError("已达到最高 S 级天赋");
      const active = db
        .prepare(
          "SELECT id FROM talent_challenges WHERE user_id=? AND status='active'",
        )
        .get(userId);
      if (active) return challengeState(userId)!;
      db.prepare(
        "INSERT INTO talent_challenges(id,user_id,from_rank,target_rank,required_steps,created_at) VALUES(?,?,?,?,?,?)",
      ).run(
        randomUUID(),
        userId,
        grade,
        GRADE_ORDER[GRADE_ORDER.indexOf(grade) + 1],
        TALENT_RULES[grade].steps,
        stamp(),
      );
      return challengeState(userId)!;
    },
    recordTalentStep(userId: string, challengeId: string, proof: string) {
      if (proof.trim().length < 20 || proof.length > 1500)
        throw new DomainError("行动记录需 20–1500 字，请写清过程和结果");
      db.exec("BEGIN IMMEDIATE");
      try {
        const challenge = db
          .prepare("SELECT * FROM talent_challenges WHERE id=? AND user_id=?")
          .get(challengeId, userId) as
          | { status: string; target_rank: string; required_steps: number }
          | undefined;
        if (!challenge) throw new DomainError("挑战不存在", 404);
        const existing = db
          .prepare(
            "SELECT challenge_id FROM talent_challenge_steps WHERE user_id=? AND local_date=?",
          )
          .get(userId, day(userId));
        if (existing) {
          if (existing.challenge_id !== challengeId)
            throw new DomainError("今天已完成一项天赋挑战，明天继续");
          db.exec("COMMIT");
          return challengeState(userId)!;
        }
        if (challenge.status !== "active")
          throw new DomainError("此挑战已完成，请开始下一阶段挑战");
        db.prepare(
          "INSERT INTO talent_challenge_steps VALUES(?,?,?,?,?,?)",
        ).run(
          randomUUID(),
          userId,
          challengeId,
          day(userId),
          proof.trim(),
          stamp(),
        );
        const count = Number(
          db
            .prepare(
              "SELECT COUNT(*) count FROM talent_challenge_steps WHERE challenge_id=?",
            )
            .get(challengeId)?.count ?? 0,
        );
        if (count >= challenge.required_steps) {
          db.prepare(
            "UPDATE talent_challenges SET status='completed' WHERE id=?",
          ).run(challengeId);
          db.prepare(
            "INSERT INTO talent_growth VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET rank=excluded.rank,updated_at=excluded.updated_at",
          ).run(userId, challenge.target_rank, stamp());
        }
        db.exec("COMMIT");
        return challengeState(userId)!;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    proposeRoute(userId: string, route: InitialAssessment["route"]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "UPDATE route_proposals SET status='superseded' WHERE user_id=? AND status='pending'",
        ).run(userId);
        db.prepare(
          "INSERT INTO route_proposals(id,user_id,route_json,created_at) VALUES(?,?,?,?)",
        ).run(randomUUID(), userId, JSON.stringify(route), stamp());
        db.prepare(
          "UPDATE system_profiles SET route_status='pending',updated_at=? WHERE user_id=?",
        ).run(stamp(), userId);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    routeCount(userId: string) {
      return Number(
        db
          .prepare(
            "SELECT COUNT(*) count FROM route_proposals WHERE user_id=? AND created_at>=?",
          )
          .get(userId, new Date(clock().getTime() - 86400000).toISOString())
          ?.count ?? 0,
      );
    },
    rejectRoute(userId: string, proposalId: string) {
      db.prepare(
        "UPDATE route_proposals SET status='rejected' WHERE id=? AND user_id=? AND status='pending'",
      ).run(proposalId, userId);
      db.prepare(
        "UPDATE system_profiles SET route_status=CASE WHEN goal_id IS NULL THEN 'pending' ELSE 'approved' END,updated_at=? WHERE user_id=?",
      ).run(stamp(), userId);
    },
    users() {
      return db.prepare("SELECT id,timezone FROM users").all() as {
        id: string;
        timezone: string;
      }[];
    },
    claimPublish(userId: string, day: string) {
      return !!db
        .prepare(
          "INSERT INTO system_publish_jobs(user_id,local_date,attempts,next_at) VALUES(?,?,1,?) ON CONFLICT(user_id,local_date) DO UPDATE SET attempts=attempts+1,next_at=excluded.next_at WHERE attempts<3 AND next_at<=?",
        )
        .run(
          userId,
          day,
          new Date(clock().getTime() + 15 * 60_000).toISOString(),
          stamp(),
        ).changes;
    },
    publishError(userId: string, day: string, error: string) {
      db.prepare(
        "UPDATE system_publish_jobs SET error=? WHERE user_id=? AND local_date=?",
      ).run(error.slice(0, 300), userId, day);
    },
    profile,
    saveAnswers(userId: string, answers: InterviewAnswers) {
      ensure(userId);
      if (read(userId)?.assessment_json) {
        db.prepare(
          "INSERT INTO interview_drafts VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET answers_json=excluded.answers_json,updated_at=excluded.updated_at",
        ).run(userId, JSON.stringify(answers), stamp());
        return;
      }
      db.prepare(
        "UPDATE system_profiles SET answers_json=?,updated_at=? WHERE user_id=?",
      ).run(JSON.stringify(answers), stamp(), userId);
    },
    findRevision(userId: string, answers: InterviewAnswers) {
      const hash = createHash("sha256")
        .update(JSON.stringify(answers))
        .digest("hex");
      const row = db
        .prepare(
          "SELECT assessment_json FROM assessment_revisions WHERE user_id=? AND request_hash=?",
        )
        .get(userId, hash);
      return row
        ? (JSON.parse(String(row.assessment_json)) as InitialAssessment)
        : null;
    },
    saveRevision(
      userId: string,
      answers: InterviewAnswers,
      assessment: InitialAssessment,
    ) {
      const requestHash = createHash("sha256")
        .update(JSON.stringify(answers))
        .digest("hex");
      if (
        db
          .prepare(
            "SELECT id FROM assessment_revisions WHERE user_id=? AND request_hash=?",
          )
          .get(userId, requestHash)
      )
        return;
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("INSERT INTO assessment_revisions VALUES(?,?,?,?,?,?)").run(
          randomUUID(),
          userId,
          JSON.stringify(answers),
          JSON.stringify(assessment),
          requestHash,
          stamp(),
        );
        for (const [key, value] of Object.entries(assessment.attributes))
          db.prepare(
            "INSERT INTO observations(id,user_id,attribute,score,source,created_at) VALUES(?,?,?,?,?,?)",
          ).run(
            randomUUID(),
            userId,
            key,
            value.score,
            "ai_followup_v2",
            stamp(),
          );
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    saveAssessment(userId: string, assessment: InitialAssessment) {
      if (profile(userId).assessment) return;
      db.exec("BEGIN IMMEDIATE");
      try {
        ensure(userId);
        db.prepare(
          "UPDATE system_profiles SET assessment_json=?,updated_at=? WHERE user_id=?",
        ).run(JSON.stringify(assessment), stamp(), userId);
        for (const [key, value] of Object.entries(assessment.attributes))
          db.prepare(
            "INSERT INTO observations(id,user_id,attribute,score,source,created_at) VALUES(?,?,?,?,?,?)",
          ).run(
            randomUUID(),
            userId,
            key,
            value.score,
            "ai_initial_v1",
            stamp(),
          );
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    saveTalent(userId: string, talent: Awakening) {
      ensure(userId);
      db.prepare(
        "UPDATE system_profiles SET talent_json=?,updated_at=? WHERE user_id=? AND talent_json IS NULL",
      ).run(JSON.stringify(talent), stamp(), userId);
      return profile(userId).talent!;
    },
    approve(userId: string, goalId: string, proposalId = "initial") {
      db.prepare(
        "UPDATE route_proposals SET status='approved' WHERE user_id=? AND id=? AND status='pending'",
      ).run(userId, proposalId);
      db.prepare(
        "UPDATE system_profiles SET route_status='approved',goal_id=?,updated_at=? WHERE user_id=?",
      ).run(goalId, stamp(), userId);
    },
    messages(userId: string) {
      return (
        db
          .prepare(
            "SELECT id,role,content,created_at FROM system_messages WHERE user_id=? ORDER BY rowid DESC LIMIT 40",
          )
          .all(userId) as {
          id: string;
          role: string;
          content: string;
          created_at: string;
        }[]
      ).reverse();
    },
    message(userId: string, role: string, content: string) {
      db.prepare("INSERT INTO system_messages VALUES(?,?,?,?,?)").run(
        randomUUID(),
        userId,
        role,
        content,
        stamp(),
      );
    },
    hasBatch(userId: string, day: string) {
      return !!db
        .prepare(
          "SELECT id FROM quest_batches WHERE user_id=? AND local_date=?",
        )
        .get(userId, day);
    },
    batchCount(userId: string, day: string) {
      return Number(
        db
          .prepare(
            "SELECT COUNT(*) count FROM quest_batches WHERE user_id=? AND local_date=?",
          )
          .get(userId, day)?.count ?? 0,
      );
    },
  };
}
