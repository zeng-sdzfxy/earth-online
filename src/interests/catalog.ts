import type {
  InterestAnswers,
  InterestCatalog,
  InterestHorizon,
  InterestResult,
} from "./contracts.ts";
export const horizonLabels: Record<Exclude<InterestHorizon, null>, string> = {
  try: "仅想尝试",
  sustain: "愿意持续探索",
  decline: "暂不考虑",
};
export const interestCatalog: InterestCatalog = {
  version: 1,
  title: "兴趣探索 v1",
  source:
    "本系统自编领域目录与本地探索规则；不是标准测评，也不是完整的兴趣分类。",
  domains: [
    { key: "writing", label: "阅读写作", example: "一段短文或一本手边的书" },
    {
      key: "technology",
      label: "技术制作",
      example: "一个身边的小工具或纸上原型",
    },
    { key: "arts", label: "艺术表达", example: "一张速写、照片或一小段旋律" },
    {
      key: "outdoors",
      label: "运动户外",
      example: "一个熟悉场所的户外活动主题",
    },
    { key: "nature", label: "自然观察", example: "身边一种植物或天气现象" },
    {
      key: "social",
      label: "交流协作",
      example: "一个共同感兴趣的话题或小项目",
    },
  ],
  activities: [
    {
      key: "learn",
      label: "了解与阅读",
      instruction: "查阅一份手边材料，记下一条新发现",
    },
    {
      key: "make",
      label: "动手尝试",
      instruction: "围绕主题做一个低成本小样或纸上方案",
    },
    {
      key: "express",
      label: "记录与表达",
      instruction: "用文字、图像或声音记录一个想法",
    },
    {
      key: "collaborate",
      label: "交流与协作",
      instruction: "拟一份交流提纲；有合适且愿意的伙伴时再交流",
    },
  ],
};
export function analyzeInterests(
  a: InterestAnswers,
  generatedAt: string,
): InterestResult {
  const tags = interestCatalog.domains
    .filter((d) => d.key in a.domains)
    .map((d) => ({ domain: d.key, label: d.label, ...a.domains[d.key] }));
  let remaining = a.weeklyMinutes;
  const candidates: InterestResult["candidates"] = [];
  const eligible = tags
    .filter(
      (d) =>
        d.preference !== null && d.preference >= 3 && d.horizon !== "decline",
    )
    .sort((x, y) => y.preference! - x.preference!);
  const activity = interestCatalog.activities.find((x) =>
    a.activities.includes(x.key),
  );
  if (
    activity &&
    remaining !== null &&
    a.sessionMinutes !== null &&
    remaining >= 5 &&
    a.sessionMinutes >= 5
  ) {
    for (const d of eligible) {
      if (remaining < 5) break;
      const minutes = Math.min(20, remaining, a.sessionMinutes);
      remaining -= minutes;
      const domain = interestCatalog.domains.find((x) => x.key === d.domain)!;
      candidates.push({
        domain: d.domain,
        title: domain.label + " · 一次小探索",
        activity: domain.example + "：" + activity.instruction,
        minutes,
        basis: `本人选择「${d.label}」，当前偏好${d.preference}/4；长期意愿：${d.horizon === null ? "未知" : horizonLabels[d.horizon]}；活动「${activity.label}」。每周${a.weeklyMinutes}分钟、单次${a.sessionMinutes}分钟，共用每周预算。`,
        route:
          d.horizon === "sustain"
            ? "若尝试后仍感兴趣，可继续同领域小项目；是否成为长期目标由本人另行决定。"
            : "先做一次尝试，再决定继续、换方向或停止；长期意愿未知时不推断目标。",
        observe:
          "记录是否愿意再做、哪些部分有趣、实际耗时与现实限制；不据一次尝试判断能力。",
      });
    }
  }
  const explanation = !tags.length
    ? "尚未选择领域；不从空白推断不感兴趣。"
    : !eligible.length
      ? "尚无当前偏好≥3且未暂不考虑的领域；没有强行推荐。"
      : !activity
        ? "请选择至少一种愿意尝试的活动。"
        : a.weeklyMinutes === null || a.sessionMinutes === null
          ? "时间未知：明确每周和单次意愿后才能形成探索候选。"
          : a.weeklyMinutes === 0 || a.sessionMinutes === 0
            ? "本次明确投入0分钟，保留兴趣但不安排探索。"
            : a.weeklyMinutes < 5 || a.sessionMinutes < 5
              ? "当前时间不足5分钟，暂不生成探索候选。"
              : `按偏好从高到低、同偏好按目录顺序分配；每条最多20分钟、至少5分钟，全部候选共用每周预算。只采用目录中首个已选活动，其余偏好保留；预算不足的领域本次未安排。`;
  return {
    methodVersion: "exploration_v1",
    generatedAt,
    source: interestCatalog.source,
    limitations:
      "本人本次自述，不是能力、职业适配或资质结论；不读取其他资料、不调用模型，不发布任务、不覆盖主线、不发奖励。时间是计划意愿，不是实际耗时。",
    tags,
    candidates,
    remainingMinutes: remaining,
    explanation,
  };
}
