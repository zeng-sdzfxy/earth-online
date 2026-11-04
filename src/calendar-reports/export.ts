import type { CalendarDocument } from "./contracts.ts";
const escape = (s: string) =>
  s.replace(/[\\`*_{}\[\]<>()#+.!|>-]/g, "\\$&").replace(/\r?\n/g, " ");
export function calendarMarkdown(report: CalendarDocument): string {
  const s = report.snapshot,
    w = s.window;
  return [
    "# 日历事实报告",
    `报告ID：${report.id}`,
    `规则：${s.ruleVersion}`,
    `当地窗口：${w.start} — ${w.end}（请求结束：${w.requestedEnd}；${w.partial ? "周期未结束" : "已结束周期/自选窗口"}）`,
    `时区：${w.timezone}`,
    `数据截止：${s.cutoff}`,
    `保存时间：${report.createdAt}`,
    `事实指纹：${s.fingerprint}`,
    "",
    "## 统计事实",
    `- 有效完成：${s.facts.validCompletions}次；行动天数：${s.facts.activeDays}/${w.days}。`,
    `- 净EXP：${s.facts.netExp}；净币：${s.facts.netCoins}。`,
    `- 窗口排期任务（含归档）：${s.facts.scheduledTasks}；其计划分钟：${s.facts.plannedMinutes}，非实测耗时。`,
    `- 原始主属性记录：${s.facts.observations}条，来源分别保留，不推断能力变化。`,
    "",
    "## 按日分布",
    "| 当地日期 | 有效完成 | 净EXP | 净币 |",
    "| --- | ---: | ---: | ---: |",
    ...s.activity.map(
      (d) => `| ${d.date} | ${d.completions} | ${d.netExp} | ${d.netCoins} |`,
    ),
    "",
    "## 完成依据",
    ...s.evidence.completions.map(
      (c) =>
        `- ${c.localDate} ${escape(c.title)}；完成ID ${c.id} / 修订${c.revision}；任务${c.taskId}。`,
    ),
    "",
    "## 口径与限制",
    ...s.limitations.map((t) => `- ${escape(t)}`),
    `- 无法归窗的保存时间未知主属性记录（全库计数）：${s.omittedUnknownTimes.observations}。`,
    "",
    "## 完整冻结依据（原值）",
    "```json",
    JSON.stringify(s.evidence, null, 2),
    "```",
    "",
  ].join("\n");
}
