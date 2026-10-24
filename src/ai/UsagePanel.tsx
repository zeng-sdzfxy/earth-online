import { useEffect, useState } from "react";
import "./usage.css";
import { api } from "../api.ts";
type Totals = {
  calls: number;
  estimatedCny: number;
  unknown: number;
  failed: number;
  pending: number;
  inputTokens: number;
  outputTokens: number;
  priced: number;
};
type Usage = {
  available: boolean;
  monthKey: string;
  timezone: string;
  month: Totals;
  total: Totals;
  monthlyReminderCny: number | null;
  reminderReached: boolean;
  degraded: boolean;
  firstRecordedAt: string | null;
};
export function UsagePanel() {
  const [data, setData] = useState<Usage | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    setError("");
    try {
      setData(await api<Usage>("/ai/usage"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, []);
  const money = (n: number) =>
    new Intl.NumberFormat("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    }).format(n);
  return (
    <section className="panel usage-panel" aria-labelledby="usage-heading">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">AI / USAGE</div>
          <h2 id="usage-heading">AI 用量与费用</h2>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          刷新费用
        </button>
      </div>
      <p className="muted">
        仅统计和提醒，不因金额暂停
        AI。费用为按本机设置单价计算的估算，以供应商账单为准。
      </p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">正在读取费用统计…</p>}
      {data && !data.available && (
        <p>当前服务未启用费用记录，无法提供累计费用。</p>
      )}
      {data?.available && (
        <>
          {data.degraded && (
            <p role="alert">部分费用记录写入失败，以下统计可能不完整。</p>
          )}
          {data.reminderReached && (
            <p role="status">本月已知估算达到提醒金额，AI 仍可继续使用。</p>
          )}
          <div className="setting-row">
            <div>
              <h3>本月已知估算 · {data.monthKey}（UTC）</h3>
              <p>
                ¥ {money(data.month.estimatedCny)} · {data.month.calls} 次调用 ·{" "}
                {data.month.unknown} 次费用未知
              </p>
            </div>
            <span className="tag">
              {data.monthlyReminderCny === null
                ? "未设提醒金额"
                : `提醒金额 ¥ ${money(data.monthlyReminderCny)}`}
            </span>
          </div>
          <div className="setting-row">
            <div>
              <h3>自启用记录以来</h3>
              <p>
                已知估算 ¥ {money(data.total.estimatedCny)} · {data.total.calls}{" "}
                次调用 · {data.total.unknown} 次费用未知
              </p>
              <p>
                已上报输入 {data.total.inputTokens} / 输出{" "}
                {data.total.outputTokens} tokens；失败或中断 {data.total.failed}{" "}
                次，尚未结算 {data.total.pending} 次。
              </p>
            </div>
          </div>
          <p className="small-text muted">
            缺少上游用量或单价的调用计为未知；未知费用未包含在金额中，不能据此判断全部消费。历史调用不补算，进行中或服务中断的记录也可能未知。
          </p>
          <p className="small-text muted">
            单价与提醒金额由本机所有者设置，重启服务后生效；修改单价不重算旧调用。这里只读取统计，不发送聊天或记忆给模型。
          </p>
        </>
      )}
    </section>
  );
}
