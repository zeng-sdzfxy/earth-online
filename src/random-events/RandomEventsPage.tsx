import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import type { RandomEventState } from "./contracts.ts";
import "./random-events.css";
type Operation =
  | {
      kind: "configure";
      enabled: boolean;
      intervalDays: 1 | 3 | 7;
      consent: boolean;
    }
  | { kind: "draw"; day: string }
  | { kind: "accept" | "reschedule"; id: string; day: string }
  | { kind: "reject"; id: string; reason: string };
export function RandomEventsPage({
  timezone,
  onChanged,
}: {
  timezone: string;
  onChanged: () => void;
}) {
  const [state, setState] = useState<RandomEventState | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<{
      enabled: boolean;
      intervalDays: 1 | 3 | 7;
      revision: number;
    } | null>(null),
    [consent, setConsent] = useState(false);
  const dirty = useRef(false),
    retry = useRef<{ json: string; key: string } | null>(null);
  const [pending, setPending] = useState<{
    kind: "accept" | "reject" | "reschedule";
    id: string;
    day: string;
    revision: number;
    reason: string;
  } | null>(null);
  const [tick, setTick] = useState(Date.now()),
    loadedAt = useRef(Date.now());
  const load = useCallback(async () => {
    const s = await api<RandomEventState>("/random-events");
    setState(s);
    loadedAt.current = Date.now();
    setTick(Date.now());
    setConfig((c) =>
      !c || !dirty.current ? { ...s.settings, revision: s.revision } : c,
    );
    return s;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
    const timer = setInterval(() => setTick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [load]);
  const stamp = (at: string) =>
    new Date(at).toLocaleString("zh-CN", { timeZone: timezone, hour12: false });
  const serverNow = state
    ? Date.parse(state.now) + Math.max(0, tick - loadedAt.current)
    : 0;
  async function run(operation: Operation, revision: number) {
    const json = JSON.stringify({ operation, revision });
    if (retry.current?.json !== json)
      retry.current = { json, key: crypto.randomUUID() };
    await api("/random-events", {
      operation,
      revision,
      requestKey: retry.current.key,
    });
  }
  async function act(operation: Operation, revision: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await run(operation, revision);
      if (operation.kind === "configure") {
        dirty.current = false;
        setConsent(false);
      }
      await load();
      setPending(null);
      retry.current = null;
      if (operation.kind === "accept" || operation.kind === "reschedule")
        onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作未完成，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (busy) return;
    setBusy(true);
    try {
      const s = await load();
      setConfig((c) => c && { ...c, revision: s.revision });
      setPending(null);
      retry.current = null;
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  function configure(e: FormEvent) {
    e.preventDefault();
    if (config)
      void act(
        {
          kind: "configure",
          enabled: config.enabled,
          intervalDays: config.intervalDays,
          consent: config.enabled && consent,
        },
        config.revision,
      );
  }
  const chosen = state?.records.find((r) => r.id === pending?.id);
  const kinds = { explore: "探索", challenge: "挑战", rest: "休息建议" };
  return (
    <div className="random-events-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RANDOM EVENTS / 留一点偶然</div>
          <h1>随机事件</h1>
          <p>
            默认关闭，主动抽取。三种行动等概率，结果保存后不会随刷新改变。随机不代表适配推荐。
          </p>
        </div>
        <a className="secondary" href="#tasks">
          返回今日任务 →
        </a>
      </div>
      {error && (
        <div className="panel random-event-error" role="alert">
          {error}
          <p>
            当前选择保留。可重试原请求；若版本或日期变化，重新加载后核对再决定。
          </p>
        </div>
      )}
      <button
        className="secondary"
        disabled={busy}
        onClick={() => void refresh()}
      >
        加载最新状态（保留设置选择）
      </button>
      {!state && !error && <p role="status">正在读取随机事件…</p>}
      {config && state && (
        <details className="panel settings-group">
          <summary>启用状态与抽取频率</summary>
          <form className="panel random-event-settings" onSubmit={configure}>
            <h2>由我决定出现频率</h2>
            <fieldset disabled={busy}>
              <label className="random-event-check">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => {
                    dirty.current = true;
                    setConfig({ ...config, enabled: e.target.checked });
                  }}
                />
                <span>启用随机事件（保存后生效）</span>
              </label>
              <label>
                抽取间隔
                <select
                  value={config.intervalDays}
                  onChange={(e) => {
                    dirty.current = true;
                    setConfig({
                      ...config,
                      intervalDays: Number(e.target.value) as 1 | 3 | 7,
                    });
                  }}
                >
                  <option value="1">每1当地日最多一次</option>
                  <option value="3">每3当地日最多一次</option>
                  <option value="7">每7当地日最多一次</option>
                </select>
              </label>
              {config.enabled && (
                <label className="random-event-check">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>我同意保存随机结果、生成时间和决定历史</span>
                </label>
              )}
              <p>
                关闭不取消已接受行动，也不清除历史或重置抽取间隔。不读取聊天、记忆、性格、兴趣或能力，不调用模型。
              </p>
              <button
                className="primary"
                disabled={busy || (config.enabled && !consent)}
              >
                保存设置
              </button>
            </fieldset>
            <p>
              已保存：{state.settings.enabled ? "启用" : "关闭"} · 每
              {state.settings.intervalDays}当地日最多一次 · 时区 {timezone}
            </p>
          </form>
        </details>
      )}
      {state && (
        <>
          <section className="panel random-event-draw">
            <h2>今天，留一个小小的可能</h2>
            <p>
              每次只生成一项5分钟邀请，24小时内可接受或拒绝。接受后只占用已有空余时间，不替换当前安排。
            </p>
            <p>
              当地日期 {state.today} · 下次最早抽取{" "}
              {state.nextEligibleDay ?? "启用后可抽取"}
            </p>
            <p>
              今日计划可用 {state.budget.available ?? "未知"} 分钟 / 已安排{" "}
              {state.budget.used} / 剩余 {state.budget.remaining ?? "未知"}
              。分钟为计划时间，不代表实际耗时。
            </p>
            <button
              className="primary"
              disabled={
                busy ||
                dirty.current ||
                !state.settings.enabled ||
                !!(state.nextEligibleDay && state.today < state.nextEligibleDay)
              }
              onClick={() =>
                void act({ kind: "draw", day: state.today }, state.revision)
              }
            >
              抽取本次事件
            </button>
            {dirty.current && <p>设置尚未保存，请先保存或核对后重新加载。</p>}
          </section>
          <section className="panel">
            <h2>保存的邀请与决定</h2>
            {!state.records.length && (
              <p>还没有抽取记录。启用后可主动抽取一次，也可以保持关闭。</p>
            )}
            <div className="random-event-records">
              {state.records.map((r) => {
                const expired = serverNow >= Date.parse(r.expiresAt),
                  future = serverNow < Date.parse(r.createdAt);
                const label =
                  r.status === "accepted"
                    ? "已接受"
                    : r.status === "rejected"
                      ? "已拒绝"
                      : expired
                        ? "已过期"
                        : "待决定";
                return (
                  <article key={r.id} className="random-event-record">
                    <div className="random-event-seal">
                      {kinds[r.offer.kind]} · {label} · {r.localDate}
                    </div>
                    <h3>{r.offer.title}</h3>
                    <p>{r.offer.description}</p>
                    <p>
                      生成 {stamp(r.createdAt)}
                      <br />
                      接受截止 {stamp(r.expiresAt)}（24小时）
                    </p>
                    <p>
                      5分钟 · 完成后15 EXP /
                      5币；抽取、接受、拒绝和重排都不发奖。
                    </p>
                    {r.reason && <p>决定原因：{r.reason}</p>}
                    {r.task && (
                      <p>
                        已关联行动：
                        {r.task.completed
                          ? "已完成"
                          : r.task.archived
                            ? "已归档"
                            : "未完成"}{" "}
                        · 安排日期 {r.task.scheduledDate}
                      </p>
                    )}
                    <div className="random-event-actions">
                      {r.status === "pending" && (
                        <>
                          <button
                            className="primary"
                            disabled={
                              busy ||
                              dirty.current ||
                              !state.settings.enabled ||
                              expired ||
                              future
                            }
                            onClick={() =>
                              setPending({
                                kind: "accept",
                                id: r.id,
                                day: state.today,
                                revision: state.revision,
                                reason: "",
                              })
                            }
                          >
                            接受并安排今天
                          </button>
                          <button
                            className="secondary"
                            disabled={busy}
                            onClick={() =>
                              setPending({
                                kind: "reject",
                                id: r.id,
                                day: state.today,
                                revision: state.revision,
                                reason: "",
                              })
                            }
                          >
                            拒绝本次
                          </button>
                        </>
                      )}
                      {r.task &&
                        !r.task.completed &&
                        !r.task.archived &&
                        r.task.scheduledDate !== state.today && (
                          <button
                            className="primary"
                            disabled={busy}
                            onClick={() =>
                              setPending({
                                kind: "reschedule",
                                id: r.id,
                                day: state.today,
                                revision: state.revision,
                                reason: "",
                              })
                            }
                          >
                            重排同一行动到今天
                          </button>
                        )}
                      {r.task && <a href="#tasks">查看今日任务</a>}
                    </div>
                    <details>
                      <summary>查看随机来源与冻结目录</summary>
                      <p>
                        来源：服务端均匀随机，三项各1/3概率；
                        {r.source.algorithm} · 目录v{r.source.version} · 抽中第
                        {r.source.index + 1}项
                      </p>
                      <p>
                        生成时区 {r.source.timezone} · 当时每
                        {r.source.intervalDays}当地日一次 · 已冻结下次日期{" "}
                        {r.nextEligibleDay}
                      </p>
                      <p>
                        记录 {r.id}
                        {r.taskId && ` · 任务 ${r.taskId}`}
                      </p>
                      <ol>
                        {r.source.catalog.map((o) => (
                          <li key={o.key}>{o.title} · 5分钟</li>
                        ))}
                      </ol>
                    </details>
                  </article>
                );
              })}
            </div>
          </section>
          <details className="panel">
            <summary>最近100次操作记录（完整记录随导出保留）</summary>
            {state.history.map((h) => (
              <p key={h.revision}>
                {stamp(h.createdAt)} · 第{h.revision}次 ·{" "}
                {
                  (
                    {
                      configure: "保存设置",
                      draw: "抽取",
                      accept: "接受",
                      reject: "拒绝",
                      reschedule: "重排",
                    } as Record<string, string>
                  )[(h.operation as { kind: string }).kind]
                }
              </p>
            ))}
          </details>
        </>
      )}
      {pending && chosen && (
        <ConfirmDialog
          title={pending.kind === "reject" ? "拒绝本次邀请" : "安排5分钟行动"}
          confirmLabel={pending.kind === "reject" ? "确认拒绝" : "确认安排"}
          busy={busy}
          onCancel={() => {
            setPending(null);
            setError("");
          }}
          onConfirm={() =>
            void act(
              pending.kind === "reject"
                ? { kind: "reject", id: pending.id, reason: pending.reason }
                : { kind: pending.kind, id: pending.id, day: pending.day },
              pending.revision,
            )
          }
        >
          <p>{chosen.offer.title}</p>
          {pending.kind === "reject" ? (
            <>
              <p>拒绝保留本次结果和原抽取间隔，不再提示这一条。</p>
              <label>
                拒绝原因（可选）
                <textarea
                  maxLength={500}
                  value={pending.reason}
                  onChange={(e) =>
                    setPending({ ...pending, reason: e.target.value })
                  }
                />
              </label>
            </>
          ) : (
            <p>
              安排到 {pending.day}，占用5分钟。当前剩余
              {state?.budget.remaining ?? "未知"}
              分钟，保存时再次核对。完成才获得15 EXP /
              5币，重排沿用同一行动，不增加奖励。
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </ConfirmDialog>
      )}
    </div>
  );
}
