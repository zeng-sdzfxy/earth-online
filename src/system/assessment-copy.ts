import { CHOICE_QUESTIONS, QUICK_CHOICE_QUESTIONS } from "./questionnaire.ts";
const labels = new Map(
  CHOICE_QUESTIONS.map((q) => [q.id, `${q.name}第${q.id.split("_").at(-1)}题`]),
);
labels.set("learning_2", "“一周后复述所学内容”的知识复述题");
labels.set("learning_3", "“检验方法适用条件”的方法迁移题");
for (const q of QUICK_CHOICE_QUESTIONS) {
  labels.set(
    q.id,
    `${q.name}${q.id.endsWith("_habit") ? "行为频率题" : "情境选择题"}`,
  );
}
// Presentation only: retain the assessment text in storage and exports.
export function readableAssessmentReason(value: string): string {
  return value
    .replace(
      /\b[a-z]+_(?:[1-3]|habit|scenario)\b/gi,
      (key) => labels.get(key.toLowerCase()) ?? key,
    )
    .replace(/\bwritten\b/gi, "经历问答")
    .replace(/\bchoices\b/gi, "情境作答")
    .replace(/\bscales\b/gi, "自述量表");
}
