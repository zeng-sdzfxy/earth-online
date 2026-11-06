import { readableAssessmentReason } from "../system/assessment-copy.ts";
import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { type Attribute } from "../shared.ts";
import {
  METHOD_LABELS,
  type AttributeHistory,
  type HistoryMethod,
  type HistoryRecord,
} from "./contracts.ts";
import { comparableLinks } from "./series.ts";
import "./history.css";
const COLORS: Record<HistoryMethod, string> = {
  self_report: "#8bdfcf",
  ai_initial_v1: "#8baaff",
  ai_followup_v2: "#e8c78c",
  ai_action_v1: "#e5a3cd",
  legacy: "#b8a5eb",
};

export function AttributeHistoryPanel({
  attributes,
  timezone,
}: {
  attributes: Attribute[];
  timezone: string;
}) {
  const [attribute, setAttribute] = useState("learning"),
    [window, setWindow] = useState("90"),
    [method, setMethod] = useState("all");
  const [state, setState] = useState<AttributeHistory | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [refresh, setRefresh] = useState(0),
    [limit, setLimit] = useState(25),
    [selected, setSelected] = useState<string | null>(null);
  const request = useRef(0);
  // Refresh after any successful self-report append, including identical scores.
  useEffect(() => {
    const onRefresh = () => setRefresh((x) => x + 1);
    globalThis.addEventListener("attribute-history-refresh", onRefresh);
    return () =>
      globalThis.removeEventListener("attribute-history-refresh", onRefresh);
  }, []);
  const signature = JSON.stringify(
    attributes.map((a) => [a.key, a.score, a.assessedAt]),
  );
  useEffect(() => {
    const current = ++request.current;
    setLoading(true);
    setError("");
    setState(null);
    setSelected(null);
    setLimit(25);
    api<AttributeHistory>(
      `/attributes/history?attribute=${encodeURIComponent(attribute)}&window=${window}`,
    )
      .then((result) => {
        if (request.current === current) setState(result);
      })
      .catch((e) => {
        if (request.current === current)
          setError(e instanceof Error ? e.message : "无法加载历史，请重试");
      })
      .finally(() => {
        if (request.current === current) setLoading(false);
      });
    return () => {
      request.current++;
    };
  }, [attribute, window, refresh, signature, timezone]);
  const stamp = (raw: string | null) =>
    raw === null
      ? "未保存独立时间"
      : Number.isFinite(Date.parse(raw))
        ? new Date(raw).toLocaleString("zh-CN", {
            timeZone: state?.timezone ?? timezone,
            hour12: false,
          })
        : `${raw}（旧时间格式异常）`;
  const all = state?.records ?? [],
    visible = all.filter((r) => method === "all" || r.method === method),
    descending = [...visible].reverse(),
    detail = all.find((r) => r.id === selected);
  const timed = visible.filter((r) => r.localDate !== null),
    times = timed.map((r) => Date.parse(r.savedAt)),
    min = times.length ? times[0] : 0,
    max = times.length ? times[times.length - 1] : 0;
  const x = (r: HistoryRecord) =>
    max === min
      ? 350
      : 48 + ((Date.parse(r.savedAt) - min) / (max - min)) * 604;
  const y = (r: HistoryRecord) => 180 - r.score * 1.5;
  const ids = new Set(visible.map((r) => r.id));
  return (
    <section className="panel history-panel" aria-label="主属性历史">
      <div className="panel-heading">
        <h2>主属性 · 历史与依据</h2>
        <button
          className="secondary"
          onClick={() => setRefresh((n) => n + 1)}
          disabled={loading}
        >
          刷新历史
        </button>
      </div>
      <p className="muted">
        能力记录来自本人自评或AI评估；练习EXP独立，不换算为能力分数。
      </p>
      <div className="history-controls">
        <label>
          历史属性
          <select
            aria-label="历史属性"
            value={attribute}
            onChange={(e) => {
              setAttribute(e.target.value);
              setMethod("all");
            }}
          >
            {attributes.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          历史时间窗口
          <select
            aria-label="历史时间窗口"
            value={window}
            onChange={(e) => setWindow(e.target.value)}
          >
            <option value="7">最近7天</option>
            <option value="30">最近30天</option>
            <option value="90">最近90天（滚动三个月）</option>
            <option value="all">全部历史</option>
          </select>
        </label>
        <label>
          记录来源与方法
          <select
            aria-label="记录来源与方法"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setSelected(null);
              setLimit(25);
            }}
          >
            <option value="all">全部来源（不同方法不混算）</option>
            {Object.entries(METHOD_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading && <p role="status">正在读取历史记录…</p>}
      {error && (
        <div role="alert" className="history-error">
          历史加载失败：{error}。请检查连接后点击“刷新历史”重试。
        </div>
      )}
      {state && (
        <>
          <p className="history-window">
            {state.start
              ? `${state.start} 至 ${state.end}`
              : "全部历史（截至本次查询）"}{" "}
            · {state.timezone}
            <br />
            数据截止：{stamp(state.cutoff)} · {visible.length} 条记录
          </p>
          <p className="history-rule">
            同方法只表示同口径主观记录。AI逐次模型/量表版本未保存，仅展示独立点；旧来源与方法变化不计算增减。独立观察时间未知，横轴使用保存时间；空白日期不补零、不插值。
          </p>
          {!all.length ? (
            <p className="history-empty">
              {window === "all"
                ? "该属性尚无历史记录，属于缺失，不代表0或曾明确记录未知。可使用上方“记录新自评”。"
                : "本窗口没有记录；可切换“全部历史”查看更早记录，不补造历史。"}
            </p>
          ) : !visible.length ? (
            <p className="history-empty">
              此来源在本窗口没有记录，可切换其他来源。
            </p>
          ) : (
            <>
              {timed.length > 0 ? (
                <>
                  <div
                    className="history-chart-scroll"
                    tabIndex={0}
                    role="region"
                    aria-label="可横向滚动的历史图表"
                  >
                    <svg
                      className="history-chart"
                      viewBox="0 0 700 228"
                      role="group"
                      aria-label="属性历史趋势，点击记录点查看来源，横轴为保存时间"
                    >
                      {[0, 50, 100].map((n) => (
                        <g key={n}>
                          <line
                            x1="48"
                            x2="652"
                            y1={180 - n * 1.5}
                            y2={180 - n * 1.5}
                            stroke="var(--border)"
                          />
                          <text x="12" y={184 - n * 1.5}>
                            {n}
                          </text>
                        </g>
                      ))}
                      {comparableLinks(all)
                        .filter(([a, b]) => ids.has(a.id) && ids.has(b.id))
                        .map(([a, b]) => (
                          <line
                            key={`${a.id}:${b.id}`}
                            x1={x(a)}
                            y1={y(a)}
                            x2={x(b)}
                            y2={y(b)}
                            stroke={COLORS.self_report}
                            strokeWidth="2"
                          />
                        ))}
                      {timed.map((r) => (
                        <circle
                          key={r.id}
                          cx={x(r)}
                          cy={y(r)}
                          r={selected === r.id ? 7 : 5}
                          fill={COLORS[r.method]}
                          stroke="var(--panel)"
                          strokeWidth="2"
                          tabIndex={0}
                          role="button"
                          aria-label={`查看记录 ${r.score}分 ${stamp(r.savedAt)} ${METHOD_LABELS[r.method]}`}
                          onClick={() => setSelected(r.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelected(r.id);
                            }
                          }}
                        >
                          <title>
                            {r.score} · {stamp(r.savedAt)} · {r.source}
                          </title>
                        </circle>
                      ))}
                      <text x="48" y="214">
                        {stamp(timed[0].savedAt)}
                      </text>
                      {max !== min && (
                        <text x="652" y="214" textAnchor="end">
                          {stamp(timed.at(-1)!.savedAt)}
                        </text>
                      )}
                    </svg>
                  </div>
                  <p className="history-mobile-hint muted">
                    图表可横向滑动；所有记录也可从下方文字明细查看。
                  </p>
                  <p className="muted">
                    横轴按实际保存时间间隔；同一时刻的点可能重叠，请从下方明细逐条查看。
                    {timed.length === 1
                      ? "仅一条记录，不形成趋势。"
                      : "连线仅连接相邻且可比的本人自评，不代表中间日期的测量值。"}
                  </p>
                </>
              ) : (
                <p>旧记录没有有效时间，仅保留明细，无法绘制趋势。</p>
              )}
              <div className="history-legend">
                {Object.entries(METHOD_LABELS).map(([key, label]) => (
                  <span key={key}>
                    <i style={{ background: COLORS[key as HistoryMethod] }} />
                    {label}
                  </span>
                ))}
              </div>
              {detail && (
                <div className="history-selection" role="status">
                  已选：{detail.score} / 100 · {METHOD_LABELS[detail.method]} ·{" "}
                  {stamp(detail.savedAt)}
                  <br />
                  <span className="history-id">记录ID：{detail.id}</span>
                  <p>{detail.methodBasis}</p>
                  <button
                    className="secondary"
                    onClick={() => {
                      setLimit(descending.length);
                      setTimeout(
                        () =>
                          document
                            .getElementById(`history-${detail.id}`)
                            ?.scrollIntoView({ block: "center" }),
                        0,
                      );
                    }}
                  >
                    在明细中定位记录
                  </button>
                </div>
              )}
              <div className="history-records">
                {descending.slice(0, limit).map((r) => (
                  <details
                    id={`history-${r.id}`}
                    className="history-record"
                    key={r.id}
                    open={selected === r.id ? true : undefined}
                  >
                    <summary>
                      <strong>{r.score} / 100</strong>
                      <span>{stamp(r.savedAt)}</span>
                      <span>{METHOD_LABELS[r.method]}</span>
                      {r.methodChanged && <em>来源或方法变化</em>}
                    </summary>
                    <dl>
                      <dt>记录ID</dt>
                      <dd>{r.id}</dd>
                      <dt>原始来源</dt>
                      <dd>{r.source}</dd>
                      <dt>保存时间（原文）</dt>
                      <dd>{r.savedAt}</dd>
                      <dt>观察 / 实际评估时间</dt>
                      <dd>未知，原记录未独立保存</dd>
                      <dt>当时定义</dt>
                      <dd>
                        {r.definition
                          ? `v${r.definition.version} · ${r.definition.name} · ${r.definition.unit}；${r.definition.method}`
                          : "旧记录未绑定定义版本，不追补关联"}
                      </dd>
                      <dt>方法依据</dt>
                      <dd>{r.methodBasis}</dd>
                      <dt>可比范围</dt>
                      <dd>
                        {r.comparable
                          ? "仅与相邻同口径本人自评比较；不是客观能力测量"
                          : "依据不足，仅查看原值，不连线或计算增减"}
                      </dd>
                    </dl>
                  </details>
                ))}
              </div>
              {descending.length > limit && (
                <button onClick={() => setLimit((n) => n + 25)}>
                  再显示25条原始记录（剩余{descending.length - limit}条）
                </button>
              )}
            </>
          )}
          <details className="history-archives">
            <summary>AI原始评估档案与理由（{state.archives.length}份）</summary>
            <p className="muted">
              独立档案不受上方记录窗口或来源筛选限制。旧记录没有档案外键，不能确认哪条分数对应哪份档案；不根据相同分数或相近时间自动关联。原始问卷可能含私人资料，展开后仅在本页显示。
            </p>
            {!state.archives.length ? (
              <p>没有已保存的AI评估档案；不会联网补造理由。</p>
            ) : (
              state.archives.map((a) => (
                <details className="history-record" key={a.id}>
                  <summary>
                    {a.source === "ai_initial_v1"
                      ? "AI初评档案"
                      : "AI后续评估档案"}{" "}
                    · {a.score ?? "未知"} / 100 · {stamp(a.savedAt)}
                  </summary>
                  <p className="history-id">
                    档案ID：{a.id} · 原始来源：{a.source}
                  </p>
                  <p>
                    {a.source === "ai_initial_v1"
                      ? "初评没有独立保存时间；画像更新时间不能冒充初评时间。"
                      : "此时间是档案保存时间，实际观察时间未知。"}{" "}
                    未建立逐条记录关联；模型/量表版本未知。
                  </p>
                  {a.error ? (
                    <p role="alert">{a.error}</p>
                  ) : (
                    <>
                      <h3>评分理由（中文显示）</h3>
                      <p>
                        {readableAssessmentReason(
                          a.reason ?? "该属性理由未保存",
                        )}
                      </p>
                      <details>
                        <summary>查看当时保存的问卷依据</summary>
                        <pre>
                          {JSON.stringify(a.answers, null, 2) ?? "未保存"}
                        </pre>
                      </details>
                    </>
                  )}
                </details>
              ))
            )}
          </details>
        </>
      )}
    </section>
  );
}
