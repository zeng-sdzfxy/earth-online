import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import { horizonLabels } from "./catalog.ts";
import type {
  InterestAnswers,
  InterestDetail,
  InterestState,
  InterestRecord,
} from "./contracts.ts";
import "./interests.css";
const empty = (): InterestAnswers => ({
  domains: {},
  activities: [],
  weeklyMinutes: null,
  sessionMinutes: null,
});
const names: Record<InterestRecord["status"], string> = {
  draft: "草稿",
  confirmed: "当前兴趣",
  superseded: "历史确认",
  withdrawn: "已撤回",
};
export function InterestsPage({ timezone }: { timezone: string }) {
  const [state, setState] = useState<InterestState | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<InterestDetail | null>(null),
    [version, setVersion] = useState(0),
    [error, setError] = useState(""),
    [detailError, setDetailError] = useState(""),
    [tick, setTick] = useState(0),
    [busy, setBusy] = useState(false),
    [consent, setConsent] = useState(false);
  const [editor, setEditor] = useState<{
    id: string;
    answers: InterestAnswers;
    revision: number;
    key: string;
  } | null>(null);
  const [pending, setPending] = useState<{
    kind: "confirm" | "withdraw";
    id: string;
    revision: number;
    key: string;
  } | null>(null);
  const seq = useRef(0);
  const stamp = (at: string) =>
    new Date(at).toLocaleString("zh-CN", { timeZone: timezone, hour12: false });
  const load = useCallback(async () => {
    const s = await api<InterestState>("/interests");
    setState(s);
    setSelected((id) => id ?? s.currentId);
    setTick((n) => n + 1);
    return s;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load]);
  useEffect(() => {
    const n = ++seq.current;
    setDetail(null);
    setDetailError("");
    setVersion(0);
    if (!selected) return;
    void api<InterestDetail>("/interests/" + selected)
      .then((d) => {
        if (seq.current === n) setDetail(d);
      })
      .catch((e) => {
        if (seq.current === n) setDetailError(e.message);
      });
    return () => {
      seq.current++;
    };
  }, [selected, state?.revision, tick]);
  function begin(answers = empty(), id: string = crypto.randomUUID()) {
    if (!state) return;
    setEditor({
      id,
      answers: structuredClone(answers),
      revision: state.revision,
      key: crypto.randomUUID(),
    });
    setConsent(false);
    setError("");
  }
  function change(fn: (a: InterestAnswers) => InterestAnswers) {
    setEditor(
      (e) => e && { ...e, answers: fn(e.answers), key: crypto.randomUUID() },
    );
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editor || !consent || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/interests", {
        revision: editor.revision,
        requestKey: editor.key,
        operation: {
          kind: "save",
          id: editor.id,
          consent: true,
          catalogVersion: 1,
          answers: editor.answers,
        },
      });
      await load();
      setSelected(editor.id);
      setEditor(null);
      setConsent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function act() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/interests", {
        revision: pending.revision,
        requestKey: pending.key,
        operation: { kind: pending.kind, id: pending.id },
      });
      await load();
      setPending(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  const shown =
    detail?.versions.find((v) => v.version === version) ??
    detail?.versions.at(-1);
  return (
    <div className="interests-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">INTEREST EXPLORATION / 自愿选择</div>
          <h1>从愿意尝试的事，找到下一次小探索。</h1>
          <p>当前偏好、长期意愿与可投入时间分别记录。可以多选、清空或跳过。</p>
        </div>
        <a className="secondary" href="#system">
          跳过，返回系统核心
        </a>
      </div>
      <section className="panel interests-intro">
        <h2>兴趣探索 v1</h2>
        <p>{state?.catalog.source ?? "只根据本人本次输入生成本地探索候选。"}</p>
        <p className="muted">
          不读取性格、聊天、记忆或能力，不调用模型；候选不自动成为任务、主线或职业，不发奖励。领域目录只是起点，未选择不表示不感兴趣。
        </p>
        <div className="interests-actions">
          <button
            className="primary"
            disabled={!state || busy || !!editor}
            onClick={() => begin()}
          >
            开始自愿选择 / 新建档案
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void load()
                .then(() => setError(""))
                .catch((e) => setError(e.message))
            }
          >
            重新加载兴趣资料
          </button>
        </div>
      </section>
      {!state && !error && <p role="status">正在读取本人兴趣资料…</p>}
      {error && !pending && (
        <div className="interests-error" role="alert">
          {error}
          {editor && (
            <>
              <p>输入仍保留。请加载最新状态，核对其他页面修改后再保存。</p>
              <button
                className="secondary"
                onClick={() =>
                  void load()
                    .then((s) => {
                      setEditor(
                        (e) =>
                          e && {
                            ...e,
                            revision: s.revision,
                            key: crypto.randomUUID(),
                          },
                      );
                      setError("已加载最新状态，保留输入；请核对后再保存。");
                    })
                    .catch((e) => setError(e.message))
                }
              >
                加载最新状态（保留输入）
              </button>
            </>
          )}
        </div>
      )}
      {editor && state && (
        <form className="interests-editor" onSubmit={save}>
          <section className="panel">
            <h2>本人兴趣草稿</h2>
            <p>
              0表示明确无兴趣；未知与未选不补零。保存才写入服务器，离开前请手动保存。编辑当前兴趣并保存会回到草稿，旧版保留。
            </p>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                change(() => empty());
                setConsent(false);
              }}
            >
              清空全部选择与时间
            </button>
          </section>
          <div className="interests-grid">
            {state.catalog.domains.map((d) => {
              const value = editor.answers.domains[d.key];
              return (
                <fieldset className="panel" key={d.key}>
                  <legend>{d.label}</legend>
                  <label className="interests-check">
                    <input
                      type="checkbox"
                      aria-label={"选择" + d.label}
                      checked={!!value}
                      onChange={(e) =>
                        change((a) => {
                          const domains = { ...a.domains };
                          if (e.target.checked)
                            domains[d.key] = {
                              preference: null,
                              horizon: null,
                            };
                          else delete domains[d.key];
                          return { ...a, domains };
                        })
                      }
                    />
                    <span>将{d.label}放入本次自述</span>
                  </label>
                  {value && (
                    <>
                      <label>
                        当前偏好 · {d.label}
                        <select
                          aria-label={d.label + "当前偏好"}
                          value={value.preference ?? "unknown"}
                          onChange={(e) =>
                            change((a) => ({
                              ...a,
                              domains: {
                                ...a.domains,
                                [d.key]: {
                                  ...value,
                                  preference:
                                    e.target.value === "unknown"
                                      ? null
                                      : Number(e.target.value),
                                },
                              },
                            }))
                          }
                        >
                          <option value="unknown">明确未知 / 尚未确定</option>
                          {[0, 1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {n} ·{" "}
                              {
                                [
                                  "无兴趣",
                                  "较少兴趣",
                                  "一般",
                                  "有兴趣",
                                  "很有兴趣",
                                ][n]
                              }
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        长期意愿 · {d.label}
                        <select
                          aria-label={d.label + "长期意愿"}
                          value={value.horizon ?? "unknown"}
                          onChange={(e) =>
                            change((a) => ({
                              ...a,
                              domains: {
                                ...a.domains,
                                [d.key]: {
                                  ...value,
                                  horizon:
                                    e.target.value === "unknown"
                                      ? null
                                      : (e.target.value as
                                          "try" | "sustain" | "decline"),
                                },
                              },
                            }))
                          }
                        >
                          <option value="unknown">明确未知 / 尚未确定</option>
                          {Object.entries(horizonLabels).map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                </fieldset>
              );
            })}
          </div>
          <section className="panel">
            <h2>愿意做什么，以及投入多久</h2>
            <p className="muted">
              活动可多选；v1采用目录中首个已选活动生成候选，其余保留。时间是每周总预算和单次上限，不代表实际耗时。
            </p>
            {state.catalog.activities.map((a) => (
              <label className="interests-check" key={a.key}>
                <input
                  type="checkbox"
                  aria-label={a.label}
                  checked={editor.answers.activities.includes(a.key)}
                  onChange={(e) =>
                    change((v) => ({
                      ...v,
                      activities: e.target.checked
                        ? [...v.activities, a.key]
                        : v.activities.filter((k) => k !== a.key),
                    }))
                  }
                />
                <span>{a.label}</span>
              </label>
            ))}
            <div className="interests-grid">
              {(["weeklyMinutes", "sessionMinutes"] as const).map((key) => (
                <label key={key}>
                  {key === "weeklyMinutes"
                    ? "每周愿意投入分钟"
                    : "单次可用分钟"}
                  <input
                    aria-label={
                      key === "weeklyMinutes"
                        ? "每周愿意投入分钟"
                        : "单次可用分钟"
                    }
                    type="number"
                    step="any"
                    min="0"
                    max={key === "weeklyMinutes" ? 10080 : 1440}
                    placeholder="留空表示未知，0表示不投入"
                    value={editor.answers[key] ?? ""}
                    onChange={(e) =>
                      change((a) => ({
                        ...a,
                        [key]:
                          e.target.value === "" ? null : Number(e.target.value),
                      }))
                    }
                  />
                </label>
              ))}
            </div>
            <label className="interests-check">
              <input
                type="checkbox"
                aria-label="自愿保存兴趣并生成探索候选"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                我自愿保存本次兴趣输入并生成本地探索候选，了解其用途与限制。
              </span>
            </label>
            <div className="interests-actions">
              <button className="primary" disabled={!consent || busy}>
                {busy ? "正在保存…" : "生成候选并保存草稿"}
              </button>
              <button
                className="secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditor(null);
                  setError("");
                  setConsent(false);
                }}
              >
                放弃未保存输入
              </button>
            </div>
          </section>
        </form>
      )}
      {state && (
        <div className="interests-layout">
          <section className="panel">
            <h2>我的私有兴趣档案</h2>
            <p>
              {state.currentId
                ? "有一份经本人确认的当前兴趣。"
                : "当前没有已确认兴趣；不自动恢复历史。"}
            </p>
            {!state.records.length && <p>尚未保存兴趣档案，可以直接跳过。</p>}
            {state.records.map((r) => (
              <button
                className={
                  "interests-record" + (selected === r.id ? " selected" : "")
                }
                key={r.id}
                onClick={() => {
                  setSelected(r.id);
                  setVersion(0);
                }}
                aria-label={"查看兴趣档案 " + r.id}
              >
                <strong>
                  {names[r.status]} · 修订{r.version}
                </strong>
                <span>{stamp(r.updatedAt)}</span>
                <small>{r.id}</small>
              </button>
            ))}
          </section>
          <section
            className="panel interests-detail"
            aria-label="兴趣候选与依据"
          >
            {!selected ? (
              <p>选择档案查看原始偏好、时间和候选依据。</p>
            ) : !detail ? (
              detailError ? (
                <div role="alert">
                  <p>所选档案读取失败：{detailError}</p>
                  <button
                    className="secondary"
                    onClick={() => setTick((n) => n + 1)}
                  >
                    重试读取所选档案
                  </button>
                </div>
              ) : (
                <p role="status">正在读取档案…</p>
              )
            ) : (
              shown && (
                <>
                  <h2>{names[detail.record.status]}</h2>
                  <label>
                    查看兴趣版本
                    <select
                      aria-label="查看兴趣版本"
                      value={version || shown.version}
                      onChange={(e) => setVersion(Number(e.target.value))}
                    >
                      {detail.versions.map((v) => (
                        <option key={v.version} value={v.version}>
                          修订{v.version} · {stamp(v.createdAt)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="muted">
                    展示修订{shown.version}；确认或撤回作用于最新修订
                    {detail.record.version}。生成于
                    {stamp(shown.result.generatedAt)} · {timezone} ·{" "}
                    {shown.result.methodVersion}
                  </p>
                  <p>{shown.result.limitations}</p>
                  <h3>本次兴趣线索</h3>
                  {!shown.result.tags.length ? (
                    <p>本次明确清空领域，不推断长期目标。</p>
                  ) : (
                    shown.result.tags.map((t) => (
                      <p key={t.domain}>
                        {t.label} · 当前偏好
                        {t.preference === null
                          ? "未知"
                          : t.preference + "/4"} ·{" "}
                        {t.horizon === null
                          ? "长期意愿未知"
                          : horizonLabels[t.horizon]}
                      </p>
                    ))
                  )}
                  <p className="interests-budget">
                    每周预算 {shown.answers.weeklyMinutes ?? "未知"} 分钟 ·
                    单次上限 {shown.answers.sessionMinutes ?? "未知"} 分钟 ·
                    未分配 {shown.result.remainingMinutes ?? "未知"} 分钟
                  </p>
                  <p>{shown.result.explanation}</p>
                  {shown.result.candidates.map((c) => (
                    <article className="interests-candidate" key={c.domain}>
                      <h3>
                        {c.title} <span>{c.minutes} 分钟</span>
                      </h3>
                      <p>{c.activity}</p>
                      <details>
                        <summary>为什么出现这条候选</summary>
                        <p>{c.basis}</p>
                        <p>
                          生成规则：当前偏好≥3、长期意愿非暂不考虑，有明确活动与至少5分钟时间；按偏好和目录顺序共用每周预算。
                        </p>
                      </details>
                      <p>{c.route}</p>
                      <p className="muted">{c.observe}</p>
                      <small>探索候选 · 未发布 · 未改主线</small>
                    </article>
                  ))}
                  <details>
                    <summary>查看完整原始输入与当时目录</summary>
                    <pre>
                      {JSON.stringify(
                        { answers: shown.answers, catalog: shown.catalog },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                  <p className="muted">
                    清空只建立空偏好的新版本，历史仍保留；撤回不会删除原始输入。当前模块不提供历史资料删除。
                  </p>
                  <div className="interests-actions">
                    <button
                      className="secondary"
                      disabled={busy || !!editor}
                      onClick={() => begin(shown.answers, detail.record.id)}
                    >
                      修改所选版本，另存新草稿
                    </button>
                    {(["confirm", "withdraw"] as const).map((kind) => (
                      <button
                        className={kind === "confirm" ? "primary" : "secondary"}
                        key={kind}
                        disabled={
                          busy ||
                          !!editor ||
                          (kind === "confirm"
                            ? detail.record.status !== "draft"
                            : detail.record.status === "withdrawn")
                        }
                        onClick={() => {
                          setError("");
                          setPending({
                            kind,
                            id: detail.record.id,
                            revision: state.revision,
                            key: crypto.randomUUID(),
                          });
                        }}
                      >
                        {kind === "confirm"
                          ? "确认最新版本为当前兴趣"
                          : "撤回本档案"}
                      </button>
                    ))}
                  </div>
                </>
              )
            )}
          </section>
        </div>
      )}
      {pending && (
        <ConfirmDialog
          title={pending.kind === "confirm" ? "确认当前兴趣" : "撤回兴趣档案"}
          confirmLabel={
            pending.kind === "confirm" ? "确认当前兴趣" : "确认撤回"
          }
          busy={busy}
          onConfirm={() => void act()}
          onCancel={() => {
            setPending(null);
            setError("");
          }}
        >
          {error && <p role="alert">{error}</p>}
          <p>
            {pending.kind === "confirm"
              ? "最新修订将替换当前兴趣；即使清空，也不自动恢复旧偏好。仅确认本次自述，不发布任务或改变主线。"
              : "撤回后本档案不再作为当前兴趣；历史保留，不自动恢复之前确认的档案。"}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
