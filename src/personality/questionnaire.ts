import type {
  PersonalityAnswers,
  PersonalityResult,
  PersonalityState,
} from "./contracts.ts";
export const personalityDimensions = [
  {
    key: "social",
    title: "互动与恢复偏好",
    left: "独处或较少互动",
    right: "交流或更多互动",
  },
  {
    key: "planning",
    title: "安排事情的偏好",
    left: "先规划再推进",
    right: "边推进边调整",
  },
  {
    key: "exploration",
    title: "探索方式偏好",
    left: "熟悉路径与深入",
    right: "新路径与尝试",
  },
  {
    key: "expression",
    title: "思考表达的节奏",
    left: "先整理再表达",
    right: "在交流中整理",
  },
];
const prompts = [
  [
    "social1",
    "social",
    "忙碌一天后，我更愿意怎样恢复精力？",
    "独处安静一会儿",
    "和人聊聊或一起活动",
  ],
  [
    "social2",
    "social",
    "在有空闲的周末，我通常更偏好哪种安排？",
    "独处或与少数熟人相处",
    "参加互动较多的聚会",
  ],
  [
    "social3",
    "social",
    "进入不熟悉的群体时，我通常更偏好怎样参与？",
    "先观察，逐渐参与",
    "主动开始交流",
  ],
  [
    "planning1",
    "planning",
    "开始一件自己安排的事情时，我通常更偏好？",
    "先列出步骤",
    "先试一试再调整",
  ],
  [
    "planning2",
    "planning",
    "在有自由安排空间的一天，我通常更偏好？",
    "提前安排大致时段",
    "根据当时情况决定",
  ],
  [
    "planning3",
    "planning",
    "推进个人项目时，哪种方式更符合近期习惯？",
    "按预先安排的顺序",
    "根据新情况调整顺序",
  ],
  [
    "exploration1",
    "exploration",
    "尝试一种休闲活动时，我通常更偏好？",
    "继续熟悉的活动",
    "试试未接触的活动",
  ],
  [
    "exploration2",
    "exploration",
    "学习一个自选主题时，我近期更偏好？",
    "在熟悉主题继续深入",
    "接触不同主题获得新体验",
  ],
  [
    "exploration3",
    "exploration",
    "面对可自由选择的做事方式，我通常更偏好？",
    "使用熟悉的方法",
    "尝试不同的方法",
  ],
  [
    "expression1",
    "expression",
    "讨论一个新想法时，我通常更偏好？",
    "整理好思路后再说",
    "边说边整理思路",
  ],
  [
    "expression2",
    "expression",
    "需要表达个人看法时，我近期更偏好？",
    "留些时间准备",
    "在交流过程中形成表达",
  ],
  [
    "expression3",
    "expression",
    "和熟人讨论问题时，我更习惯？",
    "先想清楚再回应",
    "通过互动逐渐想清楚",
  ],
];
export const personalityQuestionnaire: PersonalityState["questionnaire"] = {
  version: 1,
  title: "情境偏好自述 v1",
  instruction:
    "回顾最近一个月，按本人感受选择。可以跳过任何题，也可以明确选择不了解；两端没有优劣。",
  source:
    "本系统自编情境问卷 v1；本地描述规则 reflection_v1，未经过量表效度验证。",
  questions: prompts.map(([id, dimension, text, left, right]) => ({
    id,
    dimension,
    text,
    left,
    right,
  })),
};
export function personalityAnswerLabel(
  value: number,
  left: string,
  right: string,
) {
  return [left, `较偏向：${left}`, "视情境而定", `较偏向：${right}`, right][
    value
  ];
}
export function analyzePersonality(
  answers: PersonalityAnswers,
): PersonalityResult {
  return {
    questionnaireVersion: 1,
    methodVersion: "reflection_v1",
    source: personalityQuestionnaire.source,
    limitations:
      "仅反映本次本人回答，不代表固定人格、能力或诊断结果；不能用于职业分配或优劣判断。未填和未知不补造答案，不读取其他资料。",
    dimensions: personalityDimensions.map((d) => {
      const questions = personalityQuestionnaire.questions.filter(
          (q) => q.dimension === d.key,
        ),
        basis = questions
          .filter((q) => typeof answers[q.id] === "number")
          .map((q) => ({
            questionId: q.id,
            text: q.text,
            value: answers[q.id] as number,
            label: personalityAnswerLabel(
              answers[q.id] as number,
              q.left,
              q.right,
            ),
          }));
      const known = basis.length,
        unknown = questions.filter((q) => answers[q.id] === null).length,
        missing = questions.length - known - unknown,
        mean =
          known >= 2 ? basis.reduce((s, b) => s + b.value, 0) / known : null,
        varied =
          known >= 2 &&
          Math.max(...basis.map((b) => b.value)) -
            Math.min(...basis.map((b) => b.value)) >=
            3;
      const description =
        mean === null
          ? "信息不足：本方面至少需要2条明确回答，暂不生成倾向。"
          : varied
            ? "回答在不同情境中差异较大，本次保留情境差异，不归成固定倾向。"
            : mean < 1.5
              ? `在本次已回答情境中，较偏向${d.left}；可在其他情境继续观察。`
              : mean > 2.5
                ? `在本次已回答情境中，较偏向${d.right}；可在其他情境继续观察。`
                : "本次回答较居中，可能随情境调整，不归成固定倾向。";
      return {
        ...d,
        known,
        unknown,
        missing,
        mean,
        varied,
        description,
        basis,
      };
    }),
  };
}
