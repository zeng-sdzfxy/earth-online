import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { ATTRIBUTES } from "../shared.ts";
import type { WeaknessScan, ScanEvidence } from "./contracts.ts";
import "./weakness.css";
type List = {
  items: { id: string; summary: string; days: number; createdAt: string }[];
  aiReady: boolean;
};
export function WeaknessPanel({
  approve,
}: {
  approve: (path: string, body: unknown, message: string) => Promise<boolean>;
}) {
  const [list, setList] = useState<List | null>(null),
    [scan, setScan] = useState<WeaknessScan | null>(null),
    [days, setDays] = useState(30),
    [useMemory, setUseMemory] = useState(false),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const keys = useRef(new Map<string, string>());
  const key = (s: string) => {
    if (!keys.current.has(s)) keys.current.set(s, crypto.randomUUID());
    return keys.current.get(s)!;
  };
  const refresh = async () => setList(await api<List>("/weaknesses"));
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function generate(e: FormEvent) {
    e.preventDefault();
    if (busy || !consent) return;
    const signature = `scan:${days}:${useMemory}`;
    await run(async () => {
      const result = await api<WeaknessScan>("/weaknesses/scan", {
        days,
        useMemory,
        consent: true,
        requestKey: key(signature),
      });
      setScan(result);
      keys.current.delete(signature);
      await refresh();
      setNotice("扫描已保存。观察是待核实建议，不是永久结论。");
    });
  }
  async function load(id: string) {
    await run(async () =>
      setScan(await api<WeaknessScan>(`/weaknesses/${id}`)),
    );
  }
  async function prepare(findingId: string, revision: number) {
    const signature = `prepare:${scan!.id}:${findingId}:${revision}`;
    await run(async () => {
      await api("/weaknesses/prepare", {
        scanId: scan!.id,
        findingId,
        revision,
        requestKey: key(signature),
      });
      keys.current.delete(signature);
      setScan(await api<WeaknessScan>(`/weaknesses/${scan!.id}`));
      setNotice("候选已准备，尚未发布。请核对具体任务后再批准。");
    });
  }
  async function reject(findingId: string, revision: number) {
    await run(async () =>
      setScan(
        await api<WeaknessScan>(
          `/weaknesses/${scan!.id}/findings/${findingId}/reject`,
          { revision },
        ),
      ),
    );
  }
  async function decide(id: string, revision: number, accepted: boolean) {
    await run(async () => {
      if (accepted) {
        const ok = await approve(
          `/weaknesses/proposals/${id}/approve`,
          { revision },
          "候选已批准，今日未完成系统任务已调整",
        );
        if (!ok)
          throw new Error("批准未完成，请检查任务或授权是否变化后刷新。");
      } else await api(`/weaknesses/proposals/${id}/reject`, { revision });
      setScan(await api<WeaknessScan>(`/weaknesses/${scan!.id}`));
      setNotice(
        accepted
          ? "候选已批准。已完成记录和主线保留，没有额外发奖。"
          : "候选已拒绝，任务没有改变。",
      );
    });
  }
  return (
    <section className="panel weakness-panel" aria-labelledby="weakness-title">
      <div className="eyebrow">SYSTEM / EVIDENCE & ACTION</div>
      <h2 id="weakness-title">弱点扫描与行动建议</h2>
      <p className="muted">
        根据有限记录寻找可尝试的改进，不给你贴永久标签。接受建议后先准备候选，批准后才调整今日未完成系统任务。
      </p>
      <form onSubmit={generate} className="weakness-controls">
        <label>
          扫描范围
          <select
            aria-label="扫描范围"
            value={days}
            disabled={busy}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>近7天</option>
            <option value={30}>近30天</option>
            <option value={90}>近90天</option>
          </select>
        </label>
        <label className="weakness-check">
          <input
            type="checkbox"
            checked={useMemory}
            disabled={busy}
            onChange={(e) => setUseMemory(e.target.checked)}
          />
          本次使用已单独授权“弱点扫描”的记忆
        </label>
        <p className="small-text muted">
          既有对话/评估/任务用途不会自动扩大。可在
          <a href="#settings">长期记忆设置</a>逐条选择扫描用途。
        </p>
        <label className="weakness-check">
          <input
            type="checkbox"
            required
            checked={consent}
            disabled={busy}
            onChange={(e) => setConsent(e.target.checked)}
          />
          允许把所选窗口的任务、行动记录、自评及上方勾选的授权记忆发送给现有模型
        </label>
        <p className="small-text muted">
          不读取聊天。计划时长不等于实际耗时；自评不是客观测量。当前没有完整撤销行为轨迹或实时核查。每UTC日最多保存5次扫描和5个候选。
        </p>
        <button
          className="primary"
          disabled={busy || !consent || !list?.aiReady}
        >
          {busy ? "正在处理…" : "开始弱点扫描"}
        </button>
        {list && !list.aiReady && (
          <p className="form-error">系统模型未连接；已有扫描仍可查看。</p>
        )}
      </form>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="weakness-notice">
          {notice}
        </p>
      )}
      <details className="weakness-history">
        <summary>扫描历史（最近50次）</summary>
        <button
          className="text-button"
          disabled={busy}
          onClick={() => void run(refresh)}
        >
          刷新扫描历史
        </button>
        {list?.items.length === 0 && (
          <p>暂无扫描，授权后从一个时间窗口开始。</p>
        )}
        {list?.items.map((item) => (
          <button
            key={item.id}
            className="secondary"
            disabled={busy}
            onClick={() => void load(item.id)}
          >
            {new Date(item.createdAt).toLocaleString()} · {item.days}天 ·{" "}
            {item.summary.slice(0, 45)}
          </button>
        ))}
      </details>
      {scan && (
        <div className="weakness-report">
          <div className="weakness-window">
            <span className="tag">AI观察 · 待核实</span>
            <span>
              {scan.snapshot.start} 至 {scan.snapshot.end} ·{" "}
              {scan.snapshot.timezone}
            </span>
          </div>
          <p className="weakness-summary">{scan.result.summary}</p>
          <p className="muted small-text">
            截止 {new Date(scan.snapshot.cutoff).toLocaleString()}{" "}
            的历史快照。撤回授权不会重写旧报告，但会阻止旧候选生效；重新分析时使用当前授权。
          </p>
          <div className="weakness-facts">
            <span>
              有效完成 <strong>{scan.snapshot.facts.validCompletions}</strong>
            </span>
            <span>
              行动日期 <strong>{scan.snapshot.facts.activeDays}</strong>
            </span>
            <span>
              自评记录 <strong>{scan.snapshot.facts.selfReports}</strong>
            </span>
          </div>
          <p className="small-text muted">
            过去未取消或已完成的系统安排{" "}
            {scan.snapshot.facts.eligiblePastScheduled} 项，其中有效完成{" "}
            {scan.snapshot.facts.completedPastScheduled}{" "}
            项；不把今日未到期、取消的未完成任务记为失败。
          </p>
          <h3>证据边界</h3>
          <ul>
            {scan.result.limitations.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
          {scan.result.findings.length === 0 && (
            <p>本次没有形成可操作观察。数据不足不等于没有能力。</p>
          )}
          {scan.result.findings.map((f) => {
            const feedback = scan.feedback.find((v) => v.findingId === f.id),
              revision = feedback?.revision ?? 0;
            return (
              <article className="weakness-finding" key={f.id}>
                <div className="weakness-window">
                  <h3>{f.title}</h3>
                  <span className="tag">
                    {feedback?.state === "accepted"
                      ? "已采纳建议"
                      : feedback?.state === "rejected"
                        ? "已拒绝建议"
                        : "等待你判断"}
                  </span>
                </div>
                <p>{f.observation}</p>
                <div className="weakness-evidence">
                  {f.refs.map((ref) => (
                    <Evidence
                      key={ref}
                      item={scan.snapshot.evidence.find((e) => e.id === ref)!}
                    />
                  ))}
                </div>
                <h4>其他可能解释</h4>
                <ul>
                  {f.alternatives.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
                <h4>可尝试的下一步</h4>
                <p>{f.suggestion}</p>
                <div className="weakness-actions">
                  <button
                    className="secondary"
                    disabled={
                      busy ||
                      !list?.aiReady ||
                      scan.proposals.some(
                        (p) => p.findingId === f.id && p.status === "pending",
                      )
                    }
                    onClick={() => void prepare(f.id, revision)}
                  >
                    接受并生成候选调整
                  </button>
                  <button
                    className="text-button"
                    disabled={busy || feedback?.state === "rejected"}
                    onClick={() => void reject(f.id, revision)}
                  >
                    拒绝建议
                  </button>
                </div>
                <p className="small-text muted">
                  拒绝只记录判断；已经批准的任务不会自动回滚。
                </p>
              </article>
            );
          })}
          {scan.proposals.map((p) => (
            <article className="weakness-proposal" key={p.id}>
              <div className="weakness-window">
                <h3>候选任务调整</h3>
                <span className="tag">
                  {p.status === "pending"
                    ? "待批准 · 尚未发布"
                    : p.status === "approved"
                      ? "已批准发布"
                      : "已拒绝"}
                </span>
              </div>
              <p className="small-text muted">
                批准将替换今日未完成系统任务，已完成记录和主线保留；奖励继续由原规则结算，不立即发奖。
              </p>
              <ol>
                {p.tasks.map((t, i) => (
                  <li key={i}>
                    <strong>{t.title}</strong>
                    <span>
                      {t.minutes}分钟 ·{" "}
                      {ATTRIBUTES.find((a) => a.key === t.attribute)?.name ??
                        t.attribute}{" "}
                      ·{" "}
                      {
                        { easy: "简单", normal: "普通", hard: "困难" }[
                          t.difficulty
                        ]
                      }
                    </span>
                    <p>{t.rationale}</p>
                  </li>
                ))}
              </ol>
              {p.status === "pending" && (
                <div className="weakness-actions">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => void decide(p.id, p.revision, true)}
                  >
                    批准并调整今日任务
                  </button>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => void decide(p.id, p.revision, false)}
                  >
                    拒绝候选调整
                  </button>
                </div>
              )}
              <p className="small-text muted">
                任务、日期、主线或所用记忆授权变化后，旧候选不可批准，需要重新生成。
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
function Evidence({ item }: { item: ScanEvidence }) {
  return (
    <details>
      <summary>
        查看依据：{item.description}（{item.date}）
      </summary>
      <p>
        来源：
        {(
          {
            task: "任务安排",
            completion: "有效完成",
            self_report: "用户自评",
            confirmed_inference: "用户授权的推断（仍非事实）",
            user_confirmed_memory: "用户授权的记忆",
          } as Record<string, string>
        )[item.kind] ?? item.kind}
      </p>
      {item.data?.plannedMinutes !== undefined && (
        <p>计划时长：{String(item.data.plannedMinutes)}分钟，不是实际耗时</p>
      )}
      {item.data?.completedAt !== undefined && (
        <p>完成记录时间：{String(item.data.completedAt)}，不是学习时段</p>
      )}
      {item.data?.score !== undefined && (
        <p>自评分：{String(item.data.score)}</p>
      )}
      <p className="small-text muted">记录编号：{item.id}</p>
    </details>
  );
}
