import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { Modal } from "../ui/components.tsx";
import type { Attribute } from "../shared.ts";
import type {
  MetricInput,
  MetricDefinition,
  MetricEntry,
  MetricState,
  MetricHistory,
  EntryInput,
  MetricOperation,
} from "./contracts.ts";
import "./metrics.css";
type Editor =
  | { kind: "definition"; definition: MetricInput; revision: number }
  | {
      kind: "entry";
      entry: EntryInput;
      definition: MetricDefinition;
      raw: string;
      unknown: boolean;
      revision: number;
    };
const inputOf = (d: MetricInput): MetricInput => ({
  key: d.key,
  parent: d.parent,
  name: d.name,
  unit: d.unit,
  method: d.method,
  description: d.description,
  min: d.min,
  max: d.max,
  active: d.active,
});
function Trend({ history }: { history: MetricHistory }) {
  const entries = history.entries.filter((e) => e.comparable).reverse(),
    numbers = entries.flatMap((e) => (e.value === null ? [] : [e.value]));
  if (!numbers.length)
    return (
      <p className="muted">
        当前窗口内没有可绘制的同方法数值；未知记录保留在明细中。
      </p>
    );
  const low = Math.min(...numbers),
    high = Math.max(...numbers),
    span = high - low || 1;
  const point = (e: MetricEntry, i: number) =>
    `${20 + (i * 560) / Math.max(1, entries.length - 1)},${110 - ((e.value! - low) / span) * 85}`;
  const segments: string[][] = [[]];
  entries.forEach((e, i) => {
    if (e.value === null) segments.push([]);
    else segments.at(-1)!.push(point(e, i));
  });
  return (
    <>
      <svg
        className="metric-trend"
        viewBox="0 0 600 140"
        role="img"
        aria-label="当前方法的记录顺序趋势，未知断开"
      >
        <line
          x1="20"
          y1="120"
          x2="580"
          y2="120"
          stroke="currentColor"
          opacity=".2"
        />
        {segments
          .filter((s) => s.length)
          .map((s, i) => (
            <polyline
              key={i}
              points={s.join(" ")}
              fill="none"
              stroke="#79d9e6"
              strokeWidth="2"
            />
          ))}
        {entries.map((e, i) =>
          e.value === null ? null : (
            <circle
              key={e.id}
              cx={point(e, i).split(",")[0]}
              cy={point(e, i).split(",")[1]}
              r="4"
              fill="#79d9e6"
            >
              <title>
                {e.observedOn} · {e.value} {e.definition.unit}
              </title>
            </circle>
          ),
        )}
      </svg>
      <p className="muted metric-caption">
        仅当前相同单位/方法/范围的记录。横轴按观察记录顺序排列，间隔不代表天数；未知断开。
      </p>
    </>
  );
}
export function MetricsPanel({
  attributes,
  timezone,
}: {
  attributes: Attribute[];
  timezone: string;
}) {
  const [state, setState] = useState<MetricState | null>(null),
    [parent, setParent] = useState<"fitness" | "professional">("fitness"),
    [showDisabled, setShowDisabled] = useState(false),
    [template, setTemplate] = useState(""),
    [editor, setEditor] = useState<Editor | null>(null),
    [history, setHistory] = useState<MetricHistory | null>(null),
    [days, setDays] = useState(90),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    request = useRef<{ json: string; key: string } | null>(null);
  const load = useCallback(async () => {
    const s = await api<MetricState>("/subdimensions");
    setState(s);
    return s;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError("子维度加载失败：" + e.message));
  }, [load]);
  const close = useCallback(() => {
    if (!lock.current) {
      setEditor(null);
      setError("");
    }
  }, []);
  async function action(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试，输入仍保留");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(op: MetricOperation, revision: number) {
    await action(async () => {
      const payload = { revision, operation: op },
        json = JSON.stringify(payload);
      if (request.current?.json !== json)
        request.current = { json, key: crypto.randomUUID() };
      await api("/subdimensions", {
        ...payload,
        requestKey: request.current.key,
      });
      await load();
      if (history)
        setHistory(
          await api<MetricHistory>(
            `/subdimensions/${history.definition.key}/history?days=${days}`,
          ),
        );
      request.current = null;
      setEditor(null);
      setNotice("子维度档案已保存，父属性和奖励保持独立。");
    });
  }
  const today = () =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  function openDefinition(d?: MetricInput) {
    if (!state) return;
    setError("");
    setEditor({
      kind: "definition",
      revision: state.revision,
      definition: d
        ? inputOf(d)
        : {
            key: crypto.randomUUID(),
            parent,
            name: "",
            unit: "",
            method: "",
            description: "",
            min: null,
            max: null,
            active: true,
          },
    });
  }
  function openEntry(d: MetricDefinition, e?: MetricEntry) {
    if (!state) return;
    setError("");
    setEditor({
      kind: "entry",
      revision: state.revision,
      definition: e?.definition ?? d,
      entry: e
        ? {
            id: e.id,
            metricKey: e.metricKey,
            definitionVersion: e.definitionVersion,
            observedOn: e.observedOn,
            value: e.value,
            note: e.note,
          }
        : {
            id: crypto.randomUUID(),
            metricKey: d.key,
            definitionVersion: d.version,
            observedOn: today(),
            value: null,
            note: "",
          },
      raw: e?.value !== null && e?.value !== undefined ? String(e.value) : "",
      unknown: e?.value === null,
    });
  }
  async function showHistory(key: string, windowDays = days) {
    await action(async () => {
      setHistory(
        await api<MetricHistory>(
          `/subdimensions/${key}/history?days=${windowDays}`,
        ),
      );
      setDays(windowDays);
    });
  }
  const group = state?.definitions.filter((d) => d.parent === parent) ?? [],
    visible = group.filter((d) => showDisabled || d.active),
    score = attributes.find((a) => a.key === parent);
  return (
    <section className="metric-panel panel">
      <header className="metric-heading">
        <div>
          <span className="eyebrow">RAW RECORDS / 原始指标</span>
          <h2>身体与专业子维度</h2>
          <p>
            保留原始单位、记录方法和纠正历史。手动记录不会自动变成能力分数、技能等级或奖励。
          </p>
        </div>
        <button
          className="secondary"
          disabled={busy || !state}
          onClick={() => openDefinition()}
        >
          新增指标
        </button>
      </header>
      <div className="metric-tabs" role="tablist" aria-label="子维度父属性">
        {(["fitness", "professional"] as const).map((p) => (
          <button
            role="tab"
            aria-selected={parent === p}
            className={parent === p ? "selected" : ""}
            key={p}
            onClick={() => {
              setParent(p);
              setTemplate("");
              setHistory(null);
            }}
          >
            {p === "fitness" ? "身体素质" : "专业能力"}
          </button>
        ))}
      </div>
      <div className="metric-summary">
        <strong>父属性能力记录：{score?.score ?? "—"} / 100</strong>
        <p>
          汇总方式：不自动汇总。父级使用独立的自评或AI评估记录，子项不平均、不跨单位换算。
        </p>
        <small>
          本组配置 {group.length} 项 · 当前方法有数值{" "}
          {
            group.filter((d) => d.active && d.latest && d.latest.value !== null)
              .length
          }{" "}
          项 · 未知或缺失{" "}
          {
            group.filter(
              (d) => d.active && (!d.latest || d.latest.value === null),
            ).length
          }{" "}
          项
        </small>
      </div>
      {error && !editor && (
        <p role="alert" className="metric-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="metric-notice">
          {notice}
        </p>
      )}
      <div className="metric-tools">
        <label>
          可选模板
          <select
            aria-label="子维度模板"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          >
            <option value="">选择一个模板</option>
            {state?.templates
              .filter((t) => t.definition.parent === parent)
              .map((t) => (
                <option key={t.key} value={t.key}>
                  {t.definition.name} · {t.definition.unit}
                </option>
              ))}
          </select>
        </label>
        <button
          className="secondary"
          disabled={busy || !template}
          onClick={() => {
            const t = state?.templates.find((t) => t.key === template);
            if (t)
              openDefinition({ ...t.definition, key: crypto.randomUUID() });
          }}
        >
          添加所选模板
        </button>
        <label className="metric-checkbox">
          <input
            type="checkbox"
            checked={showDisabled}
            onChange={(e) => setShowDisabled(e.target.checked)}
          />
          显示停用指标
        </label>
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void action(async () => {
              const next = await load();
              if (editor) setEditor({ ...editor, revision: next.revision });
              setNotice("已重新加载，草稿仍保留；请核对最新定义后再保存。");
            })
          }
        >
          重新加载指标档案
        </button>
      </div>
      {!state && !error && <p>正在加载子维度…</p>}
      {state && !visible.length && (
        <div className="metric-empty">
          <h3>当前没有{showDisabled ? "" : "启用的"}子维度指标</h3>
          <p>
            选择模板或新增指标，明确单位和记录方法后再填写原始数据。模板不会自动生成分数。
          </p>
        </div>
      )}
      <div className="metric-grid">
        {visible.map((d) => (
          <article className="metric-card" key={d.key}>
            <div className="metric-card-title">
              <h3>{d.name}</h3>
              <span className="tag">
                {d.active ? "启用" : "已停用"} · 定义 v{d.version}
              </span>
            </div>
            <div className="metric-value">
              {d.latest ? (d.latest.value ?? "未知") : "—"}{" "}
              <small>{d.unit}</small>
            </div>
            <p>
              {d.latest
                ? `${d.latest.observedOn} · 本人手动记录`
                : d.totalRecords
                  ? "当前方法暂无记录，旧版本见明细"
                  : "尚未记录，不能当作0"}
            </p>
            <p className="muted">方法：{d.method}</p>
            <div className="metric-card-actions">
              <button
                className="primary"
                disabled={busy || !d.active}
                aria-label={"记录指标：" + d.name}
                onClick={() => openEntry(d)}
              >
                记录原始值
              </button>
              <button
                className="secondary"
                disabled={busy}
                aria-label={"指标明细：" + d.name}
                onClick={() => void showHistory(d.key)}
              >
                明细与趋势
              </button>
              <button
                className="secondary"
                disabled={busy}
                aria-label={"修订指标：" + d.name}
                onClick={() => openDefinition(d)}
              >
                修订定义
              </button>
            </div>
          </article>
        ))}
      </div>
      {history && (
        <section className="metric-history">
          <div className="metric-heading">
            <div>
              <h3>{history.definition.name} · 原始明细</h3>
              <p>本人手动记录；按观察日期倒序，同日后保存的在前。</p>
            </div>
            <label>
              记录窗口
              <select
                aria-label="子维度记录窗口"
                value={days}
                disabled={busy}
                onChange={(e) =>
                  void showHistory(
                    history.definition.key,
                    Number(e.target.value),
                  )
                }
              >
                {[
                  [7, "近7天"],
                  [30, "近30天"],
                  [90, "近90天"],
                  [0, "全部历史"],
                ].map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button className="secondary" onClick={() => setHistory(null)}>
              收起指标明细
            </button>
          </div>
          <Trend history={history} />
          {!history.entries.length && (
            <p className="muted">
              当前窗口没有原始记录，可更换窗口或新增记录。
            </p>
          )}
          {history.entries.map((e) => (
            <article className="metric-entry" key={e.id}>
              <div className="metric-entry-heading">
                <strong>
                  {e.observedOn} · {e.value ?? "未知"} {e.definition.unit}
                </strong>
                <span className="tag">
                  {e.comparable ? "同当前方法" : "历史方法，不混算"} · 记录修订{" "}
                  {e.revision}
                </span>
                <button
                  className="secondary"
                  disabled={busy}
                  aria-label={"纠正记录 " + e.id}
                  onClick={() => openEntry(history.definition, e)}
                >
                  纠正
                </button>
              </div>
              <p>
                当时定义 v{e.definitionVersion}：{e.definition.name} ·{" "}
                {e.definition.method}
              </p>
              <p>备注/未知原因：{e.note || "未填写备注"}</p>
              <small>
                保存于{" "}
                {new Date(e.createdAt).toLocaleString("zh-CN", {
                  timeZone: timezone,
                })}
              </small>
              <details>
                <summary>查看 {e.versions.length} 个记录版本</summary>
                {e.versions.map((v) => (
                  <p key={v.revision}>
                    修订 {v.revision} · 观察日期 {v.observedOn} ·{" "}
                    {v.value ?? "未知"} {v.definition.unit} ·{" "}
                    {v.note || "无备注"} · 保存于{" "}
                    {new Date(v.createdAt).toLocaleString("zh-CN", {
                      timeZone: timezone,
                    })}
                  </p>
                ))}
              </details>
            </article>
          ))}
          <details className="metric-definition-history">
            <summary>指标定义历史（{history.definitions.length} 版）</summary>
            {history.definitions.map((d) => (
              <article key={d.version}>
                <h4>
                  定义 v{d.version} · {d.name}
                </h4>
                <p>
                  {d.parent === "fitness" ? "身体素质" : "专业能力"} · {d.unit}{" "}
                  · {d.active ? "启用" : "停用"}
                </p>
                <p>方法：{d.method}</p>
                <p>
                  范围：{d.min ?? "不限"} 至 {d.max ?? "不限"}；
                  {d.description || "无补充说明"}
                </p>
                <small>
                  {new Date(d.createdAt).toLocaleString("zh-CN", {
                    timeZone: timezone,
                  })}
                </small>
              </article>
            ))}
          </details>
        </section>
      )}
      {editor && (
        <Modal
          title={editor.kind === "definition" ? "指标定义" : "原始记录 / 纠正"}
          onClose={close}
        >
          <form
            className="metric-editor"
            onSubmit={(e) => {
              e.preventDefault();
              if (editor.kind === "definition")
                void save(
                  { kind: "definition", definition: editor.definition },
                  editor.revision,
                );
              else {
                if (!editor.unknown && !editor.raw.trim()) {
                  setError("请填写数值，或明确选择未知；空白不会保存为0");
                  return;
                }
                void save(
                  {
                    kind: "entry",
                    entry: {
                      ...editor.entry,
                      value: editor.unknown ? null : Number(editor.raw),
                    },
                  },
                  editor.revision,
                );
              }
            }}
          >
            {error && (
              <p role="alert" className="metric-error">
                {error}
              </p>
            )}
            <fieldset disabled={busy}>
              {editor.kind === "definition" ? (
                <>
                  <p>
                    修订会保留旧定义。改变父属性、单位、方法或范围后，旧记录单独展示，不自动换算。
                  </p>
                  <label>
                    父属性
                    <select
                      aria-label="指标父属性"
                      value={editor.definition.parent}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          definition: {
                            ...editor.definition,
                            parent: e.target.value as MetricInput["parent"],
                          },
                        })
                      }
                    >
                      <option value="fitness">身体素质</option>
                      <option value="professional">专业能力</option>
                    </select>
                  </label>
                  {(["name", "unit", "method", "description"] as const).map(
                    (k, i) => (
                      <label key={k}>
                        {["指标名称", "原始单位", "记录方法", "补充说明"][i]}
                        {k === "description" ? (
                          <textarea
                            aria-label="补充说明"
                            maxLength={500}
                            value={editor.definition[k]}
                            onChange={(e) =>
                              setEditor({
                                ...editor,
                                definition: {
                                  ...editor.definition,
                                  [k]: e.target.value,
                                },
                              })
                            }
                          />
                        ) : (
                          <input
                            aria-label={["指标名称", "原始单位", "记录方法"][i]}
                            required
                            maxLength={
                              k === "name" ? 60 : k === "unit" ? 20 : 240
                            }
                            value={editor.definition[k]}
                            onChange={(e) =>
                              setEditor({
                                ...editor,
                                definition: {
                                  ...editor.definition,
                                  [k]: e.target.value,
                                },
                              })
                            }
                          />
                        )}
                      </label>
                    ),
                  )}
                  <div className="metric-range">
                    {(["min", "max"] as const).map((k, i) => (
                      <label key={k}>
                        {i ? "允许上限（可空）" : "允许下限（可空）"}
                        <input
                          type="number"
                          step="any"
                          value={editor.definition[k] ?? ""}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              definition: {
                                ...editor.definition,
                                [k]:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <label className="metric-checkbox">
                    <input
                      type="checkbox"
                      checked={editor.definition.active}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          definition: {
                            ...editor.definition,
                            active: e.target.checked,
                          },
                        })
                      }
                    />
                    启用此指标（停用保留历史）
                  </label>
                </>
              ) : (
                <>
                  <p>
                    {editor.definition.name} · 定义 v
                    {editor.entry.definitionVersion} · 单位：
                    {editor.definition.unit}
                  </p>
                  <p className="muted">
                    当时方法：{editor.definition.method}
                    。纠正只追加修订，不覆盖旧版。
                  </p>
                  <label>
                    观察日期
                    <input
                      aria-label="观察日期"
                      type="date"
                      required
                      max={today()}
                      value={editor.entry.observedOn}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          entry: {
                            ...editor.entry,
                            observedOn: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                  <label className="metric-checkbox">
                    <input
                      aria-label="本次未知或未测量"
                      type="checkbox"
                      checked={editor.unknown}
                      onChange={(e) =>
                        setEditor({ ...editor, unknown: e.target.checked })
                      }
                    />
                    本次未知或未测量
                  </label>
                  <label>
                    原始数值（{editor.definition.unit}）
                    <input
                      aria-label="原始数值"
                      type="number"
                      step="any"
                      required={!editor.unknown}
                      disabled={editor.unknown}
                      min={editor.definition.min ?? undefined}
                      max={editor.definition.max ?? undefined}
                      value={editor.raw}
                      onChange={(e) =>
                        setEditor({ ...editor, raw: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    备注 / 未知原因
                    <textarea
                      aria-label="备注 / 未知原因"
                      required={editor.unknown}
                      maxLength={1000}
                      value={editor.entry.note}
                      onChange={(e) =>
                        setEditor({
                          ...editor,
                          entry: { ...editor.entry, note: e.target.value },
                        })
                      }
                    />
                  </label>
                </>
              )}
              <div className="metric-card-actions">
                <button className="primary">
                  {editor.kind === "definition"
                    ? "保存指标定义"
                    : "保存原始记录"}
                </button>
                <button type="button" className="secondary" onClick={close}>
                  取消
                </button>
              </div>
            </fieldset>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  const next = await load();
                  setEditor({ ...editor, revision: next.revision });
                  setNotice("已重新加载最新档案，请核对定义变化后保存草稿。");
                })
              }
            >
              重新加载并保留草稿
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
