import type { DatabaseSync } from "node:sqlite";
import type {
  Awakening,
  InitialAssessment,
  SystemProfile,
} from "../../src/system/contracts.ts";
import {
  TALENT_RULES,
  talentGrade,
  type TalentGrade,
} from "../../src/system/talent.ts";

export function createProfileReader(
  db: DatabaseSync,
  challengeState: (id: string) => SystemProfile["talentGrowth"],
) {
  const read = (userId: string) =>
    db.prepare("SELECT * FROM system_profiles WHERE user_id=?").get(userId) as
      Record<string, string> | undefined;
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
    const initial = row?.assessment_json
      ? (JSON.parse(row.assessment_json) as InitialAssessment)
      : null;
    const assessment = revision
      ? JSON.parse(revision.assessment_json)
      : initial;
    if (assessment && proposal)
      assessment.route = JSON.parse(proposal.route_json);
    const draft = db
      .prepare("SELECT answers_json FROM interview_drafts WHERE user_id=?")
      .get(userId) as { answers_json: string } | undefined;
    const initialTalent = initial?.talent;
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
      initialAbilities: initial?.attributes ?? null,
      talent,
      talentGrowth: challengeState(userId),
      routeStatus: row?.route_status ?? "pending",
      goalId: row?.goal_id ?? null,
    };
  }
  return profile;
}
