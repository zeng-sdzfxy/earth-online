import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api, ApiError } from "../api.ts";
import type {
  CalendarSelection,
  CalendarHistory,
  CalendarSnapshot,
  CalendarDocument,
} from "./contracts.ts";
import { calendarMarkdown } from "./export.ts";
import "./calendar-reports.css";
const titles = { week: "自然周", month: "自然月", custom: "自选日期" };
export function CalendarReportPanel({ timezone }: { timezone: string }) {
  const [history, setHistory] = useState<CalendarHistory | null>(null),
    [kind, setKind] = useState<CalendarSelection["kind"]>("week"),
    [anchor, setAnchor] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [view, setView] = useState<{
      snapshot: CalendarSnapshot;
      document: CalendarDocument | null;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [consent, setConsent] = useState(false),
    [needsPreview, setNeedsPreview] = useState(false);
  const retry = useRef<{ json: string; key: string } | null>(null);
  const loadHistory = useCallback(async () => {
    const h = await api<CalendarHistory>("/calendar-reports");
    setHistory(h);
    setAnchor((v) => v || h.today);
    setStart((v) => v || h.today);
    setEnd((v) => v || h.today);
    return h;
  }, []);
  useEffect(() => {
    void loadHistory().catch((e) => setError(e.message));
  }, [loadHistory]);
  function edit() {
    setView(null);
    setConsent(false);
    setError("");
    retry.current = null;
    setNeedsPreview(false);
  }
  const selection: CalendarSelection =
    kind === "custom" ? { kind, start, end } : { kind, anchor };
  async function preview(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setConsent(false);
    setNeedsPreview(true);
    retry.current = null;
    try {
      const query = new URLSearchParams(selection);
      const s = await api<CalendarSnapshot>(
        "/calendar-reports/preview?" + query.toString(),
      );
      setView({ snapshot: s, document: null });
      setNeedsPreview(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "预览失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!view || view.document || busy || !consent || needsPreview) return;
    setBusy(true);
    setError("");
    const body = {
        window: view.snapshot.window.selection,
        expectedFingerprint: view.snapshot.fingerprint,
        consent: true,
      },
      json = JSON.stringify(body);
    if (retry.current?.json !== json)
      retry.current = { json, key: crypto.randomUUID() };
    try {
      const document = await api<CalendarDocument>("/calendar-reports", {
        ...body,
        requestKey: retry.current.key,
      });
      setView({ snapshot: document.snapshot, document });
      setConsent(false);
      retry.current = null;
      await loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，请重试");
      if (e instanceof ApiError && e.status === 409) {
        setNeedsPreview(true);
        setConsent(false);
      }
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const document = await api<CalendarDocument>("/calendar-reports/" + id);
      setView({ snapshot: document.snapshot, document });
      setConsent(false);
      setNeedsPreview(false);
      retry.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "历史读取失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  function download(markdown: boolean) {
    if (!view?.document) return;
    const report = view.document,
      url = URL.createObjectURL(
        new Blob(
          [
            markdown
              ? calendarMarkdown(report)
              : JSON.stringify(report, null, 2),
          ],
          {
            type: markdown
              ? "text/markdown;charset=utf-8"
              : "application/json;charset=utf-8",
          },
        ),
      );
    const link = document.createElement("a");
    link.href = url;
    link.download = `calendar-report-${report.id}.${markdown ? "md" : "json"}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const snapshot = view?.snapshot,
    w = snapshot?.window;
  const stamp = (at: string) =>
    /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(at) && Number.isFinite(Date.parse(at))
      ? new Date(at).toLocaleString("zh-CN", {
          timeZone: w?.timezone ?? timezone,
          hour12: false,
        })
      : `时刻未知（原值：${at}）`;

  return (
    <section
      className="panel calendar-report-panel"
      aria-labelledby="calendar-report-heading"
    >
      <div className="panel-heading">
        <div>
          <div className="eyebrow">CALENDAR / FACTS AT A POINT IN TIME</div>
          <h2 id="calendar-report-heading">日历事实报告</h2>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          刷新事实报告历史
        </button>
      </div>
      <p>
        按自然周、自然月或自选当地日期复盘。只统计已保存的事实，不调用模型；周一为一周开始，当前周期尚未结束时只统计到今天。
      </p>
      {error && (
        <div className="calendar-report-error" role="alert">
          {error}
          <p>
            选择与已有内容保留。读取失败可重试；事实变化后请重新预览再保存。
          </p>
        </div>
      )}
      {!history && !error && <p role="status">正在读取报告目录…</p>}
      <form onSubmit={preview}>
        <fieldset
          disabled={busy || !history}
          className="calendar-report-controls"
        >
          <label>
            日历窗口
            <select
              aria-label="日历窗口"
              value={kind}
              onChange={(e) => {
                edit();
                setKind(e.target.value as CalendarSelection["kind"]);
              }}
            >
              <option value="week">自然周 · 周一至周日</option>
              <option value="month">自然月 · 1日至月末</option>
              <option value="custom">自选日期 · 最多366日</option>
            </select>
          </label>
          {kind === "custom" ? (
            <>
              <label>
                开始日期
                <input
                  type="date"
                  required
                  value={start}
                  max={history?.today}
                  onChange={(e) => {
                    edit();
                    setStart(e.target.value);
                  }}
                />
              </label>
              <label>
                结束日期
                <input
                  type="date"
                  required
                  value={end}
                  max={history?.today}
                  onChange={(e) => {
                    edit();
                    setEnd(e.target.value);
                  }}
                />
              </label>
            </>
          ) : (
            <label>
              周期参考日期
              <input
                type="date"
                required
                value={anchor}
                max={history?.today}
                onChange={(e) => {
                  edit();
                  setAnchor(e.target.value);
                }}
              />
            </label>
          )}
          <button className="primary" type="submit">
            预览本窗口事实
          </button>
        </fieldset>
      </form>
      {snapshot && w && (
        <article className="calendar-report-result">
          <header className="calendar-report-ruler">
            <span>
              {view.document ? "已保存 · 冻结版本" : "预览 · 尚未保存"} /{" "}
              {titles[w.selection.kind]}
            </span>
            <h3>
              {w.start} <span>—</span> {w.end}
            </h3>
            <p>
              请求结束 {w.requestedEnd} ·{" "}
              {w.partial ? "周期未结束，仅统计到当地今天" : "完整所选日期范围"}{" "}
              · 共{w.days}个当地日
            </p>
            <p>
              时区 {w.timezone} · 数据截止 {stamp(snapshot.cutoff)}
            </p>
            <small>
              规则 {snapshot.ruleVersion}
              {view.document && ` · 报告 ${view.document.id}`}
            </small>
          </header>
          <div className="calendar-report-facts">
            <div>
              <span>有效完成</span>
              <strong>{snapshot.facts.validCompletions} 次</strong>
            </div>
            <div>
              <span>行动天数</span>
              <strong>
                {snapshot.facts.activeDays} / {w.days}
              </strong>
            </div>
            <div>
              <span>窗口净EXP</span>
              <strong>{snapshot.facts.netExp}</strong>
            </div>
            <div>
              <span>窗口净币</span>
              <strong>{snapshot.facts.netCoins}</strong>
            </div>
          </div>
          {!snapshot.facts.validCompletions && (
            <p className="muted">
              所选日期内没有有效完成记录；不能据此判断没有行动，也不推断突破或失败原因。
            </p>
          )}
          <p>
            窗口排期任务（含归档）{snapshot.facts.scheduledTasks}项，其计划分钟
            {snapshot.facts.plannedMinutes}；原始主属性记录
            {snapshot.facts.observations}
            条。计划分钟不是实际耗时，缺失的自评不填零。
          </p>
          <details>
            <summary>查看每日分布与窗口练习经验</summary>
            <div
              className="calendar-report-table"
              tabIndex={0}
              aria-label="按日统计表"
            >
              <table>
                <thead>
                  <tr>
                    <th>当地日期</th>
                    <th>有效完成</th>
                    <th>净EXP</th>
                    <th>净币</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.activity.map((d) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{d.completions}</td>
                      <td>{d.netExp}</td>
                      <td>{d.netCoins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              以下为本窗口游戏练习经验净值，不代表真实能力变化，也不是截至目前累计值。
            </p>
            {Object.entries(snapshot.facts.practiceByAttribute).length ? (
              Object.entries(snapshot.facts.practiceByAttribute).map(
                ([key, value]) => (
                  <p key={key}>
                    {key}：{value} EXP
                  </p>
                ),
              )
            ) : (
              <p>本窗口没有按属性记录的练习流水。</p>
            )}
          </details>
          <details>
            <summary>
              查看完成依据（{snapshot.evidence.completions.length}条）
            </summary>
            {snapshot.evidence.completions.map((c) => (
              <div className="calendar-report-evidence" key={c.id}>
                <h4>{c.title}</h4>
                <p>
                  {c.localDate} · 完成ID {c.id} / 修订{c.revision} · 任务{" "}
                  {c.taskId}
                </p>
                <p>
                  完成保存时刻 {stamp(c.completedAt)} · 生成时当前任务属性{" "}
                  {c.attribute} / 计划分钟 {c.minutes}
                </p>
              </div>
            ))}
          </details>
          <details>
            <summary>查看任务与账本原始依据</summary>
            <pre>
              {JSON.stringify(
                {
                  tasks: snapshot.evidence.tasks,
                  ledger: snapshot.evidence.ledger,
                },
                null,
                2,
              )}
            </pre>
          </details>
          <details>
            <summary>查看主属性原始记录（来源分开）</summary>
            <p>
              保存时间不代表实际观察时间；不把AI和手动分数混算，不跨方法计算变化。
            </p>
            {snapshot.evidence.observations.map((o) => (
              <div key={o.id} className="calendar-report-evidence">
                <h4>
                  {o.attribute} · 原值 {o.score}
                </h4>
                <p>
                  来源 {o.source} · 保存 {stamp(o.savedAt)} · 记录 {o.id}
                </p>
                <p>定义版本 {o.definitionVersion ?? "未绑定"}</p>
                {o.definitionJson && <pre>{o.definitionJson}</pre>}
              </div>
            ))}
            <p>
              保存时间未知而无法归窗的主属性记录（全库计数）：
              {snapshot.omittedUnknownTimes.observations}，未编造日期。
            </p>
          </details>
          <details>
            <summary>统计口径与限制</summary>
            <ul>
              {snapshot.limitations.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p>
              最多2000条原始依据；超限拒绝生成，不静默截断。每人最多保存100份，旧报告不删除。
            </p>
            <p>事实指纹 {snapshot.fingerprint}</p>
          </details>
          {view.document ? (
            <div className="calendar-report-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => download(false)}
              >
                下载事实报告JSON
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => download(true)}
              >
                下载事实报告Markdown
              </button>
              <p>
                保存于 {stamp(view.document.createdAt)}
                ；后续记录变化不会重写这份报告。
              </p>
            </div>
          ) : (
            <div className="calendar-report-save">
              <label className="calendar-report-check">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={busy || needsPreview}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>我同意保存这个窗口的事实与原始依据</span>
              </label>
              <p>
                保存时重新核对事实，截止点取实际保存时刻；记录、日期或时区变化须重新预览。不会发奖或修改原资料。
              </p>
              {needsPreview && <p>当前内容未更新，请重新预览后再保存。</p>}
              <button
                className="primary"
                disabled={busy || !consent || needsPreview}
                onClick={() => void save()}
              >
                保存本窗口事实报告
              </button>
            </div>
          )}
        </article>
      )}
      <details className="calendar-report-history">
        <summary>
          已保存的事实报告（{history?.reports.length ?? 0} / 100）
        </summary>
        {!history?.reports.length && <p>还没有保存的事实报告。</p>}
        {history?.reports.map((r) => (
          <button
            className="secondary"
            key={r.id}
            disabled={busy}
            onClick={() => void open(r.id)}
          >
            {titles[r.window.selection.kind]} {r.window.start} — {r.window.end}{" "}
            · {r.createdAt} · {r.id.slice(0, 8)}
          </button>
        ))}
      </details>
    </section>
  );
}
