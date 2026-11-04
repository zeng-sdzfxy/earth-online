import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import type { CareerDefinition } from "./contracts.ts";
import {
  directionInterests,
  directionActivities,
  type DirectionInput,
  type DirectionState,
  type DirectionDecision,
} from "./recommendation-contracts.ts";
import "./directions.css";
const initial = (): DirectionInput => ({
  interests: [],
  activities: [],
  targetKeys: [],
  weeklyMinutes: null,
  constraints: "",
  useSkills: false,
});
const decisions: Record<DirectionDecision, string> = {
  unreviewed: "未决定",
  saved: "保留供比较",
  rejected: "已拒绝",
};
export function DirectionPanel({
  routes,
  skillStamp,
  dateTime,
  onChanged,
}: {
  routes?: Pick<CareerDefinition, "key" | "name">[];
  skillStamp: string;
  dateTime: (at: string) => string;
  onChanged: () => void;
}) {
  const [state, setState] = useState<DirectionState | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(false),
    [draft, setDraft] = useState<DirectionInput>(initial),
    [consent, setConsent] = useState(false),
    [draftRevision, setDraftRevision] = useState(0);
  const [pending, setPending] = useState<{
    key: string;
    decision: DirectionDecision;
    reason: string;
    revision: number;
    requestKey: string;
    reportId: string;
  } | null>(null);
  const seq = useRef(0),
    retry = useRef<{ fingerprint: string; key: string } | null>(null),
    selected = useRef<number | undefined>(undefined);
  const load = useCallback(async (viewRevision?: number) => {
    const n = ++seq.current;
    const value = await api<DirectionState>(
      "/directions" + (viewRevision === undefined ? "" : "/" + viewRevision),
    );
    if (n === seq.current) {
      setState(value);
      selected.current = viewRevision;
    }
    return value;
  }, []);
  useEffect(() => {
    void load(selected.current).catch((e) => setError(e.message));
  }, [load, skillStamp]);
  useEffect(() => {
    const refresh = () => {
      if (!busy) void load(selected.current).catch((e) => setError(e.message));
    };
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
    };
  }, [busy, load]);
  function begin() {
    if (!state) return;
    setDraft({
      ...structuredClone(state.report?.input ?? initial()),
      useSkills: false,
    });
    setDraftRevision(state.revision);
    setConsent(false);
    setError("");
    setEditing(true);
    retry.current = null;
  }
  function toggle(
    field: "interests" | "activities" | "targetKeys",
    key: string,
    checked: boolean,
  ) {
    setDraft((s) => ({
      ...s,
      [field]: checked ? [...s[field], key] : s[field].filter((k) => k !== key),
    }));
  }
  async function generate(event: FormEvent) {
    event.preventDefault();
    if (busy || !consent) return;
    setBusy(true);
    setError("");
    const fingerprint = JSON.stringify({
      revision: draftRevision,
      input: draft,
    });
    if (retry.current?.fingerprint !== fingerprint)
      retry.current = { fingerprint, key: crypto.randomUUID() };
    try {
      await api("/directions", {
        revision: draftRevision,
        requestKey: retry.current.key,
        consent: true,
        input: draft,
      });
      await load();
      setEditing(false);
      setConsent(false);
      retry.current = null;
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function decide() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/directions/decision", {
        revision: pending.revision,
        requestKey: pending.requestKey,
        reportId: pending.reportId,
        candidateKey: pending.key,
        decision: pending.decision,
        reason: pending.reason,
      });
      await load();
      setPending(null);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "决定保存失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  const report = state?.report,
    historical = state?.viewRevision !== null;
  return (
    <div className="directions-panel">
      <section className="panel">
        <div className="eyebrow">DIRECTION COMPARISON / 本人决定</div>
        <h2>把感兴趣的方向，放在证据旁边比较。</h2>
        <p>
          只根据本次自愿输入形成方向建议。可以拒绝、保留或跳过；不会自动改变职业关注、主线或任务。
        </p>
        <p className="muted">
          本系统自编探索关联，不是适配排名、能力认证或就业保证。不读取性格、聊天、记忆和旧兴趣，不调用模型。技能自评仅在本次另行勾选后使用。
        </p>
        <details>
          <summary>查看推荐关联规则与限制</summary>
          <p>
            程序员：技术制作＋了解或动手；工程师：技术/自然＋动手；教师：阅读/交流＋表达或协作；医生：本人明确医学健康＋了解。自定义路线只在本人点名后出现。未覆盖所有行业，无依据允许不推荐。
          </p>
          <p>
            按目录顺序共用每周预算，每条5–20分钟；未分配时长不表示不适合。条件、资格与现实约束均需另行核实。
          </p>
        </details>
        <div className="directions-actions">
          <button
            className="primary"
            disabled={!state || busy || editing}
            onClick={begin}
          >
            自愿生成 / 修订方向建议
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void load(selected.current)
                .then(() => setError(""))
                .catch((e) => setError(e.message))
            }
          >
            重新加载方向建议
          </button>
          <a href="#goals">跳过，先建自己的目标 →</a>
        </div>
      </section>
      {error && !pending && (
        <div role="alert" className="directions-error">
          {error}
          {editing && (
            <>
              <p>本次输入仍保留；请核对最新职业资料后再生成。</p>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void load()
                    .then((s) => {
                      setDraftRevision(s.revision);
                      setError("已加载最新状态，保留输入；请核对后重试。");
                      retry.current = null;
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
      {!state && !error && <p role="status">正在读取方向建议…</p>}
      {editing && (
        <form className="panel directions-editor" onSubmit={generate}>
          <h2>本次探索输入</h2>
          <p>
            没有默认兴趣和授权。填写的约束原样保留，本地规则不会自动验证它们是否满足。修订会生成新报告，旧报告不重算。
          </p>
          <div className="directions-grid">
            <fieldset>
              <legend>我想探索的领域</legend>
              {directionInterests.map((i) => (
                <label className="directions-check" key={i.key}>
                  <input
                    type="checkbox"
                    aria-label={i.label}
                    checked={draft.interests.includes(i.key)}
                    onChange={(e) =>
                      toggle("interests", i.key, e.target.checked)
                    }
                  />
                  <span>{i.label}</span>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>我愿意做的活动</legend>
              {directionActivities.map((a) => (
                <label className="directions-check" key={a.key}>
                  <input
                    type="checkbox"
                    aria-label={a.label}
                    checked={draft.activities.includes(a.key)}
                    onChange={(e) =>
                      toggle("activities", a.key, e.target.checked)
                    }
                  />
                  <span>{a.label}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <fieldset>
            <legend>也可明确点名方向（可不选）</legend>
            <p className="muted">
              点名表示希望比较，不表示具备能力；自定义方向不按名称猜兴趣。
            </p>
            <div className="directions-grid">
              {(routes ?? state?.routes ?? []).map((r) => (
                <label className="directions-check" key={r.key}>
                  <input
                    type="checkbox"
                    aria-label={"点名" + r.name}
                    checked={draft.targetKeys.includes(r.key)}
                    onChange={(e) =>
                      toggle("targetKeys", r.key, e.target.checked)
                    }
                  />
                  <span>{r.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            每周愿意探索分钟
            <input
              aria-label="每周愿意探索分钟"
              type="number"
              min="0"
              max="10080"
              step="any"
              placeholder="留空未知，0表示本次不投入"
              value={draft.weeklyMinutes ?? ""}
              onChange={(e) =>
                setDraft((s) => ({
                  ...s,
                  weeklyMinutes:
                    e.target.value === "" ? null : Number(e.target.value),
                }))
              }
            />
          </label>
          <label>
            我的现实约束
            <textarea
              aria-label="我的现实约束"
              maxLength={1000}
              value={draft.constraints}
              onChange={(e) =>
                setDraft((s) => ({ ...s, constraints: e.target.value }))
              }
              placeholder="例如可用设备、学习背景、费用、照顾家人的安排"
            />
          </label>
          <label className="directions-check">
            <input
              type="checkbox"
              aria-label="仅本次使用已关联技能自评"
              checked={draft.useSkills}
              onChange={(e) =>
                setDraft((s) => ({ ...s, useSkills: e.target.checked }))
              }
            />
            <span>
              仅本次使用职业要求明确关联的技能自评；不推断未关联技能。
            </span>
          </label>
          <label className="directions-check">
            <input
              type="checkbox"
              aria-label="自愿保存本次输入与方向建议"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>我自愿保存本次输入与方向建议，知道它仅供探索比较。</span>
          </label>
          <div className="directions-actions">
            <button className="primary" disabled={!consent || busy}>
              {busy ? "正在保存…" : "生成并保存方向建议"}
            </button>
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setConsent(false);
                setError("");
              }}
            >
              放弃未保存输入
            </button>
          </div>
        </form>
      )}
      {state && (
        <section className="panel directions-result">
          <h2>建议与决定记录</h2>
          <label>
            查看建议历史
            <select
              aria-label="查看建议历史"
              disabled={busy}
              value={state.viewRevision ?? "current"}
              onChange={(e) =>
                void load(
                  e.target.value === "current"
                    ? undefined
                    : Number(e.target.value),
                )
                  .then(() => setError(""))
                  .catch((e) => setError(e.message))
              }
            >
              <option value="current">当前最新建议</option>
              {state.history.map((h) => (
                <option key={h.revision} value={h.revision}>
                  职业版本{h.revision} ·{" "}
                  {h.kind === "generate" ? "生成" : "决定"} ·{" "}
                  {dateTime(h.createdAt)}
                </option>
              ))}
            </select>
          </label>
          {!report ? (
            <p>尚未生成方向建议。未做分析不显示检测结果，可以直接跳过。</p>
          ) : (
            <>
              <p className="muted">
                生成于 {dateTime(report.generatedAt)} · {report.methodVersion} ·
                报告ID {report.id}
              </p>
              {historical && (
                <p className="directions-warning">
                  正在查看历史快照，仅供复查。切回当前最新建议后才能记录决定。
                </p>
              )}
              {state.stale && (
                <p className="directions-warning">
                  证据已变化：{state.staleReasons.join("；")}
                  。下方保留当时依据，请主动修订，不自动重算或改职业。
                </p>
              )}
              <p>{report.source}</p>
              <p>{report.limitations}</p>
              <p className="directions-budget">
                每周探索预算：{report.input.weeklyMinutes ?? "未知"} 分钟 ·
                未分配：{report.remainingMinutes ?? "未知"} 分钟
              </p>
              <p>{report.explanation}</p>
              {report.candidates.map((c) => (
                <article className="direction-candidate" key={c.key}>
                  <div className="panel-heading">
                    <h3>{c.name}</h3>
                    <span className="tag">{decisions[c.decision]}</span>
                  </div>
                  <p>{c.basis.join(" ")}</p>
                  <div className="directions-evidence">
                    <div>
                      <h4>技能自评中的已有依据</h4>
                      {c.met.length ? (
                        c.met.map((v, i) => <p key={i}>{v}</p>)
                      ) : (
                        <p>没有足够的已达学习要求自评证据，不断言现实优势。</p>
                      )}
                    </div>
                    <div>
                      <h4>待补充的学习参考</h4>
                      {c.gaps.length ? (
                        c.gaps.map((v, i) => <p key={i}>{v}</p>)
                      ) : (
                        <p>未记录明确差距；这不表示已满足全部条件。</p>
                      )}
                    </div>
                    <div>
                      <h4>未知与待核实</h4>
                      {[...c.unknown, ...c.questions].map((v, i) => (
                        <p key={i}>{v}</p>
                      ))}
                    </div>
                  </div>
                  <p className="direction-exploration">
                    {c.minutes === null
                      ? "暂不安排探索时间：先核对时间与资源。"
                      : `一次 ${c.minutes} 分钟的小验证：${c.exploration}`}
                  </p>
                  <p className="muted">
                    尝试后记录是否愿意继续、实际成本与限制，再决定下一步。以上学习参考不是胜任结论。
                  </p>
                  {c.decidedAt && (
                    <p>
                      本人决定：{decisions[c.decision]} ·{" "}
                      {dateTime(c.decidedAt)}
                      <br />
                      原因：{c.reason || "未填写"}
                    </p>
                  )}
                  <div className="directions-actions">
                    {(["saved", "rejected", "unreviewed"] as const).map((d) => (
                      <button
                        className="secondary"
                        key={d}
                        disabled={
                          busy || editing || historical || c.decision === d
                        }
                        onClick={() => {
                          setError("");
                          setPending({
                            key: c.key,
                            decision: d,
                            reason: "",
                            revision: state.revision,
                            requestKey: crypto.randomUUID(),
                            reportId: report.id,
                          });
                        }}
                      >
                        {d === "saved"
                          ? "保留供比较"
                          : d === "rejected"
                            ? "拒绝这条建议"
                            : "恢复未决定"}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
              <details>
                <summary>查看本次完整输入、路线与技能来源快照</summary>
                <pre>
                  {JSON.stringify(
                    { input: report.input, snapshot: report.snapshot },
                    null,
                    2,
                  )}
                </pre>
              </details>
              <p className="muted">
                决定仅保存在这份建议中，不改变普通职业关注或隐藏职业方向。旧报告及原始输入仍保留；本轮不提供历史删除。
              </p>
            </>
          )}
        </section>
      )}
      {pending && (
        <ConfirmDialog
          title="记录本人决定"
          confirmLabel="确认保存决定"
          busy={busy}
          onCancel={() => {
            setPending(null);
            setError("");
          }}
          onConfirm={() => void decide()}
        >
          {error && <p role="alert">{error}</p>}
          <p>
            将此建议标为「{decisions[pending.decision]}
            」。这不会改变职业关注、主线、技能或任务。
          </p>
          <label>
            决定原因（可不填）
            <textarea
              aria-label="决定原因"
              maxLength={500}
              disabled={busy}
              value={pending.reason}
              onChange={(e) =>
                setPending(
                  (s) =>
                    s && {
                      ...s,
                      reason: e.target.value,
                      requestKey: crypto.randomUUID(),
                    },
                )
              }
            />
          </label>
        </ConfirmDialog>
      )}
    </div>
  );
}
