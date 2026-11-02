import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import type {
  ResearchRecord,
  ResearchSource,
  ResearchSuggestion,
  ResearchState,
  ResearchHistory,
} from "./contracts.ts";
import { decisionLabels } from "./contracts.ts";
import { ResearchMonitorPanel } from "./ResearchMonitorPanel.tsx";
import "./research.css";
type SuggestionDraft = Pick<
  ResearchSuggestion,
  "id" | "researchId" | "title" | "proposal" | "value" | "cost" | "risk"
>;
type Operation =
  | { kind: "record"; record: ResearchRecord }
  | { kind: "suggestion"; suggestion: SuggestionDraft }
  | {
      kind: "decision";
      id: string;
      decision: ResearchSuggestion["decision"];
      reason: string;
    };
const source = (): ResearchSource => ({
  title: "",
  url: "",
  claim: "",
  verification: "unverified",
  basis: "",
});
const record = (): ResearchRecord => ({
  id: crypto.randomUUID(),
  topic: "",
  date: new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()),
  sources: [source()],
  analysis: "",
  scope: "",
  limitations: "",
});
function RecordView({ item }: { item: ResearchRecord }) {
  return (
    <div className="research-detail">
      <header>
        <span className="tag">研究档案 · {item.date}</span>
        <h2>{item.topic}</h2>
      </header>
      <h3>外部资料陈述</h3>
      <p className="muted">
        来源内容与客观事实可能不同；“已核验”仅为记录者声明。
      </p>
      {item.sources.map((s, i) => (
        <section className="research-source" key={i}>
          <a href={s.url} target="_blank" rel="noopener noreferrer">
            {s.title} ↗
          </a>
          <small>{s.url}</small>
          <span className="tag">
            {s.verification === "verified"
              ? "记录者标记已核验"
              : "未经独立核验"}
          </span>
          <p>{s.claim}</p>
          {s.basis && <p>核验依据：{s.basis}</p>}
        </section>
      ))}
      <h3>分析判断</h3>
      <p>{item.analysis}</p>
      <div className="research-columns">
        <section>
          <h3>适用范围</h3>
          <p>{item.scope}</p>
        </section>
        <section>
          <h3>限制与未知</h3>
          <p>{item.limitations}</p>
        </section>
      </div>
    </div>
  );
}
function SuggestionView({ item }: { item: ResearchSuggestion }) {
  return (
    <>
      <h3>{item.title}</h3>
      <div className="research-status">
        <span className="tag">{decisionLabels[item.decision]}</span>
        <span>开发：未排期</span>
        <span>安装：未安装</span>
      </div>
      <p>{item.proposal}</p>
      <dl>
        <dt>价值</dt>
        <dd>{item.value}</dd>
        <dt>成本</dt>
        <dd>{item.cost}</dd>
        <dt>风险</dt>
        <dd>{item.risk}</dd>
      </dl>
      {item.reason && <p>决定原因：{item.reason}</p>}
    </>
  );
}
export function ResearchPage() {
  const [state, setState] = useState<ResearchState | null>(null),
    [selected, setSelected] = useState(""),
    [draft, setDraft] = useState<ResearchRecord | null>(null),
    [suggestion, setSuggestion] = useState<SuggestionDraft | null>(null),
    [decision, setDecision] = useState<{
      id: string;
      decision: ResearchSuggestion["decision"];
      reason: string;
    } | null>(null),
    [history, setHistory] = useState<ResearchHistory[] | null>(null),
    [version, setVersion] = useState<ResearchState | null>(null),
    [filter, setFilter] = useState("all"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    request = useRef<{ json: string; key: string } | null>(null);
  const editorKey = draft?.id ?? suggestion?.id ?? decision?.id;
  useEffect(() => {
    if (editorKey) {
      const editor = document.querySelector<HTMLElement>(".research-editor");
      editor?.scrollIntoView({ block: "start" });
      editor
        ?.querySelector<HTMLElement>("input,select,textarea")
        ?.focus({ preventScroll: true });
    }
  }, [editorKey]);
  async function load() {
    const next = await api<ResearchState>("/research");
    setState(next);
    return next;
  }
  useEffect(() => {
    let active = true;
    api<ResearchState>("/research")
      .then((s) => {
        if (active) setState(s);
      })
      .catch((e) => {
        if (active) setError("研究档案加载失败：" + e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function action(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试；输入仍保留");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(operation: Operation) {
    if (!state || lock.current) return;
    await action(async () => {
      const payload = { revision: state.revision, operation },
        json = JSON.stringify(payload);
      if (request.current?.json !== json)
        request.current = { json, key: crypto.randomUUID() };
      await api("/research", { ...payload, requestKey: request.current.key });
      try {
        await load();
      } catch {
        throw new Error(
          "保存已提交，但列表刷新失败。可重试同一保存或重新加载，输入仍保留。",
        );
      }
      request.current = null;
      if (operation.kind === "record") setSelected(operation.record.id);
      if (operation.kind === "suggestion") {
        setSelected(operation.suggestion.researchId);
        setFilter("all");
      }
      setDraft(null);
      setSuggestion(null);
      setDecision(null);
      setHistory(null);
      setVersion(null);
      setNotice("已保存，可在修订历史查看；不会自动开发或安装。");
    });
  }
  const current =
    state?.records.find((r) => r.id === selected) ?? state?.records[0];
  const editSuggestion = (s: ResearchSuggestion) =>
    setSuggestion({
      id: s.id,
      researchId: s.researchId,
      title: s.title,
      proposal: s.proposal,
      value: s.value,
      cost: s.cost,
      risk: s.risk,
    });
  return (
    <div className="research-page">
      <header className="research-heading">
        <div>
          <span className="eyebrow">PRODUCT RESEARCH / 手动档案</span>
          <h1>把发现存档，让更新有据可查。</h1>
          <p>资料陈述、分析判断与开发建议分别记录。采纳只进入候选计划。</p>
        </div>
        <div className="research-actions">
          <button
            disabled={!state || busy || !!draft || !!suggestion || !!decision}
            onClick={() => {
              setDraft(record());
              setSuggestion(null);
              setDecision(null);
              setNotice("");
            }}
          >
            新增研究档案
          </button>
          <button
            disabled={busy}
            onClick={() =>
              void action(async () => {
                setHistory(await api<ResearchHistory[]>("/research/history"));
                setVersion(null);
              })
            }
          >
            修订历史
          </button>
          <button
            disabled={busy}
            onClick={() =>
              void action(async () => {
                await load();
                setNotice("已重新加载；未保存输入仍保留。");
              })
            }
          >
            重新加载
          </button>
        </div>
      </header>
      <section className="panel research-boundary">
        <strong>建议 → 候选计划</strong>
        <p>
          开发中、待验收和已安装需要后续开发与交付证据。本页所有建议均为开发未排期、未安装；手动保存不会触发代码修改、软件安装、任务发布或部署。
        </p>
      </section>
      <ResearchMonitorPanel onChanged={load} />
      {error && (
        <div className="research-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <p className="research-notice" role="status">
          {notice}
        </p>
      )}
      {!state && !error && <p role="status">正在加载研究档案…</p>}
      {draft && (
        <section className="panel research-editor">
          <h2>
            {state?.records.some((r) => r.id === draft.id)
              ? "修订研究档案"
              : "新增研究档案"}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save({ kind: "record", record: draft });
            }}
          >
            <fieldset disabled={busy}>
              <div className="research-columns">
                <label>
                  研究主题
                  <input
                    required
                    maxLength={120}
                    value={draft.topic}
                    onChange={(e) =>
                      setDraft({ ...draft, topic: e.target.value })
                    }
                  />
                </label>
                <label>
                  研究日期
                  <input
                    type="date"
                    required
                    value={draft.date}
                    onChange={(e) =>
                      setDraft({ ...draft, date: e.target.value })
                    }
                  />
                </label>
              </div>
              <h3>公开来源与资料陈述</h3>
              <p className="muted">
                只保存公开域名链接，不访问链接或验证其内容。宣传与未知内容保持“未经独立核验”。
              </p>
              {draft.sources.map((s, i) => {
                const update = (patch: Partial<ResearchSource>) =>
                  setDraft({
                    ...draft,
                    sources: draft.sources.map((v, j) =>
                      i === j ? { ...v, ...patch } : v,
                    ),
                  });
                return (
                  <fieldset className="research-source" key={i}>
                    <legend>来源 {i + 1}</legend>
                    <label>
                      来源标题 {i + 1}
                      <input
                        required
                        maxLength={160}
                        value={s.title}
                        onChange={(e) => update({ title: e.target.value })}
                      />
                    </label>
                    <label>
                      来源链接 {i + 1}
                      <input
                        type="url"
                        required
                        maxLength={2000}
                        placeholder="https://example.org/reference"
                        value={s.url}
                        onChange={(e) => update({ url: e.target.value })}
                      />
                    </label>
                    <label>
                      资料陈述 {i + 1}
                      <textarea
                        aria-label={`资料陈述 ${i + 1}`}
                        required
                        maxLength={2000}
                        value={s.claim}
                        onChange={(e) => update({ claim: e.target.value })}
                      />
                    </label>
                    <label>
                      核验情况 {i + 1}
                      <select
                        aria-label={`核验情况 ${i + 1}`}
                        value={s.verification}
                        onChange={(e) =>
                          update({
                            verification: e.target
                              .value as ResearchSource["verification"],
                          })
                        }
                      >
                        <option value="unverified">未经独立核验</option>
                        <option value="verified">记录者标记已核验</option>
                      </select>
                    </label>
                    <label>
                      核验依据 {i + 1}
                      <textarea
                        aria-label={`核验依据 ${i + 1}`}
                        required={s.verification === "verified"}
                        maxLength={2000}
                        placeholder="已核验时必须填写方式、时间和证据；系统不代为认证"
                        value={s.basis}
                        onChange={(e) => update({ basis: e.target.value })}
                      />
                    </label>
                  </fieldset>
                );
              })}
              <button
                type="button"
                disabled={draft.sources.length >= 10}
                onClick={() =>
                  setDraft({ ...draft, sources: [...draft.sources, source()] })
                }
              >
                补充来源
              </button>
              {(["analysis", "scope", "limitations"] as const).map((key, i) => (
                <label key={key}>
                  {["分析判断", "适用范围", "限制与未知"][i]}
                  <textarea
                    aria-label={["分析判断", "适用范围", "限制与未知"][i]}
                    required
                    maxLength={
                      key === "analysis" ? 4000 : key === "scope" ? 1000 : 2000
                    }
                    rows={3}
                    value={draft[key]}
                    onChange={(e) =>
                      setDraft({ ...draft, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
              <div className="research-actions">
                <button className="primary" type="submit">
                  保存研究档案
                </button>
                <button type="button" onClick={() => setDraft(null)}>
                  取消编辑
                </button>
              </div>
            </fieldset>
          </form>
        </section>
      )}
      {suggestion && (
        <section className="panel research-editor">
          <h2>开发建议</h2>
          <p>
            来源：
            {state?.records.find((r) => r.id === suggestion.researchId)?.topic}
            。修改建议内容后回到待评估，旧决定保留。
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save({ kind: "suggestion", suggestion });
            }}
          >
            <fieldset disabled={busy}>
              {(["title", "proposal", "value", "cost", "risk"] as const).map(
                (key, i) => (
                  <label key={key}>
                    {
                      [
                        "建议标题",
                        "建议内容",
                        "预期价值",
                        "估计成本",
                        "风险与限制",
                      ][i]
                    }
                    {key === "title" ? (
                      <input
                        required
                        maxLength={120}
                        value={suggestion[key]}
                        onChange={(e) =>
                          setSuggestion({
                            ...suggestion,
                            [key]: e.target.value,
                          })
                        }
                      />
                    ) : (
                      <textarea
                        aria-label={
                          [
                            "建议标题",
                            "建议内容",
                            "预期价值",
                            "估计成本",
                            "风险与限制",
                          ][i]
                        }
                        required
                        maxLength={
                          key === "proposal"
                            ? 4000
                            : key === "risk"
                              ? 2000
                              : 1000
                        }
                        value={suggestion[key]}
                        onChange={(e) =>
                          setSuggestion({
                            ...suggestion,
                            [key]: e.target.value,
                          })
                        }
                      />
                    )}
                  </label>
                ),
              )}
              <div className="research-actions">
                <button className="primary">保存开发建议</button>
                <button type="button" onClick={() => setSuggestion(null)}>
                  取消编辑
                </button>
              </div>
            </fieldset>
          </form>
        </section>
      )}
      {decision && (
        <section className="panel research-editor">
          <h2>
            处理建议：
            {state?.suggestions.find((s) => s.id === decision.id)?.title}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save({ kind: "decision", ...decision });
            }}
          >
            <fieldset disabled={busy}>
              <label>
                建议决定
                <select
                  aria-label="建议决定"
                  value={decision.decision}
                  onChange={(e) =>
                    setDecision({
                      ...decision,
                      decision: e.target
                        .value as ResearchSuggestion["decision"],
                    })
                  }
                >
                  {Object.entries(decisionLabels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                决定原因
                <textarea
                  aria-label="决定原因"
                  required
                  maxLength={1000}
                  value={decision.reason}
                  onChange={(e) =>
                    setDecision({ ...decision, reason: e.target.value })
                  }
                />
              </label>
              <p>采纳后仍需单独开发、验证和授权交付。</p>
              <div className="research-actions">
                <button className="primary">保存决定</button>
                <button type="button" onClick={() => setDecision(null)}>
                  取消处理
                </button>
              </div>
            </fieldset>
          </form>
        </section>
      )}
      {state && (
        <div className="research-layout">
          <section className="panel research-index">
            <h2>
              研究档案 <small>{state.records.length}</small>
            </h2>
            {!state.records.length ? (
              <p>
                还没有研究档案。点击“新增研究档案”，先记录来源、发现和限制，再形成开发建议。
              </p>
            ) : (
              state.records.map((r) => (
                <button
                  key={r.id}
                  className={current?.id === r.id ? "selected" : ""}
                  onClick={() => setSelected(r.id)}
                  aria-pressed={current?.id === r.id}
                >
                  <time>{r.date}</time>
                  <strong>{r.topic}</strong>
                  <small>
                    {r.sources.length} 个来源 ·{" "}
                    {
                      state.suggestions.filter((s) => s.researchId === r.id)
                        .length
                    }{" "}
                    条建议
                  </small>
                </button>
              ))
            )}
          </section>
          <section className="panel research-content">
            {current ? (
              <>
                <RecordView item={current} />
                <div className="research-actions">
                  <button
                    disabled={busy || !!draft || !!suggestion || !!decision}
                    onClick={() => {
                      setDraft(structuredClone(current));
                      setSuggestion(null);
                      setDecision(null);
                    }}
                  >
                    修订档案
                  </button>
                  <button
                    disabled={busy || !!draft || !!suggestion || !!decision}
                    onClick={() => {
                      setSuggestion({
                        id: crypto.randomUUID(),
                        researchId: current.id,
                        title: "",
                        proposal: "",
                        value: "",
                        cost: "",
                        risk: "",
                      });
                      setDraft(null);
                      setDecision(null);
                    }}
                  >
                    新增开发建议
                  </button>
                </div>
                <hr />
                <div className="research-actions">
                  <h2>关联开发建议</h2>
                  <label>
                    建议筛选
                    <select
                      aria-label="建议筛选"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="all">全部决定</option>
                      {Object.entries(decisionLabels).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {!state.suggestions.some(
                  (s) =>
                    s.researchId === current.id &&
                    (filter === "all" || s.decision === filter),
                ) ? (
                  <p className="muted">
                    当前没有符合条件的建议；可以新增建议或切换筛选。
                  </p>
                ) : (
                  state.suggestions
                    .filter(
                      (s) =>
                        s.researchId === current.id &&
                        (filter === "all" || s.decision === filter),
                    )
                    .map((s) => (
                      <article className="research-suggestion" key={s.id}>
                        <SuggestionView item={s} />
                        <div className="research-actions">
                          <button
                            disabled={
                              busy || !!draft || !!suggestion || !!decision
                            }
                            aria-label={"处理建议：" + s.title}
                            onClick={() => {
                              setDecision({
                                id: s.id,
                                decision: s.decision,
                                reason: "",
                              });
                              setDraft(null);
                              setSuggestion(null);
                            }}
                          >
                            采纳 / 暂缓 / 拒绝
                          </button>
                          <button
                            disabled={
                              busy || !!draft || !!suggestion || !!decision
                            }
                            aria-label={"修订建议：" + s.title}
                            onClick={() => {
                              editSuggestion(s);
                              setDraft(null);
                              setDecision(null);
                            }}
                          >
                            修订建议
                          </button>
                        </div>
                      </article>
                    ))
                )}
              </>
            ) : (
              <p className="muted">
                选择研究档案后，在这里查看公开来源、分析与建议。
              </p>
            )}
          </section>
        </div>
      )}
      {history && (
        <section className="panel research-history">
          <div className="research-actions">
            <h2>修订历史</h2>
            <button
              onClick={() => {
                setHistory(null);
                setVersion(null);
              }}
            >
              收起历史
            </button>
          </div>
          <p>历史快照只读。旧决定和旧资料不会被后续修订覆盖。</p>
          {!history.length ? (
            <p>还没有修订记录。</p>
          ) : (
            history.map((h) => (
              <article key={h.revision}>
                <div>
                  <strong>
                    #{h.revision} · {h.title}
                  </strong>
                  <small>
                    {new Date(h.createdAt).toLocaleString("zh-CN")} ·{" "}
                    {h.kind === "record"
                      ? "档案修订"
                      : h.kind === "suggestion"
                        ? "建议修订"
                        : "建议决定"}
                  </small>
                  {h.decision && (
                    <p>
                      {decisionLabels[h.decision]} · {h.reason}
                    </p>
                  )}
                </div>
                <button
                  disabled={busy}
                  onClick={() =>
                    void action(async () =>
                      setVersion(
                        await api<ResearchState>(
                          "/research/versions/" + h.revision,
                        ),
                      ),
                    )
                  }
                >
                  查看版本 {h.revision}
                </button>
              </article>
            ))
          )}
          {version && (
            <div className="research-snapshot">
              <h2>只读版本 #{version.revision}</h2>
              {version.records.map((r) => (
                <details key={r.id}>
                  <summary>{r.topic}</summary>
                  <RecordView item={r} />
                  {version.suggestions
                    .filter((s) => s.researchId === r.id)
                    .map((s) => (
                      <article key={s.id}>
                        <SuggestionView item={s} />
                      </article>
                    ))}
                </details>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
