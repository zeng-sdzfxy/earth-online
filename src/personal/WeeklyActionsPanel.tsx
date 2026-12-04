import { TaskRow } from "../ui/TaskRow.tsx";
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
      reason?: string;
      tasks?: { title: string; minutes: number; reason?: string }[];
      changes?: {
        attribute: string;
        score: number;
        reason: string;
        limitations: string;
      }[];
    };
    baseline?: { attribute: string; score: number }[];
    evidence?: unknown;
    model?: { model: string };
  };
}
const stages: Record<string, string> = {
  running: "评估中",
  pending: "待确认",
  accepted: "已确认",
  rejected: "已拒绝",
  failed: "评估未完成",
};
const area = (key: string) =>
  ATTRIBUTES.find((item) => item.key === key)?.name ?? "能力";

function ProposalDetails({ proposal }: { proposal: Proposal }) {
  const { result, baseline } = proposal.snapshot;
  if (!result) return <p>暂无评估结果。</p>;
  return (
    <>
      {result.reason && <p>{result.reason}</p>}
      {result.tasks?.length ? (
        <ul>
          {result.tasks.map((task, index) => (
            <li key={index}>
              {task.title} · {task.minutes} 分钟
              {task.reason && <p>{task.reason}</p>}
            </li>
          ))}
        </ul>
      ) : null}
      {result.changes?.length ? (
        <ul>
          {result.changes.map((change) => (
            <li key={change.attribute}>
              <strong>
                {area(change.attribute)}：
                {baseline?.find((entry) => entry.attribute === change.attribute)
                  ?.score ?? "待评估"}{" "}
                → {change.score}
              </strong>
              <p>{change.reason}</p>
              <small>{change.limitations}</small>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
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
  initialTitle = "",
}: {
  data: Dashboard;
  view?: "all" | "week" | "action";
  initialTitle?: string;
  onChanged: () => Promise<void>;
}) {
  const [s, setS] = useState<State | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [minutes, setMinutes] = useState(120),
    [enabled, setEnabled] = useState(false),
    [title, setTitle] = useState(initialTitle),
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
      {(view === "action" || error || notice) && (
        <section className="panel personal-intro">
          {view === "action" && <p>登记做完的事，确认评奖结果后领取奖励。</p>}
          {error && (
            <p role="alert" className="personal-error">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
        </section>
      )}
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
          <details className="week-settings">
            <summary>周计划与任务设置</summary>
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
            <p>设置用于下一次发布。本周已发的任务可照常完成。</p>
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
            {!s?.tasks.length && (
              <p className="muted">
                本周还没有任务。先在周计划设置中填写预算并启用，或到个人安排添加行动。
              </p>
            )}
            {s?.tasks.map((t) => (
              <TaskRow
                key={t.id}
                title={t.title}
                completed={!!t.completed}
                meta={`周日 ${t.week_end} 前`}
                exp={t.exp}
                coins={t.coins}
                disabled={busy}
                onToggle={() =>
                  call(
                    `/tasks/${t.id}/${t.completed ? "undo" : "complete"}`,
                    {},
                    "周任务记录已更新",
                  )
                }
              >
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
              </TaskRow>
            ))}
          </details>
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
          <details className="action-extra">
            <summary>
              成长方向{" "}
              <small>· {directions.map(area).join("、") || "学习能力"}</small>
            </summary>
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
          </details>
          <label className="personal-checkbox">
            <input
              type="checkbox"
              required
              checked={distinct}
              onChange={(e) => setDistinct(e.target.checked)}
            />
            这项行动还没有领过奖励
          </label>
          <p>今日行动按评定结果发奖，补录过去 7 天按半额结算。</p>
          <button className="primary" disabled={busy || !distinct}>
            申请奖励评估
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
        <summary>奖励确认与历史记录</summary>
        <section>
          {s?.proposals
            .filter(
              (p) =>
                p.kind !== "allocation" &&
                (view === "all" ||
                  (view === "week" ? p.kind === "week" : p.kind !== "week")),
            )
            .map((p) => (
              <article className="personal-entry" key={p.id}>
                <h3>
                  {p.kind === "week"
                    ? "周任务"
                    : p.kind === "action"
                      ? "自主行动奖励"
                      : "能力评分变化"}{" "}
                  {p.input.title && ` · ${p.input.title}`} ·{" "}
                  {stages[p.status] ?? "已记录"}
                </h3>
                <p>
                  {new Date(p.created_at).toLocaleString("zh-CN")}{" "}
                  {p.kind === "ability" && !p.evidenceCurrent
                    ? "· 行动依据已变化，原记录保留"
                    : ""}
                </p>
                <details open={p.status === "pending"}>
                  <summary>查看评估依据</summary>
                  <ProposalDetails proposal={p} />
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
                    <details className="action-extra">
                      <summary>调整练习点分配</summary>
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
                            ? REWARDS[p.snapshot.result?.difficulty ?? "easy"]
                                .exp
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
                    </details>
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
