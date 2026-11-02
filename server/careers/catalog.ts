import type { CareerDefinition } from "../../src/careers/contracts.ts";
export const CAREER_NOTICE =
  "职业路线仅用于学习探索，技能等级来自个人自评，不代表就业能力、专业认证或执业资格。实际资格与准入要求请向所在地主管部门及目标机构核实。";
export const CAREER_TEMPLATES: CareerDefinition[] = [
  {
    key: "programmer",
    origin: "template",
    templateVersion: 1,
    name: "程序员",
    description: "探索计算机与程序设计，逐步记录自己的学习和实践。",
    conditions: "愿意练习分解问题与编写程序；可按自己的时间安排。",
    explorations: [
      "选择一个小问题，写出解决步骤。",
      "完成一个小程序，记录输入、输出与待改进之处。",
    ],
    requirements: [
      {
        key: "foundation",
        name: "计算机基础练习",
        level: 1,
        skillKey: "computer",
      },
      {
        key: "programming",
        name: "程序设计练习",
        level: 1,
        skillKey: "python",
      },
    ],
  },
  {
    key: "teacher",
    origin: "template",
    templateVersion: 1,
    name: "教师",
    description: "探索知识组织、表达与学习支持；这里不进行教师资格认定。",
    conditions: "愿意练习清楚表达、倾听与复盘；真实教学活动遵守所在机构要求。",
    explorations: [
      "为一个熟悉的知识点写一份讲解提纲。",
      "试着向同伴讲解，记录需要改进的表达。",
    ],
    requirements: [
      { key: "subject", name: "学科知识学习", level: 1, skillKey: null },
      {
        key: "communication",
        name: "讲解与表达练习",
        level: 1,
        skillKey: null,
      },
    ],
  },
  {
    key: "doctor",
    origin: "template",
    templateVersion: 1,
    name: "医生",
    description:
      "了解医学学习方向和职业边界；自评与探索不构成诊疗能力或执业许可。",
    conditions: "从公开学习资料了解方向；不以本系统结果开展诊疗。",
    explorations: [
      "了解医学学习包含哪些领域，记录自己的疑问。",
      "整理公开的职业介绍中需要进一步核实的学习与资格信息。",
    ],
    requirements: [
      { key: "medical_basics", name: "医学基础学习", level: 1, skillKey: null },
      {
        key: "scientific_reading",
        name: "科学阅读练习",
        level: 1,
        skillKey: null,
      },
    ],
  },
  {
    key: "engineer",
    origin: "template",
    templateVersion: 1,
    name: "工程师",
    description: "探索问题建模、工程基础与实践记录；不授予职称或专业资质。",
    conditions: "选择具体工程方向再补充学习要求，真实项目遵守所在机构要求。",
    explorations: [
      "观察一个日常物品，画出组成与功能示意。",
      "记录一个小设计的目标、约束与验证办法。",
    ],
    requirements: [
      {
        key: "engineering_basics",
        name: "工程基础学习",
        level: 1,
        skillKey: null,
      },
      { key: "practice", name: "设计与实践记录", level: 1, skillKey: null },
    ],
  },
];
