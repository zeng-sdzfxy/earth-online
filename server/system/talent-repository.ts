import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Awakening, SystemProfile } from "../../src/system/contracts.ts";
import {
  GRADE_ORDER,
  TALENT_RULES,
  talentGrade,
} from "../../src/system/talent.ts";
import { DomainError } from "../domain/error.ts";
import { dateInZone } from "../domain/rules.ts";

export function createTalentRepository(
  db: DatabaseSync,
  clock: () => Date,
  { profile }: { profile: (id: string) => SystemProfile },
) {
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
    challengeState,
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
    saveTalent(userId: string, talent: Awakening) {
      ensure(userId);
      db.prepare(
        "UPDATE system_profiles SET talent_json=?,updated_at=? WHERE user_id=? AND talent_json IS NULL",
      ).run(JSON.stringify(talent), stamp(), userId);
      return profile(userId).talent!;
    },
  };
}
