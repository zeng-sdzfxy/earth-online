export function usageText(usage) {
  if (!usage?.available)
    return "费用统计暂不可用；真实单价未知时不估算，不按金额阻断AI。";
  const m = usage.month ?? {};
  const estimate =
    Number(m.priced) > 0
      ? `已知部分估算¥${(Number(m.estimatedCny) || 0).toFixed(4)}`
      : "费用待确认（没有已知计价）";
  return `本月（UTC）${Number(m.calls) || 0}次调用；${estimate}，未知计价${Number(m.unknown) || 0}次。${usage.monthlyReminderCny == null ? "提醒金额未填写。" : usage.reminderReached ? "已达到费用提醒，仍可继续使用。" : "费用仅统计和提醒。"}`;
}
