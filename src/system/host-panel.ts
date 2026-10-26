export type BodyRegion = "head" | "chest" | "limbs" | "torso";
type Scores = Record<string, { score: number; reason: string }> | undefined;
const definitions: { key: string; name: string; region: BodyRegion }[] = [
  { key: "learning", name: "学习能力", region: "head" },
  { key: "professional", name: "专业能力", region: "torso" },
  { key: "math", name: "数理逻辑", region: "head" },
  { key: "execution", name: "执行力", region: "limbs" },
  { key: "fitness", name: "身体素质", region: "limbs" },
  { key: "social", name: "社交能力", region: "chest" },
  { key: "emotional", name: "情绪心性", region: "chest" },
  { key: "decision", name: "决策能力", region: "head" },
  { key: "finance", name: "财务素养", region: "head" },
];
function valid(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}
export function coreTalents(scores?: Scores) {
  return definitions.map((definition) => {
    const raw = scores?.[definition.key];
    let score = valid(raw?.score) ? raw.score : null;
    let reason = raw?.reason || "尚无评估依据，请先完成能力评估。";
    if (definition.key === "emotional") {
      const mindset = scores?.mindset;
      score =
        score !== null && valid(mindset?.score)
          ? Math.round((score + mindset.score) / 2)
          : null;
      reason = `情绪管理：${raw?.reason || "待补充"}；心性韧性：${mindset?.reason || "待补充"}。展示分为两项等权均值，不修改原记录。`;
    }
    if (definition.key === "learning" && scores?.language)
      reason += ` 语言能力：${valid(scores.language.score) ? scores.language.score : "待评估"}；${scores.language.reason}。学习分未额外加权。`;
    const tone =
      score === null
        ? "unknown"
        : score < 60
          ? "weak"
          : score >= 80
            ? "strong"
            : "normal";
    const comment =
      tone === "unknown"
        ? "等待扫描资料"
        : tone === "weak"
          ? "待打磨，优先从小步练习补强"
          : tone === "strong"
            ? "优质天赋，持续实践巩固优势 ⭐"
            : "稳步成长，积累将拓宽可能";
    return { ...definition, score, reason, tone, comment };
  });
}
export function hostVerdict(talents: ReturnType<typeof coreTalents>) {
  if (talents.some((x) => x.score === null))
    return {
      grade: "待评估",
      comment: "【检测到】资料尚未完整，请补充能力评估。",
    };
  const sorted = [...talents].sort((a, b) => b.score! - a.score!);
  const mean = talents.reduce((sum, x) => sum + x.score!, 0) / talents.length;
  return {
    grade:
      mean >= 90
        ? "优"
        : mean >= 70
          ? "良"
          : mean >= 60
            ? "稳步成长"
            : "蓄力中",
    comment: `【潜力评语】${sorted[0].name}、${sorted[1].name}是当前优势；${sorted.at(-1)!.name}值得优先打磨。以上为问答初始估计，持续行动与复测能补充判断。`,
  };
}
/** A single cancellable scan timeline; this never evaluates or writes account data. */
export function scanFrame(elapsed: number, reduced = false) {
  const progress = reduced
    ? 1
    : Math.max(0, Math.min(1, (elapsed - 800) / 3200));
  const phase =
    reduced || elapsed >= 5600
      ? "idle"
      : elapsed < 800
        ? "intro"
        : elapsed < 4000
          ? "scanning"
          : "complete";
  return { phase, progress, height: 1.6 - progress * 3.2 };
}
