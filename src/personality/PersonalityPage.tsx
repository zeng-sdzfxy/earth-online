import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import {
  personalityDimensions,
  personalityAnswerLabel,
} from "./questionnaire.ts";
import type {
  PersonalityAnswers,
  PersonalityState,
  PersonalityDetail,
  PersonalityOperation,
  PersonalityStatus,
} from "./contracts.ts";
import "./personality.css";
const statusNames: Record<PersonalityStatus, string> = {
  draft: "草稿",
  confirmed: "当前自述",
  superseded: "历史确认",
  withdrawn: "已撤回",
  deleted: "已删除",
};
export function PersonalityPage({ timezone }: { timezone: string }) {
  const [state, setState] = useState<PersonalityState | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<PersonalityDetail | null>(null),
    [detailError, setDetailError] = useState(""),
    [detailRefresh, setDetailRefresh] = useState(0),
    [version, setVersion] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [consent, setConsent] = useState(false);
  const [editor, setEditor] = useState<{
    id: string;
    answers: PersonalityAnswers;
    revision: number;
    requestKey: string;
  } | null>(null);
  const [pending, setPending] = useState<{
    kind: "confirm" | "withdraw" | "delete";
    id: string;
    revision: number;
    requestKey: string;
  } | null>(null);
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const next = await api<PersonalityState>("/personality");
    setState(next);
    setDetailRefresh((n) => n + 1);
    setSelected((id) => id ?? next.currentId);
    return next;
  }, []);
  useEffect(() => {
    void load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [load]);
  useEffect(() => {
    const current = ++sequence.current;
    setDetail(null);
    setDetailError("");
    setVersion(0);
    if (!selected) return;
    void api<PersonalityDetail>(`/personality/${encodeURIComponent(selected)}`)
      .then((value) => {
        if (sequence.current === current) setDetail(value);
      })
      .catch((e) => {
        if (sequence.current === current) setDetailError(e.message);
      });
    return () => {
      sequence.current++;
    };
  }, [selected, state?.revision, detailRefresh]);
  function begin(
    answers: PersonalityAnswers = {},
    id: string = crypto.randomUUID(),
  ) {
    if (!state) return;
    setError("");
    setConsent(false);
    setEditor({
      id,
      answers: { ...answers },
      revision: state.revision,
      requestKey: crypto.randomUUID(),
    });
  }
  function change(id: string, value: string) {
    setEditor((e) => {
      if (!e) return e;
      const answers = { ...e.answers };
      if (value === "") delete answers[id];
      else answers[id] = value === "unknown" ? null : Number(value);
      return { ...e, answers, requestKey: crypto.randomUUID() };
    });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editor || !consent || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/personality", {
        revision: editor.revision,
        requestKey: editor.requestKey,
        operation: {
          kind: "save",
          id: editor.id,
          consent: true,
          questionnaireVersion: 1,
          answers: editor.answers,
        },
      });
      await load();
      setSelected(editor.id);
      setEditor(null);
      setConsent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存未完成，请核对连接后重试");
    } finally {
      setBusy(false);
    }
  }
  function ask(kind: "confirm" | "withdraw" | "delete") {
    if (!state || !detail) return;
    setError("");
    setPending({
      kind,
      id: detail.record.id,
      revision: state.revision,
      requestKey: crypto.randomUUID(),
    });
  }
  async function act() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      const operation: PersonalityOperation =
        pending.kind === "delete"
          ? { kind: "delete", id: pending.id, confirmed: true }
          : { kind: pending.kind, id: pending.id };
      await api("/personality", {
        revision: pending.revision,
        requestKey: pending.requestKey,
        operation,
      });
      await load();
      setPending(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作未完成，请重新加载核对");
    } finally {
      setBusy(false);
    }
  }
  const shown =
    detail?.versions.find((v) => v.version === version) ??
    detail?.versions.at(-1);
  const enough = shown?.result.dimensions.some((d) => d.mean !== null) ?? false;
  const stamp = (at: string) =>
    new Date(at).toLocaleString("zh-CN", { hour12: false });
  return (
    <div className="personality-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PERSONAL REFLECTION / 自愿填写</div>
          <h1>从情境回答，查看自己的偏好。</h1>
          <p>
            描述只反映这一次的本人回答。可以跳过、修改、撤回或删除，不影响能力、职业、任务和奖励。
          </p>
        </div>
        <a className="secondary personality-skip" href="#growth">
          跳过，返回成长档案
        </a>
      </div>
      <section className="panel personality-intro">
        <h2>情境偏好自述 v1</h2>
        <p>
          {state?.questionnaire.source ??
            "本系统自编12题、4方面问卷，本地规则生成描述；未经过量表效度验证，仅供自我认识参考。"}
        </p>
        <p className="muted">
          不作诊断或固定人格标签。不会调用模型、读取其他资料，或用于职业分配。回答只在本人空间保存；未填不补零。
        </p>
        <div className="personality-actions">
          <button
            className="primary"
            disabled={!state || busy || !!editor}
            onClick={() => begin()}
          >
            开始自愿问卷 / 新建复测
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
            重新加载性格资料
          </button>
        </div>
      </section>
      {loading && <p role="status">正在读取本人性格资料…</p>}
      {error && !pending && (
        <div role="alert" className="personality-error">
          {error}
          {editor && (
            <>
              <p>输入仍保留。重新加载后请核对其他页面的修改，再保存。</p>
              <button
                className="secondary"
                onClick={() =>
                  void load()
                    .then((next) => {
                      setEditor(
                        (e) =>
                          e && {
                            ...e,
                            revision: next.revision,
                            requestKey: crypto.randomUUID(),
                          },
                      );
                      setError(
                        "已加载最新状态，保留当前输入；请核对后再保存。",
                      );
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
        <form className="personality-editor" onSubmit={save}>
          <section className="panel personality-notice">
            <h2>本人问卷草稿</h2>
            <p>{state.questionnaire.instruction}</p>
            <p className="muted">
              未填可以保留为草稿；至少一个方面有2条明确回答才能确认。编辑当前自述并保存会回到草稿，旧版保留。页面不自动保存，离开或刷新前请手动保存。
            </p>
          </section>
          <div className="personality-question-grid">
            {personalityDimensions.map((d) => (
              <fieldset className="panel personality-group" key={d.key}>
                <legend>{d.title}</legend>
                {state.questionnaire.questions
                  .filter((q) => q.dimension === d.key)
                  .map((q) => (
                    <label className="personality-question" key={q.id}>
                      <span>{q.text}</span>
                      <select
                        aria-label={q.text}
                        value={
                          editor.answers[q.id] === null
                            ? "unknown"
                            : (editor.answers[q.id] ?? "")
                        }
                        onChange={(e) => change(q.id, e.target.value)}
                      >
                        <option value="">未填写</option>
                        <option value="unknown">明确不了解 / 暂无法回答</option>
                        {[0, 1, 2, 3, 4].map((value) => (
                          <option value={value} key={value}>
                            {personalityAnswerLabel(value, q.left, q.right)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
              </fieldset>
            ))}
          </div>
          <section className="panel personality-notice">
            <label className="personality-consent">
              <input
                aria-label="自愿保存本次问卷并生成本地描述"
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                我自愿保存本次问卷并生成本地描述，已了解其用途与限制。
              </span>
            </label>
            <div className="personality-actions">
              <button
                className="secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditor(null);
                  setConsent(false);
                  setError("");
                }}
              >
                放弃未保存输入
              </button>
              <button className="primary" disabled={busy || !consent}>
                {busy ? "正在保存…" : "生成描述并保存草稿"}
              </button>
            </div>
          </section>
        </form>
      )}
      {state && (
        <div className="personality-layout">
          <section className="panel personality-history">
            <h2>我的私有档案</h2>
            <p className="muted">
              {state.currentId
                ? "有一份经本人确认的当前自述；确认不触发其他业务用途。"
                : "当前没有已确认自述；不从旧描述自动恢复。"}
            </p>
            {!state.records.length ? (
              <p className="personality-empty">
                尚未保存性格问卷。可以自愿开始，也可以直接跳过。
              </p>
            ) : (
              state.records.map((r) => (
                <button
                  key={r.id}
                  className={`personality-record${r.id === selected ? " selected" : ""}`}
                  aria-label={`查看性格档案 ${r.id}`}
                  onClick={() => {
                    setSelected(r.id);
                    setVersion(0);
                    setError("");
                  }}
                >
                  <strong>
                    {statusNames[r.status]} · 问卷v{r.questionnaireVersion} /
                    修订{r.version}
                  </strong>
                  <span>建立：{stamp(r.createdAt)}</span>
                  <small>{r.id}</small>
                </button>
              ))
            )}
          </section>
          <section
            className="panel personality-detail"
            aria-label="性格描述与依据"
          >
            {!selected ? (
              <p className="personality-empty">
                选择一份档案查看来源、回答和描述；所有结果由本人决定是否确认。
              </p>
            ) : !detail ? (
              detailError ? (
                <div role="alert">
                  <p>所选档案读取失败：{detailError}</p>
                  <button
                    className="secondary"
                    onClick={() => setDetailRefresh((n) => n + 1)}
                  >
                    重试读取所选档案
                  </button>
                </div>
              ) : (
                <p role="status">正在读取所选档案…</p>
              )
            ) : (
              <>
                <div className="panel-heading">
                  <h2>{statusNames[detail.record.status]}</h2>
                  <span className="tag">私有 · 自我认识参考</span>
                </div>
                <p className="personality-id">
                  档案ID：{detail.record.id}
                  <br />
                  状态更新时间：{stamp(detail.record.updatedAt)} · {timezone}
                </p>
                {detail.record.status === "deleted" ? (
                  <p>
                    此档案的全部答案与结果版本已清除，仅保留最少ID、时间和删除状态。旧备份或此前另行导出的副本不随当前库自动擦除。
                  </p>
                ) : (
                  shown && (
                    <>
                      <label>
                        查看问卷版本
                        <select
                          aria-label="查看问卷版本"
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
                        以下展示修订{shown.version}
                        ；状态操作作用于本档案最新修订{detail.record.version}
                        。保存时间不是客观测量时间。
                      </p>
                      <p>{shown.result.source}</p>
                      <p className="personality-limit">
                        {shown.result.limitations}
                      </p>
                      <div className="personality-results">
                        {shown.result.dimensions.map((d) => (
                          <article className="personality-result" key={d.key}>
                            <h3>{d.title}</h3>
                            <p>{d.description}</p>
                            <small>
                              明确回答 {d.known}/3 · 明确未知 {d.unknown} · 未填{" "}
                              {d.missing}
                            </small>
                            <details>
                              <summary>查看本方面的逐题依据与规则</summary>
                              <p className="muted">
                                至少2条明确回答才生成描述；0–4均值低于1.5偏左、高于2.5偏右，其余居中；最大最小回答差≥3时优先保留情境差异。不计算总体人格分。
                              </p>
                              {d.mean !== null && (
                                <p>
                                  本方面原始选项均值：{d.mean.toFixed(2)}
                                  （0–4选项位置，不是能力或人格优劣分）
                                </p>
                              )}
                              <ul>
                                {d.basis.map((b) => (
                                  <li key={b.questionId}>
                                    {b.text}
                                    <br />
                                    <strong>{b.label}</strong> · 原始选项值
                                    {b.value}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          </article>
                        ))}
                      </div>
                      <details className="personality-original">
                        <summary>查看本版完整原始回答（含未知与未填）</summary>
                        <p>{shown.questionnaire.instruction}</p>
                        {shown.questionnaire.questions.map((q) => (
                          <p key={q.id}>
                            {q.text}
                            <br />
                            <strong>
                              {shown.answers[q.id] === null
                                ? "明确不了解 / 暂无法回答"
                                : shown.answers[q.id] === undefined
                                  ? "未填写"
                                  : personalityAnswerLabel(
                                      shown.answers[q.id] as number,
                                      q.left,
                                      q.right,
                                    )}
                            </strong>
                          </p>
                        ))}
                      </details>
                      <div className="personality-actions">
                        <button
                          className="secondary"
                          disabled={busy || !!editor}
                          onClick={() => begin(shown.answers, detail.record.id)}
                        >
                          修改所选版本，另存新草稿
                        </button>
                        {detail.record.status === "draft" && (
                          <button
                            className="primary"
                            disabled={
                              busy ||
                              !!editor ||
                              !enough ||
                              shown.version !== detail.record.version
                            }
                            onClick={() => ask("confirm")}
                          >
                            确认最新描述为当前自述
                          </button>
                        )}
                        {detail.record.status !== "withdrawn" && (
                          <button
                            className="secondary"
                            disabled={busy || !!editor}
                            onClick={() => ask("withdraw")}
                          >
                            撤回本档案
                          </button>
                        )}
                        <button
                          className="danger-button"
                          disabled={busy || !!editor}
                          onClick={() => ask("delete")}
                        >
                          删除本档案全部性格资料
                        </button>
                      </div>
                      {detail.record.status === "draft" && !enough && (
                        <p className="muted">
                          本次信息不足，可继续补充，也可以保留草稿、撤回或删除。
                        </p>
                      )}
                    </>
                  )
                )}
              </>
            )}
          </section>
        </div>
      )}
      {pending && (
        <ConfirmDialog
          title={
            pending.kind === "delete"
              ? "删除这份性格资料？"
              : pending.kind === "withdraw"
                ? "撤回这份性格自述？"
                : "确认这份描述为当前自述？"
          }
          confirmLabel={
            pending.kind === "delete"
              ? "确认删除本档案"
              : pending.kind === "withdraw"
                ? "确认撤回"
                : "确认当前自述"
          }
          busy={busy}
          onCancel={() => {
            if (!busy) {
              setPending(null);
              setError("");
            }
          }}
          onConfirm={() => void act()}
        >
          <p className="personality-id">档案：{pending.id}</p>
          <p>
            {pending.kind === "delete"
              ? "会清除本档案所有版本的原始回答和描述，不能从当前库恢复。其他系统记录不受影响；旧备份和此前另行导出副本仍可能保留。"
              : pending.kind === "withdraw"
                ? "撤回后不作为当前自述，私有问卷历史仍可查看；不会自动启用更早确认。若需清除内容，请另行选择删除。"
                : "会替换此前当前自述，旧确认留作历史。描述只供本人参考，不用于任务、奖励、职业分配或AI输入。"}
          </p>
          {error && <p role="alert">{error}。请取消并重新加载核对。</p>}
        </ConfirmDialog>
      )}
    </div>
  );
}
