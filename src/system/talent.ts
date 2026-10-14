import type { Awakening } from "./contracts.ts";
export type TalentGrade = "NONE" | "D" | "C" | "B" | "A" | "S";
export const TALENT_RULES: Record<
  TalentGrade,
  {
    label: string;
    probability: number;
    bonus: number;
    steps: number;
    color: string;
  }
> = {
  NONE: {
    label: "尚未觉醒",
    probability: 50,
    bonus: 0,
    steps: 3,
    color: "#93a8bc",
  },
  D: {
    label: "D · 初醒",
    probability: 25,
    bonus: 2,
    steps: 5,
    color: "#74cbb8",
  },
  C: {
    label: "C · 潜能",
    probability: 14,
    bonus: 4,
    steps: 8,
    color: "#5daeff",
  },
  B: {
    label: "B · 卓越",
    probability: 7,
    bonus: 6,
    steps: 12,
    color: "#b493ff",
  },
  A: {
    label: "A · 罕见",
    probability: 3,
    bonus: 8,
    steps: 20,
    color: "#ffbc68",
  },
  S: {
    label: "S · 极稀有",
    probability: 1,
    bonus: 12,
    steps: 0,
    color: "#ffe499",
  },
};
export const GRADE_ORDER: TalentGrade[] = ["NONE", "D", "C", "B", "A", "S"];
export function gradeFromRoll(roll: number): TalentGrade {
  if (!Number.isFinite(roll) || roll < 0 || roll >= 100)
    throw new Error("Invalid talent roll");
  let boundary = 0;
  for (const grade of GRADE_ORDER) {
    boundary += TALENT_RULES[grade].probability;
    if (roll < boundary) return grade;
  }
  return "S";
}
export function talentGrade(talent: Awakening): TalentGrade {
  if (GRADE_ORDER.includes(talent.rank as TalentGrade))
    return talent.rank as TalentGrade;
  return talent.quality >= 90
    ? "A"
    : talent.quality >= 78
      ? "B"
      : talent.quality >= 63
        ? "C"
        : "D";
}
export function talentEffect(grade: TalentGrade, attributeName: string) {
  return grade === "NONE"
    ? "当前没有天赋加成；能力评分和正常任务奖励不受影响。完成觉醒挑战后可获得 D 级天赋。"
    : `${attributeName}方向的新任务额外获得 ${TALENT_RULES[grade].bonus}% EXP。只影响游戏成长奖励，不改变初始能力分数；已发布任务的奖励保持原快照。`;
}
