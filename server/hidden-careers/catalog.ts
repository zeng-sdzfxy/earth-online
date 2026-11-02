export const HIDDEN_NOTICE =
  "隐藏职业是固定规则的游戏探索线索，只读取你明确关联的技能自评，不是职业胜任、专业认证或执业资格。所有条件始终可见；检查才记录首次发现，不自动选择方向或发奖。";
export const HIDDEN_CAREERS = [
  {
    key: "ai_architect",
    name: "AI 架构师",
    description: "探索程序、算法与AI知识之间的连接。",
    ruleVersion: 1,
    requirements: [
      {
        key: "programming",
        name: "程序设计练习",
        targetLevel: 2,
        defaultSkill: "python",
      },
      {
        key: "algorithm",
        name: "算法练习",
        targetLevel: 1,
        defaultSkill: "algorithm",
      },
      { key: "ai", name: "AI基础学习", targetLevel: 1, defaultSkill: "ai" },
    ],
  },
  {
    key: "research_explorer",
    name: "科研探索者",
    description: "从问题、验证与记录出发，探索科研实践方向。",
    ruleVersion: 1,
    requirements: [
      {
        key: "research",
        name: "科研实践",
        targetLevel: 1,
        defaultSkill: "research",
      },
    ],
  },
  {
    key: "entrepreneur",
    name: "创业者",
    description: "探索需求观察与小步验证。请自己明确关联技能，不从名称推断。",
    ruleVersion: 1,
    requirements: [
      {
        key: "observation",
        name: "需求观察",
        targetLevel: 1,
        defaultSkill: null,
      },
      {
        key: "validation",
        name: "实践验证",
        targetLevel: 1,
        defaultSkill: null,
      },
    ],
  },
] as const;
