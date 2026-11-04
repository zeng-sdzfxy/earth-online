import {
  GrowthAllocation,
  TaskGrowthEditor,
  type GrowthValue,
} from "./GrowthAllocation.tsx";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api.ts";
import { ATTRIBUTES, REWARDS, type Dashboard } from "../shared.ts";
interface Proposal {
  id: string;
  kind: string;
  status: string;
  evidenceCurrent: boolean;
  appliedGrowth?: { points: Record<string, number>; source: string } | null;
  created_at: string;
  input: {
    title?: string;
    attribute?: string;
    attributes?: string[];
    day?: string;
  };
  snapshot: {
    result?: {
      difficulty?: "easy" | "normal" | "hard";
      allocation?: Record<string, number>;
    };
    baseline?: unknown;
    evidence?: unknown;
    model?: { model: string };
  };
}
interface State {
  today: string;
  week: { start: string; end: string };
  preferences: { minutes: number; enabled: number } | null;
  model: { model: string; region: string; configured: boolean };
  tasks: {
    id: string;
    title: string;
    exp: number;
    coins: number;
    week_end: string;
    completed: number;
    minutes?: number;
    growth?: {
      points: Record<string, number>;
      total: number;
      source: string;
      version: number;
    };
    growthFrozen?: boolean;
  }[];
  completions: { id: string; title: string; local_date: string }[];
  proposals: Proposal[];
}
export function WeeklyActionsPanel({
  data,
  onChanged,
  view = "all",
}: {
  data: Dashboard;
  view?: "all" | "week" | "action";
  onChanged: () => Promise<void>;
}) {
  const [s, setS] = useState<State | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [minutes, setMinutes] = useState(120),
    [enabled, setEnabled] = useState(false),
    [title, setTitle] = useState(""),
    [day, setDay] = useState(data.today),
    [duration, setDuration] = useState(30),
    [result, setResult] = useState(""),
    [attribute, setAttribute] = useState("learning"),
    [distinct, setDistinct] = useState(false),
    [chosen, setChosen] = useState<string[]>([]),
    [directions, setDirections] = useState<string[]>(["learning"]),
    [overrides, setOverrides] = useState<Record<string, GrowthValue>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    if (
      s?.proposals.some(
        (p) => p.kind !== "allocation" && p.status === "pending",
      )
    )
      setHistoryOpen(true);
  }, [s?.proposals]);
  const lock = useRef(false),
    request = useRef<{ signature: string; key: string } | null>(null);
  const load = async () => {
    const next = await api<State>("/actions");
    setS(next);
    return next;
  };
  useEffect(() => {
    void load()
      .then((v) => {
        setMinutes(v.preferences?.minutes ?? 120);
        setEnabled(!!v.preferences?.enabled);
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  async function call(path: string, body: unknown, message: string) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await api<{ status?: string }>(path, body);
      if (path === "/actions/generate" && response.status === "failed") {
        request.current = null;
        await load();
        throw new Error(
          "上次评估失败，未结算或改分；草稿保留，请再次提交重新评估。",
        );
      }
      await load();
      await onChanged();
      setNotice(message);
      return true;
    } catch (e) {
      if (
        path === "/actions/generate" &&
        e instanceof ApiError &&
        [400, 409, 502, 503].includes(e.status)
      )
        request.current = null;
      setError((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function generate(input: object) {
    const signature = JSON.stringify(input);
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() };
    if (
      await call(
        "/actions/generate",
        { ...input, requestKey: request.current.key },
        "评估已保存，请查看下方候选与依据；尚未结算或更新评分。",
      )
    )
      request.current = null;
  }
  return (
    <section className="personal-schedules" aria-label="周任务与自主行动">
      <section className="panel personal-intro">
        <h2>{view === "action" ? "登记已经做完的事" : "本周任务"}</h2>
        <p>
          {s?.week.start} 至 {s?.week.end} · {data.user.timezone}
          ，本周任意一天完成正常领奖。过周不扣分、不自动堆积。
        </p>
        <details className="model-status">
          <summary>AI连接信息</summary>
          <p>
            模型：{s?.model.model ?? "读取中"} · {s?.model.region} ·{" "}
            {s?.model.configured ? "已配置" : "未连接"}
          </p>
        </details>
        {error && (
          <p role="alert" className="personal-error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void load().catch((e) => setError((e as Error).message))
          }
        >
          刷新周任务与候选
        </button>
      </section>
      <div className={`personal-columns weekly-view-${view}`}>
        <form
          className="panel personal-form"
          hidden={view === "action"}
          onSubmit={(e) => {
            e.preventDefault();
            void call(
              "/actions/preferences",
              { minutes, enabled },
              "每周预算设置已保存；启用后后台会生成本周任务。",
            );
          }}
        >
          <h2>系统周计划</h2>
          <details className="week-settings" open={!s?.preferences}>
            <summary>周计划设置</summary>
            <label>
              每周可投入分钟
              <input
                aria-label="每周可投入分钟"
                type="number"
                min={5}
                max={5040}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
              />
            </label>
            <label className="personal-checkbox">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              启用系统周任务
            </label>
            <p>
              这是整周总预算，不从原单日预算推算。保存新预算不重写已经发布的本周任务；关闭阻止新发布，已发任务保留。休息日不发布新计划，周内其他日期仍可完成已有周任务。
            </p>
            <button className="primary" disabled={busy}>
              保存周计划设置
            </button>
            <button
              className="secondary"
              type="button"
              disabled={busy || !s?.preferences?.enabled}
              onClick={() =>
                void call(
                  "/actions/publish-week",
                  {},
                  "本周任务已发布，同周重复请求不重复发出。",
                )
              }
            >
              发布或核对本周任务
            </button>
          </details>
          {!s?.tasks.length && (
            <p className="muted">
              本周还没有任务。先在周计划设置中填写预算并启用，或到个人安排添加行动。
            </p>
          )}
          {s?.tasks.map((t) => (
            <article className="personal-entry" key={t.id}>
              <strong>{t.title}</strong>
              <p>
                周日 {t.week_end} 前 · {t.exp} EXP / {t.coins} 币 ·{" "}
                {t.completed ? "已完成" : "未完成"}
              </p>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void call(
                    `/tasks/${t.id}/${t.completed ? "undo" : "complete"}`,
                    {},
                    "周任务记录已更新",
                  )
                }
              >
                {t.completed ? "撤销周任务" : "完成周任务"}：{t.title}
              </button>
              {data.features["multi-growth"] && (
                <TaskGrowthEditor
                  taskId={t.id}
                  title={t.title}
                  initial={t.growth}
                  frozen={t.growthFrozen}
                  minutes={t.minutes}
                  disabled={busy}
                  onSaved={async () => {
                    await load();
                    await onChanged();
                  }}
                />
              )}
            </article>
          ))}
        </form>
        <form
          className="panel personal-form"
          hidden={view === "week"}
          onSubmit={(e) => {
            e.preventDefault();
            void generate({
              kind: "action",
              title,
              day,
              minutes: duration,
              result,
              attribute,
              ...(data.features["multi-growth"]
                ? { attributes: directions }
                : {}),
              distinct,
            });
          }}
        >
          <h2>登记已完成的自主行动</h2>
          <label>
            行动名称
            <input
              aria-label="自主行动名称"
              required
              minLength={2}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            行动日期
            <input
              aria-label="自主行动日期"
              required
              type="date"
              max={s?.today}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <label>
            实际分钟
            <input
              aria-label="自主行动分钟"
              required
              type="number"
              min={5}
              max={480}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </label>
          <label>
            完成结果与质量
            <textarea
              aria-label="自主行动结果"
              required
              minLength={2}
              maxLength={2000}
              value={result}
              onChange={(e) => setResult(e.target.value)}
            />
          </label>
          {data.features["multi-growth"] ? (
            <fieldset>
              <legend>自主行动成长方向（可多选）</legend>
              <div className="personal-days">
                {ATTRIBUTES.map((a) => (
                  <label key={a.key}>
                    <input
                      type="checkbox"
                      aria-label={`自主行动方向：${a.name}`}
                      checked={directions.includes(a.key)}
                      disabled={busy}
                      onChange={() => {
                        const keys = directions.includes(a.key)
                          ? directions.filter((k) => k !== a.key)
                          : [...directions, a.key];
                        setDirections(keys);
                        setAttribute(keys[0] ?? "learning");
                      }}
                    />
                    {a.name}
                  </label>
                ))}
              </div>
              <p>
                AI评奖时会建议各方向练习点，你可在候选中手动调整，合计等于本次总练习点。
              </p>
            </fieldset>
          ) : (
            <label>
              成长方向
              <select
                aria-label="自主行动方向"
                value={attribute}
                onChange={(e) => setAttribute(e.target.value)}
              >
                {ATTRIBUTES.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="personal-checkbox">
            <input
              type="checkbox"
              required
              checked={distinct}
              onChange={(e) => setDistinct(e.target.checked)}
            />
            我确认这是尚未通过其他任务领奖的独立行动
          </label>
          <p>
            AI根据内容、耗时和结果评定轻量/标准/挑战，对应15/30/60
            EXP、5/10/20币；先展示依据，你确认后结算。过去7天半奖向下取整，无练习分；今天正常奖励。已有任务请在原任务完成或补录，不再登记一次。AI不能识别所有语义重复。
          </p>
          <button className="primary" disabled={busy || !distinct}>
            请AI评定行动奖励
          </button>
        </form>
      </div>
      <details className="panel ability-review" hidden={view === "week"}>
        <summary>根据行动评估能力变化</summary>
        <section className="personal-form">
          <h2>根据行动评估能力变化</h2>
          <p>
            只发送选定完成记录及当前评分，不读取聊天或记忆。AI给出原分、建议分、依据和局限；只有你确认后更新，作为能力估计，不冒充客观测量。
          </p>
          <div style={{ maxHeight: 280, overflow: "auto" }}>
            {s?.completions.map((c) => (
              <label className="personal-checkbox" key={c.id}>
                <input
                  type="checkbox"
                  checked={chosen.includes(c.id)}
                  onChange={() =>
                    setChosen((v) =>
                      v.includes(c.id)
                        ? v.filter((id) => id !== c.id)
                        : [...v, c.id],
                    )
                  }
                />
                {c.local_date} · {c.title}
              </label>
            ))}
          </div>
          <button
            className="primary"
            disabled={busy || !chosen.length || chosen.length > 30}
            onClick={() =>
              void generate({ kind: "ability", completionIds: chosen })
            }
          >
            生成能力评分候选（不直接改分）
          </button>
        </section>
      </details>
      <details
        className="panel proposal-history"
        open={historyOpen}
        onToggle={(e) => setHistoryOpen(e.currentTarget.open)}
      >
        <summary>AI候选与决定历史</summary>
        <section>
          <h2>AI候选与决定历史</h2>
          {s?.proposals
            .filter((p) => p.kind !== "allocation")
            .map((p) => (
              <article className="personal-entry" key={p.id}>
                <h3>
                  {p.kind === "week"
                    ? "周任务"
                    : p.kind === "action"
                      ? "自主行动奖励"
                      : "能力评分变化"}{" "}
                  · {p.input.title ?? ""} · {p.status}
                </h3>
                <p>
                  生成于 {p.created_at} · 模型 {p.snapshot.model?.model}{" "}
                  {p.kind === "ability" && !p.evidenceCurrent
                    ? "· 行动依据已变化，原记录保留"
                    : ""}
                </p>
                <details open={p.status === "pending"}>
                  <summary>原分、建议与依据</summary>
                  {p.snapshot.baseline !== undefined && (
                    <pre
                      style={{
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {JSON.stringify(p.snapshot.baseline, null, 2)}
                    </pre>
                  )}
                  <pre
                    style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                  >
                    {JSON.stringify(
                      p.snapshot.result ?? "评估未完成，可重新提交",
                      null,
                      2,
                    )}
                  </pre>
                </details>
                {p.appliedGrowth && (
                  <p>
                    实际采用练习点：
                    {Object.entries(p.appliedGrowth.points)
                      .map(
                        ([k, v]) =>
                          `${ATTRIBUTES.find((a) => a.key === k)?.name ?? k} ${v}`,
                      )
                      .join("、")}
                    （
                    {p.appliedGrowth.source === "ai"
                      ? "采用AI建议"
                      : "本人确认的手动分配"}
                    ）；上方保留AI原建议。
                  </p>
                )}
                {p.kind === "action" &&
                  p.status === "pending" &&
                  data.features["multi-growth"] && (
                    <GrowthAllocation
                      value={
                        overrides[p.id] ?? {
                          points: p.snapshot.result?.allocation ?? {
                            [p.input.attribute ?? "learning"]:
                              p.input.day === s?.today
                                ? REWARDS[
                                    p.snapshot.result?.difficulty ?? "easy"
                                  ].exp
                                : 0,
                          },
                        }
                      }
                      primary={p.input.attribute ?? "learning"}
                      total={
                        p.input.day === s?.today
                          ? REWARDS[p.snapshot.result?.difficulty ?? "easy"].exp
                          : 0
                      }
                      title={p.input.title ?? "自主行动"}
                      prefix="行动候选方向"
                      fixedDirections
                      suggest={false}
                      disabled={busy}
                      onChange={(v) =>
                        setOverrides({ ...overrides, [p.id]: v })
                      }
                    />
                  )}
                {p.status === "pending" && (
                  <div className="personal-actions">
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        void call(
                          `/actions/${p.id}/decide`,
                          {
                            accept: true,
                            ...(p.kind === "action" && overrides[p.id]
                              ? { growth: overrides[p.id] }
                              : {}),
                          },
                          p.kind === "ability"
                            ? "已确认能力估计，原评分历史保留"
                            : "已确认并结算，重复确认不会重复奖励",
                        )
                      }
                    >
                      {p.kind === "ability"
                        ? "确认后更新能力评分"
                        : "确认采用并结算"}
                    </button>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void call(
                          `/actions/${p.id}/decide`,
                          { accept: false },
                          "已拒绝，余额与评分保持原样",
                        )
                      }
                    >
                      拒绝此候选
                    </button>
                  </div>
                )}
              </article>
            ))}
        </section>
      </details>
    </section>
  );
}
