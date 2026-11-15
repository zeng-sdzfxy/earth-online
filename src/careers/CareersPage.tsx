import { DirectionPanel } from "./DirectionPanel.tsx";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Plus, History, BriefcaseBusiness } from "lucide-react";
import { HiddenCareersPanel } from "./HiddenCareersPanel.tsx";
import { api } from "../api.ts";
import { Modal, Progress } from "../ui/components.tsx";
import type { PageProps } from "../pages/contracts.ts";
import type {
  CareerDefinition,
  CareersState,
  CareerVersion,
} from "./contracts.ts";
type Editor = {
  definition: CareerDefinition;
  originalKey: string | null;
  routes: CareerDefinition[];
  activeKeys: string[];
  revision: number;
};
export function CareersPage({ data, sectionTitle, dateTime }: PageProps) {
  const [tab, setTab] = useState<"ordinary" | "hidden" | "directions">(
    "ordinary",
  );
  const [state, setState] = useState<CareersState | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [editor, setEditor] = useState<Editor | null>(null),
    [history, setHistory] = useState<CareerVersion[] | null>(null);
  const request = useRef<{ json: string; key: string } | null>(null),
    busyRef = useRef(false);
  const load = useCallback(async () => {
    const next = await api<CareersState>("/careers");
    setState(next);
    return next;
  }, []);
  const skillStamp = data.skills
    .map((s) => `${s.key}:${s.name}:${s.level}`)
    .join("|");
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
  async function save(
    routes: CareerDefinition[],
    activeKeys: string[],
    revision: number,
  ) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const payload = { routes, activeKeys, revision },
      json = JSON.stringify(payload);
    if (request.current?.json !== json)
      request.current = { json, key: crypto.randomUUID() };
    try {
      await api("/careers", { ...payload, requestKey: request.current.key });
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function open(definition?: CareerDefinition) {
    if (!state) return;
    setError("");
    request.current = null;
    setEditor({
      definition: definition
        ? structuredClone(definition)
        : {
            key: `custom_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`,
            origin: "custom",
            templateVersion: 1,
            name: "",
            description: "",
            conditions: "按自己的兴趣与可用时间探索",
            explorations: [""],
            requirements: [
              { key: "foundation", name: "基础学习", level: 1, skillKey: null },
            ],
          },
      originalKey: definition?.key ?? null,
      routes: state.routes.map((r) => structuredClone(r.definition)),
      activeKeys: [...state.activeKeys],
      revision: state.revision,
    });
  }
  function change(patch: Partial<CareerDefinition>) {
    setEditor(
      (old) => old && { ...old, definition: { ...old.definition, ...patch } },
    );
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
    const definition = {
      ...editor.definition,
      explorations: editor.definition.explorations
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const routes = editor.originalKey
      ? editor.routes.map((r) =>
          r.key === editor.originalKey ? definition : r,
        )
      : [...editor.routes, definition];
    if (await save(routes, editor.activeKeys, editor.revision)) setEditor(null);
  }
  async function showHistory() {
    setError("");
    try {
      setHistory(await api<CareerVersion[]>("/careers/history"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!state)
    return (
      <section className="panel career-loading">
        <h1>职业路线</h1>
        <p>{error || "正在读取探索方向…"}</p>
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
  const custom = editor?.definition.origin === "custom";
  return (
    <>
      {sectionTitle(
        "方向可以改变，探索持续积累。",
        "选择值得了解的职业方向，让学习要求连接到你自己的技能记录。",
        tab === "ordinary" ? (
          <button
            className="primary"
            onClick={() => open()}
            disabled={busy || state.routes.length >= 20}
          >
            <Plus size={16} />
            自定义路线
          </button>
        ) : null,
      )}
      <div className="career-tabs" role="tablist" aria-label="职业探索类别">
        <button
          role="tab"
          aria-selected={tab === "ordinary"}
          disabled={busy}
          onClick={() => {
            setTab("ordinary");
            setError("");
          }}
        >
          普通职业
        </button>
        <button
          role="tab"
          aria-selected={tab === "hidden"}
          disabled={busy}
          onClick={() => {
            setTab("hidden");
            setError("");
          }}
        >
          隐藏探索
        </button>
        <button
          role="tab"
          aria-selected={tab === "directions"}
          disabled={busy}
          onClick={() => {
            setTab("directions");
            setError("");
          }}
        >
          方向建议
        </button>
      </div>
      {tab === "directions" && (
        <DirectionPanel
          routes={state.routes.map((r) => r.definition)}
          skillStamp={skillStamp}
          dateTime={dateTime}
          onChanged={() => void load().catch((e) => setError(e.message))}
        />
      )}
      {tab === "hidden" && (
        <HiddenCareersPanel skillStamp={skillStamp} dateTime={dateTime} />
      )}
      {tab === "ordinary" && (
        <>
          <section className="panel career-intro">
            <h2>
              <BriefcaseBusiness size={18} />
              职业探索 · 当前关注 {state.activeKeys.length} / 3
            </h2>
            <p>
              {state.activeKeys.length
                ? state.routes
                    .filter((r) => r.active)
                    .map((r) => r.definition.name)
                    .join(" · ")
                : "还没有关注的路线。可以先查看模板，再选择感兴趣的方向；也可以暂不选择。"}
            </p>
            <p className="career-notice">{state.notice}</p>
            <div className="career-toolbar">
              <a href="#skills">查看与编辑技能树 →</a>
              <span>配置 v{state.revision}</span>
              <button
                className="secondary"
                onClick={() => void showHistory()}
                disabled={busy}
              >
                <History size={16} />
                路线历史
              </button>
            </div>
          </section>
          {error && !editor && (
            <div role="alert" className="form-error">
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
          <div className="career-grid">
            {state.routes.map((route) => (
              <article
                className={`panel career-card ${route.active ? "career-active" : ""}`}
                key={route.definition.key}
              >
                <div className="career-card-top">
                  <span className="eyebrow">
                    {route.definition.origin === "template"
                      ? `探索模板 v${route.definition.templateVersion}`
                      : "自定义探索"}
                  </span>
                  {route.active && <span className="tag">正在关注</span>}
                </div>
                <h2>{route.definition.name}</h2>
                <p>{route.definition.description}</p>
                <p className="career-conditions">
                  适用提示：{route.definition.conditions}
                </p>
                <div className="career-readiness">
                  <strong>
                    学习要求已达标 {route.metCount} /{" "}
                    {route.requirements.length} 项
                  </strong>
                  <Progress
                    label={`${route.definition.name}学习要求进度`}
                    value={(route.metCount / route.requirements.length) * 100}
                  />
                  <small>仅依据关联技能的自评，不代表职业胜任或资质。</small>
                </div>
                <details className="career-condition-details">
                  <summary>查看路线条件与当前差距</summary>
                  <ul className="career-requirements">
                    {route.requirements.map((req) => (
                      <li key={req.key}>
                        <strong>{req.name}</strong>
                        <span>
                          {req.skillName
                            ? `${req.skillName} · 自评 ${req.actualLevel} / 5，目标 ≥ ${req.level}`
                            : "待关联技能"}
                        </span>
                        <small>
                          {req.met
                            ? "学习自评已达标"
                            : req.skillName
                              ? "继续学习与练习"
                              : "请明确选择对应技能，不自动猜测"}
                        </small>
                      </li>
                    ))}
                  </ul>
                </details>
                <details>
                  <summary>探索行动建议</summary>
                  <ul>
                    {route.definition.explorations.map((text, i) => (
                      <li key={i}>{text}</li>
                    ))}
                  </ul>
                  <small>仅供参考，不自动发布任务或结算奖励。</small>
                </details>
                <div className="career-actions">
                  <button
                    className={route.active ? "secondary" : "primary"}
                    aria-label={`${route.active ? "取消关注" : "关注路线"}：${route.definition.name}`}
                    disabled={
                      busy || (!route.active && state.activeKeys.length >= 3)
                    }
                    onClick={() =>
                      void save(
                        state.routes.map((r) => r.definition),
                        route.active
                          ? state.activeKeys.filter(
                              (key) => key !== route.definition.key,
                            )
                          : [...state.activeKeys, route.definition.key],
                        state.revision,
                      )
                    }
                  >
                    {route.active ? "取消关注" : "关注路线"}
                  </button>
                  <button
                    className="secondary"
                    aria-label={`配置路线：${route.definition.name}`}
                    disabled={busy}
                    onClick={() => open(route.definition)}
                  >
                    {route.definition.origin === "template"
                      ? "关联技能"
                      : "编辑路线"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {editor && (
        <Modal
          title={
            editor.originalKey
              ? `配置${editor.definition.name}`
              : "自定义职业路线"
          }
          onClose={close}
        >
          <form className="career-editor" onSubmit={(e) => void submit(e)}>
            <p className="form-hint">
              编辑基于配置 v{editor.revision}
              。职业选择不会改变主线、技能等级或奖励。
            </p>
            {custom ? (
              <>
                <label>
                  路线名称
                  <input
                    aria-label="路线名称"
                    value={editor.definition.name}
                    onChange={(e) => change({ name: e.target.value })}
                    required
                    maxLength={60}
                    disabled={busy}
                  />
                </label>
                <label>
                  方向说明
                  <textarea
                    aria-label="方向说明"
                    value={editor.definition.description}
                    onChange={(e) => change({ description: e.target.value })}
                    required
                    maxLength={500}
                    rows={2}
                    disabled={busy}
                  />
                </label>
                <label>
                  适用提示
                  <textarea
                    aria-label="适用提示"
                    value={editor.definition.conditions}
                    onChange={(e) => change({ conditions: e.target.value })}
                    required
                    maxLength={400}
                    rows={2}
                    disabled={busy}
                  />
                </label>
                <label>
                  探索建议（每行一项，最多5项）
                  <textarea
                    aria-label="探索建议"
                    value={editor.definition.explorations.join("\n")}
                    onChange={(e) =>
                      change({ explorations: e.target.value.split("\n") })
                    }
                    required
                    rows={3}
                    disabled={busy}
                  />
                </label>
              </>
            ) : (
              <p>
                {editor.definition.description}{" "}
                模板正文保持原样，你可以调整各学习要求关联的技能。
              </p>
            )}
            <fieldset disabled={busy}>
              <legend>学习要求与技能关联</legend>
              {editor.definition.requirements.map((req, index) => (
                <div className="career-requirement-editor" key={req.key}>
                  {custom ? (
                    <label>
                      要求名称
                      <input
                        aria-label={`要求名称 ${index + 1}`}
                        value={req.name}
                        required
                        maxLength={60}
                        onChange={(e) =>
                          change({
                            requirements: editor.definition.requirements.map(
                              (r) =>
                                r.key === req.key
                                  ? { ...r, name: e.target.value }
                                  : r,
                            ),
                          })
                        }
                      />
                    </label>
                  ) : (
                    <strong>{req.name}</strong>
                  )}
                  <label>
                    关联技能
                    <select
                      aria-label={`关联技能 ${index + 1}`}
                      value={req.skillKey ?? ""}
                      onChange={(e) =>
                        change({
                          requirements: editor.definition.requirements.map(
                            (r) =>
                              r.key === req.key
                                ? { ...r, skillKey: e.target.value || null }
                                : r,
                          ),
                        })
                      }
                    >
                      <option value="">暂不关联</option>
                      {state.skills.map((skill) => (
                        <option value={skill.key} key={skill.key}>
                          {skill.name}（自评 {skill.level}/5）
                        </option>
                      ))}
                    </select>
                  </label>
                  {custom ? (
                    <label>
                      目标自评等级
                      <select
                        aria-label={`目标等级 ${index + 1}`}
                        value={req.level}
                        onChange={(e) =>
                          change({
                            requirements: editor.definition.requirements.map(
                              (r) =>
                                r.key === req.key
                                  ? { ...r, level: Number(e.target.value) }
                                  : r,
                            ),
                          })
                        }
                      >
                        {[1, 2, 3, 4, 5].map((level) => (
                          <option value={level} key={level}>
                            {level} / 5
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <small>
                      学习目标：自评 ≥ {req.level}，不作为专业认证。
                    </small>
                  )}
                  {custom && editor.definition.requirements.length > 1 && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        change({
                          requirements: editor.definition.requirements.filter(
                            (r) => r.key !== req.key,
                          ),
                        })
                      }
                    >
                      移除此要求
                    </button>
                  )}
                </div>
              ))}
              {custom && editor.definition.requirements.length < 8 && (
                <button
                  className="secondary"
                  type="button"
                  onClick={() =>
                    change({
                      requirements: [
                        ...editor.definition.requirements,
                        {
                          key: `req_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`,
                          name: "",
                          level: 1,
                          skillKey: null,
                        },
                      ],
                    })
                  }
                >
                  添加学习要求
                </button>
              )}
            </fieldset>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <p className="form-hint">{state.notice}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={close}
                disabled={busy}
              >
                取消
              </button>
              <button className="primary" disabled={busy}>
                保存路线
              </button>
            </div>
          </form>
        </Modal>
      )}
      {history && (
        <Modal title="职业路线历史" onClose={() => setHistory(null)}>
          <p>
            保存选择、关联与自定义配置的快照。当前技能等级独立变化，历史只查看，不回滚。
          </p>
          {history.length ? (
            history.map((version) => (
              <details className="career-version" key={version.revision}>
                <summary>
                  v{version.revision} · {dateTime(version.createdAt)}
                </summary>
                <p>
                  当时关注：
                  {version.activeKeys.length
                    ? version.activeKeys
                        .map(
                          (key) =>
                            version.routes.find((r) => r.key === key)?.name ??
                            key,
                        )
                        .join("、")
                    : "暂未选择"}
                </p>
                {version.routes.map((route) => (
                  <div key={route.key}>
                    <strong>{route.name}</strong>
                    <p>{route.description}</p>
                    <ul>
                      {route.requirements.map((req) => (
                        <li key={req.key}>
                          {req.name} · 技能 {req.skillKey ?? "未关联"} · 目标
                          {req.level}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </details>
            ))
          ) : (
            <p>还没有保存记录。关注或配置路线后会在这里保留历史。</p>
          )}
        </Modal>
      )}
    </>
  );
}
