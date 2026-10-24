import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import type {
  DecisionDetail,
  DecisionInput,
  DecisionSummary,
  DecisionVersion,
} from "./contracts.ts";
import "./decision.css";
const empty = (): DecisionInput => ({
  question: "",
  options: [
    { id: "option-1", title: "", description: "" },
    { id: "option-2", title: "", description: "" },
  ],
  constraints: "",
  horizon: "",
  values: "",
});
type Listing = { items: DecisionSummary[]; aiReady: boolean };
const axes = [
  { key: "advantages", name: "优势" },
  { key: "disadvantages", name: "劣势" },
  { key: "risks", name: "风险" },
  { key: "longTermImpact", name: "长期影响" },
] as const;
const Lines = ({ items }: { items: string[] }) => (
  <ul>
    {items.map((line, i) => (
      <li key={i}>{line}</li>
    ))}
  </ul>
);
export function DecisionPage() {
  const [listing, setListing] = useState<Listing | null>(null),
    [detail, setDetail] = useState<DecisionDetail | null>(null),
    [version, setVersion] = useState(1),
    [form, setForm] = useState<DecisionInput>(empty),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const retry = useRef<{ signature: string; key: string } | null>(null);
  const refresh = async () => setListing(await api<Listing>("/decisions"));
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  const selected = detail?.versions.find((v) => v.version === version);
  function loadVersion(v: DecisionVersion) {
    setVersion(v.version);
    setForm(structuredClone(v.input));
    retry.current = null;
    setError("");
    setNotice("");
  }
  async function open(id: string) {
    setBusy(true);
    setError("");
    try {
      const result = await api<DecisionDetail>(`/decisions/${id}`);
      setDetail(result);
      loadVersion(result.versions[0]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const payload = {
        ...form,
        ...(detail
          ? {
              decisionId: detail.decisionId,
              baseVersion: detail.versions[0].version,
            }
          : {}),
      },
      signature = JSON.stringify(payload);
    if (retry.current?.signature !== signature)
      retry.current = { signature, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<DecisionVersion>("/decisions/analyze", {
        ...payload,
        requestKey: retry.current.key,
      });
      setDetail({
        decisionId: result.decisionId,
        versions: [
          result,
          ...(detail?.versions.filter((v) => v.id !== result.id) ?? []),
        ],
      });
      setVersion(result.version);
      setForm(structuredClone(result.input));
      retry.current = null;
      setNotice(`V${result.version} 分析已保存。它是建议，尚未执行任何行动。`);
      await refresh().catch(() =>
        setNotice(
          `V${result.version} 已保存，历史列表暂时未刷新，可稍后刷新。`,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function addOption() {
    const used = new Set(form.options.map((o) => o.id)),
      id = Array.from({ length: 5 }, (_, i) => `option-${i + 1}`).find(
        (id) => !used.has(id),
      )!;
    setForm({
      ...form,
      options: [...form.options, { id, title: "", description: "" }],
    });
  }
  return (
    <div className="decision-page">
      <header className="page-heading">
        <div>
          <div className="eyebrow">SYSTEM / DECISION LAB</div>
          <h1>把选择看清，再决定。</h1>
          <p>比较方案、看清假设，把未知留给验证。最终决定由你作出。</p>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            setDetail(null);
            setVersion(1);
            setForm(empty());
            setError("");
            setNotice("");
            retry.current = null;
          }}
        >
          新建分析
        </button>
      </header>
      <div className="decision-disclosure">
        <span className="tag">AI 分析</span>
        <p>
          只使用本次填写的条件，不读取聊天或长期记忆，不自动改主线、创建任务或发奖。模型没有实时查证信息。
        </p>
      </div>
      <div className="decision-workspace">
        <section
          className="panel decision-input"
          aria-labelledby="decision-input-title"
        >
          <div className="eyebrow">YOUR CONDITIONS</div>
          <h2 id="decision-input-title">
            {detail ? "修正条件，重新比较" : "你在做什么选择？"}
          </h2>
          <form onSubmit={submit}>
            <label>
              选择问题
              <input
                aria-label="选择问题"
                value={form.question}
                onChange={(e) => setForm({ ...form, question: e.target.value })}
                required
                maxLength={300}
                disabled={busy}
                placeholder="例如：接下来三个月，项目实践还是系统课程？"
              />
            </label>
            <div className="decision-option-fields">
              {form.options.map((o, i) => (
                <fieldset key={o.id}>
                  <legend>候选方案 {i + 1}</legend>
                  <label>
                    方案名称
                    <input
                      aria-label={`方案${i + 1}名称`}
                      value={o.title}
                      maxLength={80}
                      required
                      disabled={busy}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          options: form.options.map((v) =>
                            v.id === o.id ? { ...v, title: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    具体做法
                    <textarea
                      aria-label={`方案${i + 1}说明`}
                      rows={2}
                      value={o.description}
                      maxLength={1000}
                      required
                      disabled={busy}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          options: form.options.map((v) =>
                            v.id === o.id
                              ? { ...v, description: e.target.value }
                              : v,
                          ),
                        })
                      }
                    />
                  </label>
                  {form.options.length > 2 && (
                    <button
                      type="button"
                      className="text-button"
                      disabled={busy}
                      onClick={() =>
                        setForm({
                          ...form,
                          options: form.options.filter((v) => v.id !== o.id),
                        })
                      }
                    >
                      移除方案 {i + 1}
                    </button>
                  )}
                </fieldset>
              ))}
            </div>
            {form.options.length < 5 && (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={addOption}
              >
                添加候选方案
              </button>
            )}
            <label>
              现实约束
              <textarea
                aria-label="现实约束"
                value={form.constraints}
                required
                maxLength={1500}
                rows={2}
                disabled={busy}
                onChange={(e) =>
                  setForm({ ...form, constraints: e.target.value })
                }
                placeholder="时间、资源、不可接受的代价；不清楚可如实填写未知"
              />
            </label>
            <label>
              考虑的时间范围
              <input
                aria-label="考虑的时间范围"
                value={form.horizon}
                required
                maxLength={120}
                disabled={busy}
                onChange={(e) => setForm({ ...form, horizon: e.target.value })}
                placeholder="例如：三个月学习，兼顾一年后的基础"
              />
            </label>
            <label>
              你更看重什么
              <textarea
                aria-label="你更看重什么"
                value={form.values}
                required
                maxLength={800}
                rows={2}
                disabled={busy}
                onChange={(e) => setForm({ ...form, values: e.target.value })}
                placeholder="例如：能坚持、能展示成果、保留转向的余地"
              />
            </label>
            <p className="form-hint">
              每次最多5个方案，每UTC日最多保存10次分析。失败保留输入，重试相同请求不会多存一版。
            </p>
            {listing && !listing.aiReady && (
              <p className="form-error">
                系统模型未连接，可以查看已有分析，稍后再生成。
              </p>
            )}
            <button className="primary" disabled={busy || !listing?.aiReady}>
              {busy
                ? "正在分析，请稍候…"
                : detail
                  ? "按修改条件生成新版本"
                  : "开始比较方案"}
            </button>
          </form>
        </section>
        <aside
          className="panel decision-history"
          aria-labelledby="decision-history-title"
        >
          <div className="eyebrow">SAVED / PRIVATE</div>
          <h2 id="decision-history-title">决策记录</h2>
          <p className="muted small-text">
            最近100个问题；版本保留原条件与结果。
          </p>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => void refresh().catch((e) => setError(e.message))}
          >
            刷新记录
          </button>
          {!listing && <p>正在读取…</p>}
          {listing?.items.length === 0 && (
            <p className="muted">还没有保存的分析。先写下问题与候选方案。</p>
          )}
          <div className="decision-history-list">
            {listing?.items.map((item) => (
              <button
                key={item.id}
                className={detail?.decisionId === item.id ? "active" : ""}
                disabled={busy}
                onClick={() => void open(item.id)}
              >
                <strong>{item.question}</strong>
                <span>
                  V{item.version} · {new Date(item.createdAt).toLocaleString()}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
      {busy && (
        <p role="status" className="decision-progress">
          正在处理；模型分析最长可能需要约90秒，其他成长功能保持独立。
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="decision-notice">
          {notice}
        </p>
      )}
      {selected && (
        <section
          className="panel decision-result"
          aria-labelledby="decision-result-title"
        >
          <div className="decision-result-heading">
            <div>
              <div className="eyebrow">ANALYSIS / CONDITIONAL</div>
              <h2 id="decision-result-title">方案比较</h2>
              <p className="muted small-text">
                AI 生成 · {new Date(selected.createdAt).toLocaleString()} ·
                未经外部核实
              </p>
            </div>
            <label>
              查看分析版本
              <select
                aria-label="查看分析版本"
                value={version}
                disabled={busy}
                onChange={(e) =>
                  loadVersion(
                    detail!.versions.find(
                      (v) => v.version === Number(e.target.value),
                    )!,
                  )
                }
              >
                {detail!.versions.map((v) => (
                  <option key={v.id} value={v.version}>
                    V{v.version} · {new Date(v.createdAt).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="decision-summary">{selected.result.summary}</p>
          <details className="decision-input-snapshot">
            <summary>查看本版本的输入条件</summary>
            <p>问题：{selected.input.question}</p>
            <p>约束：{selected.input.constraints}</p>
            <p>时间：{selected.input.horizon}</p>
            <p>价值偏好：{selected.input.values}</p>
            {selected.input.options.map((o) => (
              <p key={o.id}>
                {o.title}：{o.description}
              </p>
            ))}
          </details>
          <div className="decision-evidence">
            <div>
              <h3>分析依据的假设</h3>
              <Lines items={selected.result.assumptions} />
            </div>
            <div>
              <h3>仍然不知道的事</h3>
              <Lines items={selected.result.unknowns} />
            </div>
          </div>
          <p className="muted small-text">
            各方案按相同维度比较；窄屏可在表格内横向滑动。
          </p>
          <div
            className="decision-table-scroll"
            role="region"
            aria-label="方案比较表"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">比较维度</th>
                  {selected.input.options.map((o) => (
                    <th scope="col" key={o.id}>
                      {o.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {axes.map((axis) => (
                  <tr key={axis.key}>
                    <th scope="row">{axis.name}</th>
                    {selected.result.options.map((o) => (
                      <td key={o.optionId}>
                        <Lines items={o[axis.key]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="decision-recommendation">
            <span className="tag">条件性建议 · 等待你判断</span>
            <h3>
              {selected.result.recommendation.optionId
                ? `可考虑：${selected.input.options.find((o) => o.id === selected.result.recommendation.optionId)?.title}`
                : "目前不足以推荐某个方案"}
            </h3>
            <p>{selected.result.recommendation.reason}</p>
            <h4>建议成立的前提</h4>
            <Lines items={selected.result.recommendation.conditions} />
            <h4>先验证，再行动</h4>
            <Lines items={selected.result.recommendation.nextSteps} />
            <p className="muted small-text">
              本页只保存分析。涉及高影响行动，请先核实条件，再由你明确决定。
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
