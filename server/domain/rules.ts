export { ATTRIBUTES, REWARDS } from "../../src/shared.ts";
export const ACHIEVEMENTS = [
  {
    key: "first_step",
    name: "启程者",
    description: "完成人生系统中的第一个任务",
    kind: "count" as const,
    target: 1,
  },
  {
    key: "steady_ten",
    name: "行动派",
    description: "累计完成 10 次任务",
    kind: "count" as const,
    target: 10,
  },
  {
    key: "long_game",
    name: "长期主义者",
    description: "累计完成 30 次任务",
    kind: "count" as const,
    target: 30,
  },
  {
    key: "hundred",
    name: "百步成章",
    description: "累计完成 100 次任务",
    kind: "count" as const,
    target: 100,
  },
  {
    key: "streak_7",
    name: "七日同行",
    description: "连续 7 个当地日，每天至少完成一个任务",
    kind: "streak" as const,
    target: 7,
  },
  {
    key: "streak_30",
    name: "三十日不辍",
    description: "连续 30 个当地日，每天至少完成一个任务",
    kind: "streak" as const,
    target: 30,
  },
];
export const SKILLS = [
  {
    key: "computer",
    name: "计算机基础",
    description: "理解计算机、网络与数据的基本原理",
    prerequisites: [],
  },
  {
    key: "python",
    name: "Python",
    description: "用程序解决一个真实问题",
    prerequisites: ["computer"],
  },
  {
    key: "algorithm",
    name: "数据结构与算法",
    description: "理解复杂度，练习建模与求解",
    prerequisites: ["python"],
  },
  {
    key: "ai",
    name: "人工智能",
    description: "理解机器学习并完成实验",
    prerequisites: ["algorithm"],
  },
  {
    key: "research",
    name: "科研实践",
    description: "提出问题、验证假设、记录成果",
    prerequisites: ["ai"],
  },
];
export function dateInZone(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export function shiftDate(day: string, delta: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}
export function levelFor(exp: number) {
  let level = 1,
    remaining = exp,
    threshold = 100;
  while (remaining >= threshold) {
    remaining -= threshold;
    level++;
    threshold = level * 100;
  }
  return { level, levelExp: remaining, nextLevelExp: threshold };
}
