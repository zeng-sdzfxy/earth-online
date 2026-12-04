import { TaskRow } from "../ui/TaskRow.tsx";
import { GrowthAllocation, TaskGrowthEditor } from "./GrowthAllocation.tsx";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../api.ts";
import { ATTRIBUTES, REWARDS, TASK_LABELS, type Dashboard } from "../shared.ts";
import type { PersonalScheduleState } from "../../server/tasks/personal.ts";
import "./personal.css";
type Config = PersonalScheduleState["series"][number]["latest"];
const week = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const difficultyLabels: Record<string, string> = {
  easy: "轻量",
  normal: "标准",
  hard: "挑战",
};
function scheduleHistory(value: string) {
  try {
    const config = JSON.parse(value) as Config;
    const timing = config.dates?.length
      ? config.dates.join("、")
      : config.weekdays
          ?.map((day) => week[day - 1])
          .filter(Boolean)
          .join("、");
    return [
      config.title,
      timing,
      difficultyLabels[config.difficulty],
      config.paused ? "暂停" : "启用",
    ]
      .filter(Boolean)
      .join(" · ");
  } catch {
    return "旧设置详情不可读";
  }
}
const fresh = (): Config => ({
  title: "",
  type: "daily",
  difficulty: "easy",
  attribute: "learning",
  minutes: 5,
  goalId: null,
  weekdays: [1, 2, 3, 4, 5],
  dates: [],
  paused: false,
});
const splitDates = (v: string) => v.split(/[，,\s]+/).filter(Boolean);
export function PersonalSchedulePanel({
  data,
  onChanged,
}: {
  data: Dashboard;
  onChanged: () => Promise<void>;
}) {
  const [state, setState] = useState<PersonalScheduleState | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Config>(fresh),
    [editing, setEditing] = useState<string | null>(null),
    [dateText, setDateText] = useState(""),
    [mode, setMode] = useState<"weekly" | "dates">("weekly");
  const [filter, setFilter] = useState("all"),
    [taskId, setTaskId] = useState(""),
    [actionDay, setActionDay] = useState(data.today),
    [restText, setRestText] = useState(""),
    [settings, setSettings] = useState({
      paused: false,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      restDates: [] as string[],
    });
  const [showArchived, setShowArchived] = useState(false);
  const lock = useRef(false),
    pending = useRef<{ operation: string; body: unknown } | null>(null),
    newId = useRef(crypto.randomUUID());
  async function load() {
    const s = await api<PersonalScheduleState>("/personal-schedules");
    setState(s);
    return s;
  }
  useEffect(() => {
    void load()
      .then((s) => {
        const c = s.pendingSettings
          ? (JSON.parse(s.pendingSettings.config_json) as typeof settings)
          : s.settings;
        setSettings(c);
        setRestText(c.restDates.join(", "));
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  useEffect(() => {
    if (!lock.current) void load().catch((e) => setError((e as Error).message));
  }, [data.today, data.stats.totalCompleted, data.stats.exp]);
  async function execute(
    operation: unknown,
    message: string,
    syncToday = false,
  ) {
    if (lock.current || !state) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const signature = JSON.stringify(operation);
    if (pending.current?.operation !== signature)
      pending.current = {
        operation: signature,
        body: {
          revision: state.revision,
          requestKey: crypto.randomUUID(),
          operation,
        },
      };
    try {
      await api("/personal-schedules", pending.current.body);
      let syncFailed = false;
      if (syncToday) {
        try {
          await api("/personal-schedules/sync", {});
        } catch {
          syncFailed = true;
        }
      }
      await load();
      await onChanged();
      pending.current = null;
      setNotice(
        syncFailed
          ? "安排已保存。点「核对今日安排」可重试生成今天的任务。"
          : message,
      );
      return true;
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.status === 409) {
        pending.current = null;
        await load().catch(() => {});
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function sync() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/personal-schedules/sync", {});
      await load();
      await onChanged();
      setNotice("已核对当天安排；不会补发旧日任务。");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function taskAction(id: string, action: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api(`/tasks/${id}/${action}`, {});
      await load();
      await onChanged();
      setNotice("任务记录已更新");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    const config = {
      ...draft,
      weekdays: mode === "weekly" ? draft.weekdays : [],
      dates: mode === "dates" ? splitDates(dateText) : [],
    };
    if (
      await execute(
        { kind: "save", id: editing ?? newId.current, config },
        editing
          ? "修改从明天生效；今天和历史保持原样。"
          : "安排已保存，今天到期的任务可在委托台查看。",
        !editing,
      )
    ) {
      setEditing(null);
      setDraft(fresh());
      setDateText("");
      setMode("weekly");
      newId.current = crypto.randomUUID();
    }
  }
  function edit(s: PersonalScheduleState["series"][number]) {
    setEditing(s.id);
    setDraft(s.latest);
    setMode(s.latest.dates.length ? "dates" : "weekly");
    setDateText(s.latest.dates.join(", "));
    setNotice("正在编辑：保存后从明天生效。");
  }
  const selected = state?.tasks.find((t) => t.id === taskId);
  const visible =
    state?.tasks.filter(
      (t) =>
        (showArchived || !t.archived) &&
        (filter === "all" || t.type === filter),
    ) ?? [];
  const toggle = (days: number[], n: number) =>
    days.includes(n) ? days.filter((d) => d !== n) : [...days, n].sort();
  return (
    <section className="personal-schedules" aria-label="个人任务日程">
      <div className="panel personal-intro">
        <div className="panel-heading">
          <h1>个人任务日程</h1>
          <button
            className="primary"
            disabled={busy || !state}
            onClick={() => void sync()}
          >
            核对今日安排
          </button>
        </div>
        <p>
          {state?.today ?? data.today} ·{" "}
          {state?.allowed ? "今日接受新安排" : "今日休息或已暂停"}
        </p>
        <p>新安排从今天开始，修改或暂停从明天生效。</p>
        {error && (
          <p className="personal-error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </div>
      <div className="personal-columns">
        <form className="panel personal-form" onSubmit={(e) => void save(e)}>
          <h2>{editing ? "修改安排" : "新增安排"}</h2>
          <label>
            行动名称
            <input
              aria-label="行动名称"
              required
              maxLength={160}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            任务类型
            <select
              aria-label="任务类型"
              disabled={!!editing}
              value={draft.type}
              onChange={(e) => {
                const type = e.target.value as Config["type"];
                setDraft({ ...draft, type });
                if (type === "side") {
                  setMode("dates");
                  setDateText(data.today);
                }
              }}
            >
              <option value="daily">日常安排</option>
              <option value="side">独立支线（一次性）</option>
            </select>
          </label>
          <label>
            安排方式
            <select
              aria-label="安排方式"
              disabled={draft.type === "side"}
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="weekly">每周</option>
              <option value="dates">指定日期</option>
            </select>
          </label>
          {mode === "weekly" ? (
            <fieldset>
              <legend>每周行动日</legend>
              <div className="personal-days">
                {week.map((w, i) => (
                  <label key={w}>
                    <input
                      type="checkbox"
                      checked={draft.weekdays.includes(i + 1)}
                      onChange={() =>
                        setDraft({
                          ...draft,
                          weekdays: toggle(draft.weekdays, i + 1),
                        })
                      }
                    />
                    {w}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <label>
              指定日期
              <input
                aria-label="指定日期"
                type={draft.type === "side" ? "date" : "text"}
                value={dateText}
                required
                onChange={(e) => setDateText(e.target.value)}
                placeholder={
                  draft.type === "side" ? "例如 2026-12-05" : "多天用逗号隔开"
                }
              />
            </label>
          )}
          <details className="action-extra">
            <summary>
              更多安排设置{" "}
              <small>
                · {difficultyLabels[draft.difficulty]} · {draft.minutes} 分钟
              </small>
            </summary>
            <label>
              难度与基础奖励
              <select
                aria-label="任务难度"
                value={draft.difficulty}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    difficulty: e.target.value as Config["difficulty"],
                  })
                }
              >
                {Object.entries(REWARDS).map(([k, r]) => (
                  <option key={k} value={k}>
                    {difficultyLabels[k]} · {r.exp} EXP / {r.coins} 币
                  </option>
                ))}
              </select>
            </label>
            {data.features["multi-growth"] ? (
              <GrowthAllocation
                value={draft.growth}
                primary={draft.attribute}
                total={REWARDS[draft.difficulty].exp}
                title={draft.title}
                minutes={draft.minutes}
                prefix="成长方向"
                disabled={busy}
                onChange={(growth) =>
                  setDraft({
                    ...draft,
                    growth,
                    attribute: Object.keys(growth.points)[0] ?? draft.attribute,
                  })
                }
              />
            ) : (
              <label>
                成长方向
                <select
                  aria-label="成长方向"
                  value={draft.attribute}
                  onChange={(e) =>
                    setDraft({ ...draft, attribute: e.target.value })
                  }
                >
                  {ATTRIBUTES.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              计划分钟
              <input
                aria-label="计划分钟"
                type="number"
                min={5}
                max={120}
                required
                value={draft.minutes}
                onChange={(e) =>
                  setDraft({ ...draft, minutes: Number(e.target.value) })
                }
              />
            </label>
            <label>
              关联主线（可选）
              <select
                aria-label="关联主线"
                value={draft.goalId ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, goalId: e.target.value || null })
                }
              >
                <option value="">独立行动，不关联主线</option>
                {data.goals
                  .filter((g) => g.status === "active")
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
              </select>
            </label>
          </details>
          <div className="personal-actions">
            <button className="primary" disabled={busy || !state} type="submit">
              {editing ? "保存明日起的修改" : "保存新安排"}
            </button>
            {editing && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setEditing(null);
                  setDraft(fresh());
                  setMode("weekly");
                  setDateText("");
                }}
              >
                取消编辑
              </button>
            )}
          </div>
        </form>
        <div className="personal-stack">
          <details className="panel action-extra">
            <summary>休息与补录</summary>
            <form
              className="panel personal-form"
              onSubmit={(e) => {
                e.preventDefault();
                void execute(
                  {
                    kind: "settings",
                    config: { ...settings, restDates: splitDates(restText) },
                  },
                  "全局设置已保存，从明天生效。",
                );
              }}
            >
              <h2>休息日与整体暂停</h2>
              <p>
                同时控制个人日程与新的 AI
                日任务。已发任务、主动接受的事件仍保留，不追补暂停期间的任务。
              </p>
              <label className="personal-checkbox">
                <input
                  aria-label="整体暂停"
                  type="checkbox"
                  checked={settings.paused}
                  onChange={(e) =>
                    setSettings({ ...settings, paused: e.target.checked })
                  }
                />
                整体暂停（取消勾选后保存即恢复）
              </label>
              <fieldset>
                <legend>每周可安排日（未选为休息日）</legend>
                <div className="personal-days">
                  {week.map((w, i) => (
                    <label key={w}>
                      <input
                        type="checkbox"
                        checked={settings.weekdays.includes(i + 1)}
                        onChange={() =>
                          setSettings({
                            ...settings,
                            weekdays: toggle(settings.weekdays, i + 1),
                          })
                        }
                      />
                      {w}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                额外休息日期
                <input
                  aria-label="额外休息日期"
                  placeholder="YYYY-MM-DD，逗号分隔"
                  value={restText}
                  onChange={(e) => setRestText(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy || !state}>
                保存明日起的休息设置
              </button>
              {state?.pendingSettings && (
                <p>
                  待生效：{state.pendingSettings.effective_day}；当前
                  {state.settings.paused ? "已暂停" : "未整体暂停"}
                  ，当前可安排日{" "}
                  {state.settings.weekdays.map((d) => week[d - 1]).join("、") ||
                    "无"}
                  。
                </p>
              )}
            </form>
            <section className="panel personal-form">
              <h2>补录行动</h2>
              <p>可补录近 7 天及今天；有排期的任务请选择原定日期。</p>
              <label>
                原任务
                <select
                  aria-label="补录原任务"
                  value={taskId}
                  onChange={(e) => {
                    setTaskId(e.target.value);
                    const t = state?.tasks.find((t) => t.id === e.target.value);
                    setActionDay(t?.scheduled_date ?? data.today);
                  }}
                >
                  <option value="">请选择</option>
                  {state?.tasks
                    .filter((t) => !t.archived)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} · {t.scheduled_date ?? "旧重复任务"}
                        {t.completed ? " · 已完成" : ""}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                行动日期
                <input
                  aria-label="行动日期"
                  type="date"
                  value={actionDay}
                  max={state?.today}
                  onChange={(e) => setActionDay(e.target.value)}
                />
              </label>
              {selected && (
                <p>
                  本次补录：{Math.floor(selected.exp / 2)} EXP /{" "}
                  {Math.floor(selected.coins / 2)}{" "}
                  币。实际录入时间由服务器自动记录。
                </p>
              )}
              <button
                type="button"
                className="secondary"
                disabled={busy || !taskId}
                onClick={() =>
                  void execute(
                    { kind: "backfill", taskId, day: actionDay },
                    "补录已保存，半奖已按原快照结算。",
                  )
                }
              >
                确认行动并补录半奖
              </button>
            </section>
          </details>
        </div>
      </div>
      <section className="panel">
        <h2>我的安排</h2>
        {state?.series.length === 0 && <p>还没有个人安排。</p>}
        {state?.series.map((s) => (
          <article className="personal-entry" key={s.id}>
            <strong>
              {s.latest.title} · {TASK_LABELS[s.latest.type]}
            </strong>
            <p>
              最新版本 {s.latest.paused ? "暂停" : "启用"} · {s.effectiveDay} 起
              ·{" "}
              {s.latest.dates.length
                ? s.latest.dates.join("、")
                : s.latest.weekdays.map((d) => week[d - 1]).join("、")}
            </p>
            <div className="personal-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => edit(s)}
              >
                编辑：{s.latest.title}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void execute(
                    {
                      kind: "save",
                      id: s.id,
                      config: { ...s.latest, paused: !s.latest.paused },
                    },
                    "暂停/恢复设置从明天生效。",
                  )
                }
              >
                {s.latest.paused ? "恢复" : "暂停"}：{s.latest.title}
              </button>
            </div>
            <details>
              <summary>查看安排变更</summary>
              {s.versions.map((v) => (
                <p key={v.version}>
                  {v.effective_day} 起 · {scheduleHistory(v.config_json)}
                </p>
              ))}
            </details>
          </article>
        ))}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <h2>任务与支线流程</h2>
          <label>
            按类型筛选
            <select
              aria-label="按类型筛选"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">全部类型</option>
              {Object.entries(TASK_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="personal-checkbox">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          显示归档
        </label>
        <p>
          显示近期 7
          天排期和旧重复任务，最多1000条；更早历史保留在导出与报告。当天正常完成领全奖；过期任务使用上方补录。归档保留完成与账本。
        </p>
        {visible.map((t) => (
          <TaskRow
            key={t.id}
            title={t.title}
            completed={!!t.completed}
            meta={`${TASK_LABELS[t.type]} · ${t.scheduled_date ?? "旧重复任务"}${t.archived ? " · 已归档" : ""}`}
            exp={t.exp}
            coins={t.coins}
            disabled={
              busy ||
              !!t.archived ||
              (!t.completed &&
                !!t.scheduled_date &&
                t.scheduled_date !== state?.today)
            }
            onToggle={() => taskAction(t.id, t.completed ? "undo" : "complete")}
          >
            <div className="personal-actions">
              <button
                className="secondary"
                disabled={busy || !!t.archived}
                onClick={() => {
                  if (
                    window.confirm(
                      "归档保留历史，但不再允许新完成或补录；确定归档？",
                    )
                  )
                    void taskAction(t.id, "archive");
                }}
              >
                归档：{t.title}
              </button>
            </div>
            {data.features["multi-growth"] && (
              <TaskGrowthEditor
                taskId={t.id}
                title={t.title}
                initial={t.growth}
                frozen={t.growthFrozen}
                minutes={t.minutes}
                disabled={busy || !!t.archived}
                onSaved={async () => {
                  await load();
                  await onChanged();
                }}
              />
            )}
          </TaskRow>
        ))}
      </section>
      <section className="panel">
        <h2>补录与撤销记录</h2>
        {state?.backfills.length === 0 && <p>暂无补录记录。</p>}
        {state?.backfills.map((b) => (
          <article className="personal-entry" key={b.completion_id}>
            <strong>
              {b.title} · {b.reversed ? "已撤销" : "有效补录"}
            </strong>
            <p>
              行动 {b.action_day} · 首次录入 {b.recorded_at} · 半奖 {b.exp} EXP
              / {b.coins} 币
            </p>
            <button
              className="secondary"
              disabled={busy || !!b.reversed}
              onClick={() =>
                void execute(
                  { kind: "undoBackfill", completionId: b.completion_id },
                  "补录已撤销，原半奖已扣回。",
                )
              }
            >
              撤销补录：{b.title}
            </button>
            <details>
              <summary>每次录入与撤销时间</summary>
              {state.events
                .filter((e) => e.completion_id === b.completion_id)
                .map((e) => (
                  <p key={`${e.kind}:${e.revision}`}>
                    {e.kind === "complete" ? "补录" : "撤销"} · 行动{" "}
                    {e.action_day} · 录入 {e.recorded_at} · 修订{e.revision}
                  </p>
                ))}
            </details>
          </article>
        ))}
      </section>
    </section>
  );
}
