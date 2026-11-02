import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Compass, History } from "lucide-react";
import { api } from "../api.ts";
import { Modal, Progress } from "../ui/components.tsx";
import type {
  HiddenState,
  HiddenBindings,
  HiddenHistory,
} from "./hidden-contracts.ts";
type Preferences = {
  bindings: HiddenBindings;
  rejectedKeys: string[];
  activeKey: string | null;
};
type BindingEditor = Preferences & { careerKey: string; revision: number };
export function HiddenCareersPanel({
  skillStamp,
  dateTime,
}: {
  skillStamp: string;
  dateTime: (date: string) => string;
}) {
  const [state, setState] = useState<HiddenState | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [editor, setEditor] = useState<BindingEditor | null>(null),
    [history, setHistory] = useState<HiddenHistory | null>(null);
  const busyRef = useRef(false),
    request = useRef<{ json: string; key: string } | null>(null);
  const load = useCallback(async () => {
    const data = await api<HiddenState>("/hidden-careers");
    setState(data);
    return data;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load, skillStamp]);
  useEffect(() => {
    const refresh = () => {
      if (!busyRef.current) void load().catch((e) => setError(e.message));
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);
  async function call(
    operation: "check" | "preferences",
    payload: { revision: number } & Partial<Preferences>,
  ) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const json = JSON.stringify({ operation, ...payload });
    if (request.current?.json !== json)
      request.current = { json, key: crypto.randomUUID() };
    try {
      const result = await api<{ revision: number; discoveredKeys?: string[] }>(
        `/hidden-careers/${operation}`,
        { ...payload, requestKey: request.current.key },
      );
      await load();
      setNotice(
        operation === "check"
          ? result.discoveredKeys?.length
            ? `本次记录 ${result.discoveredKeys.length} 个首次发现。选择是否探索由你决定。`
            : "本次没有新的首次发现。既有证据和拒绝状态保持。"
          : "探索偏好已保存。",
      );
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function preferences(patch: Partial<Preferences>) {
    if (!state) return;
    return call("preferences", {
      revision: state.revision,
      bindings: state.bindings,
      rejectedKeys: state.rejectedKeys,
      activeKey: state.activeKey,
      ...patch,
    });
  }
  function open(careerKey: string) {
    if (!state) return;
    setError("");
    request.current = null;
    setEditor({
      careerKey,
      revision: state.revision,
      bindings: structuredClone(state.bindings),
      rejectedKeys: [...state.rejectedKeys],
      activeKey: state.activeKey,
    });
  }
  function close() {
    if (!busy) {
      setEditor(null);
      setError("");
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const { careerKey, ...payload } = editor;
    if (await call("preferences", payload)) setEditor(null);
  }
  async function showHistory() {
    setError("");
    try {
      setHistory(await api<HiddenHistory>("/hidden-careers/history"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!state)
    return (
      <section className="panel hidden-intro">
        <h2>隐藏职业探索</h2>
        <p>{error || "正在读取全部探索线索…"}</p>
        {error && (
          <button
            className="secondary"
            onClick={() =>
              void load()
                .then(() => setError(""))
                .catch((e) => setError(e.message))
            }
          >
            重新加载
          </button>
        )}
      </section>
    );
  const selected = state.items.find((item) => item.active),
    editing = state.items.find((item) => item.key === editor?.careerKey);
  return (
    <section className="hidden-exploration" aria-label="隐藏职业探索">
      <div className="panel hidden-intro">
        <h2>
          <Compass size={18} />
          隐藏职业探索
        </h2>
        <p>{state.notice}</p>
        <p className="hidden-current">
          当前探索：{selected?.name ?? "尚未选择"}
          {selected && !selected.eligible
            ? " · 当前条件已变化，首次证据与选择保留"
            : ""}
        </p>
        <p className="form-hint">
          这里只读技能自评，不读取任务正文、聊天或记忆；不会改变普通职业、技能等级、主线或奖励。
        </p>
        <div className="hidden-toolbar">
          <button
            className="primary"
            onClick={() => void call("check", { revision: state.revision })}
            disabled={busy}
          >
            检查并记录发现
          </button>
          <button
            className="secondary"
            onClick={() => void showHistory()}
            disabled={busy}
          >
            <History size={16} />
            隐藏探索历史
          </button>
          <span>记录 v{state.revision}</span>
        </div>
      </div>
      {notice && (
        <p role="status" className="hidden-notice">
          {notice}
        </p>
      )}
      {error && !editor && (
        <div className="form-error" role="alert">
          {error}
          <button
            className="secondary"
            onClick={() =>
              void load()
                .then(() => setError(""))
                .catch((e) => setError(e.message))
            }
          >
            重新加载
          </button>
        </div>
      )}
      <div className="hidden-grid">
        {state.items.map((item) => (
          <article
            className={`panel hidden-career-card ${item.active ? "hidden-active" : ""}`}
            key={item.key}
          >
            <span className="eyebrow">
              固定探索规则 v{item.ruleVersion} ·{" "}
              {item.rejected
                ? "已拒绝"
                : item.discovery
                  ? "已记录首次发现"
                  : item.eligible
                    ? "条件满足，尚未记录"
                    : "线索待积累"}
            </span>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <strong>
              当前线索满足 {item.requirements.filter((req) => req.met).length} /{" "}
              {item.requirements.length} 项
            </strong>
            <Progress
              label={`${item.name}当前线索进度`}
              value={
                (item.requirements.filter((req) => req.met).length /
                  item.requirements.length) *
                100
              }
            />
            <ul className="hidden-requirements">
              {item.requirements.map((req) => (
                <li key={req.key}>
                  <strong>
                    {req.name} · 需要自评 ≥ {req.targetLevel}
                  </strong>
                  <span>
                    {req.skillName
                      ? `${req.skillName}（${req.skillKey}） · 当前 ${req.actualLevel}/5`
                      : "待明确关联技能"}
                  </span>
                  <small>{req.met ? "当前满足" : "当前未满足"}</small>
                </li>
              ))}
            </ul>
            <button
              className="secondary"
              aria-label={`关联隐藏技能：${item.name}`}
              onClick={() => open(item.key)}
              disabled={busy}
            >
              调整技能关联
            </button>
            {item.discovery ? (
              <details className="hidden-evidence">
                <summary>首次发现证据</summary>
                <p>
                  记录于 {dateTime(item.discovery.discoveredAt)} · 规则 v
                  {item.discovery.evidence.ruleVersion} · 技能配置 v
                  {item.discovery.evidence.skillTreeRevision}
                </p>
                <p>
                  来源：个人技能自评。以下为首次冻结记录，后续等级与关联变化不覆盖。
                </p>
                <ul>
                  {item.discovery.evidence.requirements.map((req) => (
                    <li key={req.key}>
                      {req.name} → {req.skillName}（{req.skillKey}）：自评{" "}
                      {req.actualLevel}/5，要求 ≥ {req.targetLevel}
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <p className="form-hint">
                尚无首次证据。条件满足后，可主动检查并记录；不自动分配职业。
              </p>
            )}
            {item.discovery && !item.eligible && (
              <p className="form-hint">
                当前条件已变化，历史发现仍保留。重新开始或切换到此方向需先满足当前条件。
              </p>
            )}
            {item.rejected && (
              <p className="form-hint">
                已拒绝，不因重新检查自动恢复；你可以主动恢复这个方向。
              </p>
            )}
            <div className="hidden-actions">
              <button
                className={item.active ? "secondary" : "primary"}
                aria-label={`${item.active ? "停止探索" : "探索方向"}：${item.name}`}
                disabled={
                  busy ||
                  (!item.active &&
                    (!item.discovery || item.rejected || !item.eligible))
                }
                onClick={() =>
                  void preferences({ activeKey: item.active ? null : item.key })
                }
              >
                {item.active
                  ? "停止探索"
                  : selected
                    ? "切换到此方向"
                    : "选择探索"}
              </button>
              <button
                className="secondary"
                aria-label={`${item.rejected ? "恢复方向" : "拒绝方向"}：${item.name}`}
                disabled={busy || !item.discovery}
                onClick={() =>
                  void preferences({
                    rejectedKeys: item.rejected
                      ? state.rejectedKeys.filter((key) => key !== item.key)
                      : [...state.rejectedKeys, item.key],
                  })
                }
              >
                {item.rejected ? "主动恢复" : "拒绝此方向"}
              </button>
            </div>
          </article>
        ))}
      </div>
      {editor && editing && (
        <Modal title={`关联线索：${editing.name}`} onClose={close}>
          <form
            className="hidden-binding-editor"
            onSubmit={(event) => void submit(event)}
          >
            <p>
              只修改明确关联的技能，不改变规则阈值或技能等级。首次发现证据保持原样。
            </p>
            {editing.requirements.map((req, index) => (
              <label key={req.key}>
                {req.name} · 需要自评 ≥ {req.targetLevel}
                <select
                  aria-label={`隐藏关联技能 ${index + 1}`}
                  value={editor.bindings[editor.careerKey][req.key] ?? ""}
                  disabled={busy}
                  onChange={(event) =>
                    setEditor(
                      (old) =>
                        old && {
                          ...old,
                          bindings: {
                            ...old.bindings,
                            [old.careerKey]: {
                              ...old.bindings[old.careerKey],
                              [req.key]: event.target.value || null,
                            },
                          },
                        },
                    )
                  }
                >
                  <option value="">暂不关联</option>
                  {state.skills.map((skill) => (
                    <option key={skill.key} value={skill.key}>
                      {skill.name}（自评 {skill.level}/5）
                    </option>
                  ))}
                </select>
              </label>
            ))}
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                className="secondary"
                type="button"
                onClick={close}
                disabled={busy}
              >
                取消
              </button>
              <button className="primary" disabled={busy}>
                保存隐藏关联
              </button>
            </div>
          </form>
        </Modal>
      )}
      {history && (
        <Modal title="隐藏探索历史" onClose={() => setHistory(null)}>
          <p>
            检查与偏好都有记录；首次发现按方向和规则版本唯一保存，不随拒绝或等级变化删除。
          </p>
          {history.versions.length ? (
            history.versions.map((version) => (
              <details className="hidden-version" key={version.revision}>
                <summary>
                  v{version.revision} ·{" "}
                  {version.operation === "check" ? "检查线索" : "调整探索偏好"}{" "}
                  · {dateTime(version.createdAt)}
                </summary>
                <p>
                  本次新发现：
                  {version.discoveredKeys
                    .map(
                      (key) =>
                        state.items.find((item) => item.key === key)?.name ??
                        key,
                    )
                    .join("、") || "无"}
                </p>
                <p>
                  当时探索：
                  {state.items.find((item) => item.key === version.activeKey)
                    ?.name ?? "未选择"}
                </p>
                <p>
                  当时拒绝：
                  {version.rejectedKeys
                    .map(
                      (key) =>
                        state.items.find((item) => item.key === key)?.name ??
                        key,
                    )
                    .join("、") || "无"}
                </p>
              </details>
            ))
          ) : (
            <p>还没有检查或偏好记录。全部线索仍可直接查看。</p>
          )}
          <p>首次发现证据共 {history.discoveries.length} 条</p>
        </Modal>
      )}
    </section>
  );
}
