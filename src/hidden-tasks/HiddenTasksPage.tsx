import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import type { HiddenTaskState } from "./contracts.ts";
import "./hidden-tasks.css";
export function HiddenTasksPage({
  timezone,
  onChanged,
}: {
  timezone: string;
  onChanged: () => void;
}) {
  const [state, setState] = useState<HiddenTaskState | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [consent, setConsent] = useState(false);
  const [config, setConfig] = useState<{
    enabled: boolean;
    ruleKeys: string[];
    days: 7 | 30 | 90;
    revision: number;
  } | null>(null);
  const [pending, setPending] = useState<{
    kind: "accept" | "reject" | "reschedule";
    id: string;
    reason: string;
    day: string;
    revision: number;
    key: string;
  } | null>(null);
  const dirty = useRef(false),
    retry = useRef<{ json: string; key: string } | null>(null);
  const load = useCallback(async () => {
    const s = await api<HiddenTaskState>("/hidden-tasks");
    setState(s);
    setConfig((c) =>
      !c || !dirty.current
        ? {
            enabled: s.settings.enabled,
            ruleKeys: [...s.settings.ruleKeys],
            days: s.settings.days,
            revision: s.revision,
          }
        : c,
    );
    return s;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load]);
  function edit(
    fn: (c: NonNullable<typeof config>) => NonNullable<typeof config>,
  ) {
    dirty.current = true;
    setConsent(false);
    setConfig((c) => c && fn(c));
  }
  async function run(operation: unknown, revision: number, key?: string) {
    const json = JSON.stringify({ operation, revision });
    if (retry.current?.json !== json)
      retry.current = { json, key: key ?? crypto.randomUUID() };
    await api("/hidden-tasks", {
      revision,
      requestKey: key ?? retry.current.key,
      operation,
    });
  }
  async function configure(e: FormEvent) {
    e.preventDefault();
    if (!config || busy) return;
    setBusy(true);
    setError("");
    try {
      await run(
        {
          kind: "configure",
          enabled: config.enabled,
          ruleKeys: config.ruleKeys,
          days: config.days,
          consent: config.enabled ? consent : false,
        },
        config.revision,
      );
      dirty.current = false;
      setConsent(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存授权失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    if (!state || busy) return;
    setBusy(true);
    setError("");
    try {
      await run({ kind: "check" }, state.revision);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "检查未完成，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function decide() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      const operation =
        pending.kind === "reject"
          ? { kind: pending.kind, id: pending.id, reason: pending.reason }
          : { kind: pending.kind, id: pending.id, day: pending.day };
      await run(operation, pending.revision, pending.key);
      await load();
      setPending(null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "决定未保存，请重试");
    } finally {
      setBusy(false);
    }
  }
  const stamp = (at: string) =>
    new Date(at).toLocaleString("zh-CN", { timeZone: timezone, hour12: false });
  const chosen = state?.records.find((r) => r.id === pending?.id);
  return (
    <div className="hidden-tasks-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">HIDDEN TASKS / 有依据的发现</div>
          <h1>隐藏任务</h1>
          <p>
            默认关闭。只检查本人授权的完成记录，不后台监听。发现和接受不发奖，完成才结算。
          </p>
        </div>
        <a className="secondary" href="#tasks">
          返回今日任务 →
        </a>
      </div>
      <details className="panel settings-group">
        <summary>发现规则与数据使用说明</summary>
        <h2>先看规则，再决定是否授权</h2>
        <p>
          这不是人生首次或能力判断，只表示窗口内有一项对应属性的任务已完成。三项v1规则每项最多发现一次，拒绝后不反复出现；本模块任务不触发新候选。
        </p>
        <div className="hidden-task-rule-grid">
          {state?.rules.map((r) => (
            <article key={r.key}>
              <h3>{r.name}</h3>
              <p>{r.condition}</p>
              <small>
                {r.key} · v{r.version}
              </small>
              <p>
                {r.title} · {r.minutes}分钟
              </p>
              <p className="muted">
                完成后固定{r.exp} EXP / {r.coins}币，无额外天赋加成。
              </p>
            </article>
          ))}
        </div>
        <p className="muted">
          不读取聊天、记忆、性格、兴趣或能力，不调用模型。来源记录与本人决定会保留，关闭不会删除历史或取消已接受任务。
        </p>
      </details>
      {!state && !error && <p role="status">正在读取隐藏任务资料…</p>}
      {error && !pending && (
        <div className="hidden-task-error" role="alert">
          {error}
          <p>当前选择仍保留，请加载最新状态并核对后再操作。</p>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void load()
                .then((s) => {
                  setConfig((c) => c && { ...c, revision: s.revision });
                  retry.current = null;
                  setError("已加载最新状态，保留选择；请核对后重试。");
                })
                .catch((e) => setError(e.message))
            }
          >
            加载最新状态（保留选择）
          </button>
        </div>
      )}
      {config && state && (
        <details className="panel settings-group">
          <summary>记录授权与发现设置</summary>
          <form className="panel hidden-task-settings" onSubmit={configure}>
            <h2>我的记录授权</h2>
            <label className="hidden-task-check">
              <input
                aria-label="启用隐藏任务发现"
                type="checkbox"
                checked={config.enabled}
                onChange={(e) =>
                  edit((c) => ({ ...c, enabled: e.target.checked }))
                }
              />
              <span>启用隐藏任务发现（保存后生效）</span>
            </label>
            <fieldset disabled={busy}>
              <legend>允许检查的规则</legend>
              {state.rules.map((r) => (
                <label className="hidden-task-check" key={r.key}>
                  <input
                    type="checkbox"
                    aria-label={"允许" + r.name}
                    checked={config.ruleKeys.includes(r.key)}
                    onChange={(e) =>
                      edit((c) => ({
                        ...c,
                        ruleKeys: e.target.checked
                          ? [...c.ruleKeys, r.key]
                          : c.ruleKeys.filter((k) => k !== r.key),
                      }))
                    }
                  />
                  <span>{r.name}</span>
                </label>
              ))}
              <label>
                完成记录窗口
                <select
                  aria-label="完成记录窗口"
                  value={config.days}
                  onChange={(e) =>
                    edit((c) => ({
                      ...c,
                      days: Number(e.target.value) as 7 | 30 | 90,
                    }))
                  }
                >
                  <option value={7}>近7个当地日</option>
                  <option value={30}>近30个当地日</option>
                  <option value={90}>近90个当地日</option>
                </select>
              </label>
            </fieldset>
            {config.enabled && (
              <label className="hidden-task-check">
                <input
                  type="checkbox"
                  aria-label="同意检查所选窗口与规则的完成记录"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  我同意主动检查所选窗口内的有效完成记录，并保存来源与规则证据。
                </span>
              </label>
            )}
            <div className="hidden-task-actions">
              <button
                className="primary"
                disabled={
                  busy ||
                  (config.enabled && (!consent || !config.ruleKeys.length))
                }
              >
                保存授权设置
              </button>
              <button
                className="secondary"
                type="button"
                disabled={busy}
                onClick={() =>
                  void load()
                    .then(() => setError(""))
                    .catch((e) => setError(e.message))
                }
              >
                重新加载隐藏任务
              </button>
            </div>
            <p className="muted">
              配置变化后，待选需重新检查原证据才能接受；被拒项不会恢复。每次最多检查500条记录，过多时请缩短窗口。
            </p>
          </form>
        </details>
      )}
      {state && (
        <>
          <section className="panel">
            <div className="panel-heading">
              <h2>
                当前发现状态：{state.settings.enabled ? "已授权" : "已关闭"}
              </h2>
              <span className="tag">本人主动检查</span>
            </div>
            {state.revision >= 1000 && (
              <p className="hidden-task-warning">
                操作已达1000条，新发现与接受暂停；仍可关闭、拒绝与处理已接受任务。
              </p>
            )}
            <p className="hidden-task-budget">
              {state.today} · 可用计划时间 {state.budget.available ?? "未知"}{" "}
              分钟 · 已占用 {state.budget.used} 分钟 · 剩余{" "}
              {state.budget.remaining ?? "未知"} 分钟
            </p>
            <p>
              接受只增加5分钟行动，不替换已有安排。时间未知或不足时先核对初始化与今日任务；未知不当作0。
            </p>
            <div className="hidden-task-actions">
              <button
                className="primary"
                disabled={
                  busy || !state.settings.enabled || state.revision >= 1000
                }
                onClick={() => void check()}
              >
                检查并重新授权有效待选
              </button>
            </div>
          </section>
          <section className="panel hidden-task-records">
            <h2>发现与决定</h2>
            {!state.records.length ? (
              <p>
                尚无发现。可以保持关闭，或授权后主动检查；没有符合记录也会如实显示0条。
              </p>
            ) : (
              state.records.map((r) => (
                <article className="hidden-task-record" key={r.id}>
                  <div className="panel-heading">
                    <h3>{r.rule.name}</h3>
                    <span className="tag">
                      {
                        {
                          pending: "待本人决定",
                          accepted: "已接受",
                          rejected: "已拒绝",
                        }[r.status]
                      }
                    </span>
                  </div>
                  <p>
                    {r.rule.title} · {r.rule.minutes}分钟
                  </p>
                  <p>
                    完成后{r.rule.exp} EXP / {r.rule.coins}币，接受不发奖。
                  </p>
                  <p className="muted">
                    发现于{stamp(r.createdAt)} · {r.rule.key}@v{r.rule.version}
                  </p>
                  <details>
                    <summary>查看触发来源与冻结规则</summary>
                    <p>{r.rule.condition}</p>
                    <p>
                      来源任务：{r.evidence.title}
                      <br />
                      属性：{r.evidence.attribute} · 类型：{r.evidence.type} ·
                      当地完成日：{r.evidence.localDate}
                      <br />
                      完成时间：{stamp(r.evidence.completedAt)}
                    </p>
                    <p className="hidden-task-id">
                      任务ID：{r.evidence.taskId}
                      <br />
                      完成ID：{r.evidence.completionId} / 修订
                      {r.evidence.completionRevision}
                    </p>
                    {r.evidence.window && (
                      <p>
                        发现窗口：{r.evidence.window.start} 至{" "}
                        {r.evidence.window.end}（{r.evidence.window.days}
                        个当地日）
                      </p>
                    )}
                    <p>
                      原完成证据：{r.sourceCurrent ? "仍有效" : "已撤销或修订"}
                      ；接受授权：
                      {r.authorized ? "当前有效" : "需重新授权并检查"}。
                    </p>
                  </details>
                  {r.status === "pending" && (
                    <>
                      {(!r.sourceCurrent || !r.authorized) && (
                        <p className="hidden-task-warning">
                          {!r.sourceCurrent
                            ? "原完成证据已变化，不能按旧证据接受；可以拒绝保留历史。"
                            : "授权已变化或关闭，先主动重新检查仍有效的原证据。"}
                        </p>
                      )}
                      <div className="hidden-task-actions">
                        <button
                          className="primary"
                          disabled={
                            busy ||
                            state.revision >= 1000 ||
                            !r.authorized ||
                            !r.sourceCurrent ||
                            state.budget.remaining === null ||
                            state.budget.remaining < 5
                          }
                          onClick={() => {
                            setError("");
                            setPending({
                              kind: "accept",
                              id: r.id,
                              reason: "",
                              day: state.today,
                              revision: state.revision,
                              key: crypto.randomUUID(),
                            });
                          }}
                        >
                          接受并安排今天
                        </button>
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() => {
                            setError("");
                            setPending({
                              kind: "reject",
                              id: r.id,
                              reason: "",
                              day: state.today,
                              revision: state.revision,
                              key: crypto.randomUUID(),
                            });
                          }}
                        >
                          拒绝本版本候选
                        </button>
                      </div>
                    </>
                  )}
                  {r.status === "rejected" && (
                    <p>
                      已拒绝：{r.decidedAt && stamp(r.decidedAt)} · 原因：
                      {r.reason || "未填写"}。此v1规则不再重复出现。
                    </p>
                  )}
                  {r.status === "accepted" && (
                    <>
                      <p className="hidden-task-id">已创建任务：{r.taskId}</p>
                      <p>
                        {r.task?.archived
                          ? "任务已归档，历史保留。"
                          : r.task?.completed
                            ? "任务已完成，结算按原账本记录。"
                            : r.task?.scheduledDate === state.today
                              ? "已安排在今天，可到今日任务完成。"
                              : "任务未完成且已不在今天，可主动重排同一任务。"}
                      </p>
                      <div className="hidden-task-actions">
                        <a href="#tasks">前往今日任务 →</a>
                        <button
                          className="secondary"
                          disabled={
                            busy ||
                            !r.task ||
                            r.task.archived ||
                            r.task.completed ||
                            r.task.scheduledDate === state.today ||
                            state.budget.remaining === null ||
                            state.budget.remaining < 5
                          }
                          onClick={() => {
                            setError("");
                            setPending({
                              kind: "reschedule",
                              id: r.id,
                              reason: "",
                              day: state.today,
                              revision: state.revision,
                              key: crypto.randomUUID(),
                            });
                          }}
                        >
                          重排同一任务到今天
                        </button>
                      </div>
                    </>
                  )}
                </article>
              ))
            )}
          </section>
          <section className="panel">
            <details>
              <summary>查看授权、检查与决定操作历史</summary>
              {state.history.length ? (
                state.history.map((h) => (
                  <div className="hidden-task-history" key={h.revision}>
                    <p>
                      操作{h.revision} · {stamp(h.createdAt)}
                    </p>
                    <pre>
                      {JSON.stringify(
                        { operation: h.operation, result: h.result },
                        null,
                        2,
                      )}
                    </pre>
                  </div>
                ))
              ) : (
                <p>尚无操作记录；读取本页不会建立授权。</p>
              )}
            </details>
          </section>
        </>
      )}
      {pending && chosen && (
        <ConfirmDialog
          title={
            pending.kind === "reject"
              ? "拒绝本版本隐藏任务"
              : "确认安排5分钟行动"
          }
          confirmLabel={pending.kind === "reject" ? "确认拒绝" : "确认安排"}
          busy={busy}
          onConfirm={() => void decide()}
          onCancel={() => {
            setPending(null);
            setError("");
          }}
        >
          {error && <p role="alert">{error}</p>}
          <p>{chosen.rule.title}</p>
          {pending.kind === "reject" ? (
            <>
              <p>本v1规则不再重复出现，来源和决定保留。</p>
              <label>
                拒绝原因（可不填）
                <textarea
                  aria-label="拒绝原因"
                  maxLength={500}
                  disabled={busy}
                  value={pending.reason}
                  onChange={(e) =>
                    setPending(
                      (p) =>
                        p && {
                          ...p,
                          reason: e.target.value,
                          key: crypto.randomUUID(),
                        },
                    )
                  }
                />
              </label>
            </>
          ) : (
            <p>
              安排在{pending.day}
              ，用时5分钟；不替换今日任务。只有完成后才按固定规则获得15 EXP /
              5币。重排沿用同一任务，不额外奖励。
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
