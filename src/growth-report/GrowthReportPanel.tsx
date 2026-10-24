import { useEffect, useState, useRef } from "react";
import { api } from "../api.ts";
import "../ai/usage.css";
type GrowthReport = {
  id: string;
  createdAt: string;
  snapshot: {
    start: string;
    end: string;
    timezone: string;
    cutoff: string;
    days: number;
    ruleVersion: number;
    facts: {
      validCompletions: number;
      netExp: number;
      netCoins: number;
      activeDays: number;
      selfReports: number;
      practiceByAttribute: Record<string, number>;
    };
    evidence: {
      id: string;
      date: string;
      description: string;
      data: unknown;
    }[];
  };
  result: {
    summary: string;
    observations: { text: string; refs: string[] }[];
    nextSteps: string[];
    limitations: string[];
  };
};
export function GrowthReportPanel() {
  const [days, setDays] = useState(7),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [items, setItems] = useState<
      { id: string; days: number; created_at: string }[]
    >([]),
    [report, setReport] = useState<GrowthReport | null>(null);
  const key = useRef<string | null>(null);
  const refresh = async () =>
    setItems((await api<{ items: typeof items }>("/growth-reports")).items);
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  async function generate() {
    setBusy(true);
    setError("");
    key.current ??= crypto.randomUUID();
    try {
      const r = await api<GrowthReport>("/growth-reports", {
        days,
        consent,
        requestKey: key.current,
      });
      setReport(r);
      key.current = null;
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel usage-panel growth-report-panel"
      aria-labelledby="growth-report-heading"
    >
      <div className="panel-heading">
        <div>
          <div className="eyebrow">REPORT / SAVED SNAPSHOT</div>
          <h2 id="growth-report-heading">AI 成长报告</h2>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void refresh().catch((e) => setError(e.message))}
        >
          刷新报告历史
        </button>
      </div>
      <p className="muted">
        统计事实与 AI 解读分开保存，报告只提供复盘建议，不改变任务、主线或奖励。
      </p>
      <label>
        报告范围{" "}
        <select
          aria-label="AI报告范围"
          disabled={busy}
          value={days}
          onChange={(e) => {
            setDays(Number(e.target.value));
            setConsent(false);
            key.current = null;
          }}
        >
          <option value={1}>日报 · 当地今天</option>
          <option value={7}>近7天 · 含今天</option>
          <option value={30}>近30天 · 含今天</option>
        </select>
      </label>
      <p>
        <label>
          <input
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => setConsent(e.target.checked)}
          />{" "}
          我同意本次将所选窗口的任务、有效完成、奖励净值和自评发送给模型生成报告；不使用聊天或长期记忆。
        </label>
      </p>
      <button
        className="primary"
        disabled={busy || !consent}
        onClick={() => void generate()}
      >
        {busy ? "正在生成报告…" : "生成并保存AI报告"}
      </button>
      {error && <p role="alert">{error}</p>}
      {report && (
        <article className="growth-report-result">
          <h3>
            已保存报告 · {report.snapshot.start} — {report.snapshot.end}
          </h3>
          <p className="small-text muted">
            {report.snapshot.timezone} · 截止 {report.snapshot.cutoff} ·
            统计规则 v{report.snapshot.ruleVersion}
          </p>
          <h3>系统统计事实</h3>
          <p>
            有效完成 {report.snapshot.facts.validCompletions} 次 · 行动{" "}
            {report.snapshot.facts.activeDays} 天 · 净 EXP{" "}
            {report.snapshot.facts.netExp} · 净系统币{" "}
            {report.snapshot.facts.netCoins} · 自评{" "}
            {report.snapshot.facts.selfReports} 条
          </p>
          <p className="small-text muted">
            净值包括窗口流水中的撤销和兑换；计划分钟不是实际耗时，自评不等于客观能力。
          </p>
          <h3>AI 解读 · 待本人核实</h3>
          <p>{report.result.summary}</p>
          {report.result.observations.map((o, i) => (
            <div key={i}>
              <p>{o.text}</p>
              <details>
                <summary>查看原始证据</summary>
                {o.refs.map((ref) => {
                  const e = report.snapshot.evidence.find((x) => x.id === ref);
                  return (
                    <p key={ref}>
                      {e?.date} · {e?.description}
                      <br />
                      <code>{JSON.stringify(e?.data)}</code>
                    </p>
                  );
                })}
              </details>
            </div>
          ))}
          <h3>下一步建议 · 未执行</h3>
          <ul>
            {report.result.nextSteps.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <h3>限制</h3>
          <ul>
            {report.result.limitations.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <p>此报告保留生成时的快照，后来的撤销或新增记录不会重写旧报告。</p>
          <button
            className="secondary"
            onClick={() => {
              const blob = new Blob([JSON.stringify(report, null, 2)], {
                type: "application/json",
              });
              const url = URL.createObjectURL(blob),
                a = document.createElement("a");
              a.href = url;
              a.download = `growth-report-${report.id}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            下载当前报告JSON
          </button>
        </article>
      )}
      <details>
        <summary>已保存的AI报告（最近100份）</summary>
        {!items.length && <p>还没有保存报告。</p>}
        {items.map((i) => (
          <p key={i.id}>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void api<GrowthReport>("/growth-reports/" + i.id)
                  .then(setReport)
                  .catch((e) => setError(e.message))
                  .finally(() => setBusy(false));
              }}
            >
              {i.days === 1 ? "日报" : `近${i.days}天`} ·{" "}
              {new Date(i.created_at).toLocaleString()}
            </button>
          </p>
        ))}
      </details>
    </section>
  );
}
