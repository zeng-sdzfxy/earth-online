import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  LoaderCircle,
  LockKeyhole,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Target,
  WandSparkles,
  Zap,
} from "lucide-react";
import { api } from "../api.ts";
import { ATTRIBUTES, type Dashboard } from "../shared.ts";
import type { InterviewAnswers, SystemState } from "./contracts.ts";
import "./system.css";
const Hologram = lazy(() => import("./Hologram.tsx"));
const QUESTIONS: Record<string, string> = {
  learning: "学习新知识时，理解、记忆和分析的实际表现如何？",
  professional: "你能独立完成当前专业领域的实际工作吗？",
  math: "遇到数字、逻辑与计算问题时，你的掌握程度如何？",
  language: "阅读、表达或外语学习的实际表现如何？",
  execution: "制定了行动后，你通常能完成到什么程度？",
  fitness: "最近身体状态、耐力和日常活动能力如何？",
  social: "与他人交流、合作和建立关系时表现如何？",
  emotional: "面对压力和情绪变化时，你能调节到什么程度？",
  decision: "面对选择时，你能比较信息和后果吗？",
  finance: "预算、储蓄和理解支出的实际习惯如何？",
  mindset: "遇到挫折后，你能恢复并持续行动吗？",
};
const OPTIONS = [
  "刚开始探索，暂无基础",
  "需要较多引导",
  "有普通基础，表现一般",
  "能稳定独立完成",
  "有充分成果，表现突出",
];
export default function SystemConsole({
  data,
  mode = "dashboard",
  onRefresh,
}: {
  data: Dashboard;
  mode?: "dashboard" | "system" | "tasks" | "goals" | "settings";
  onRefresh: () => Promise<void>;
}) {
  const [state, setState] = useState<SystemState | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(""),
    [notice, setNotice] = useState("");
  const [showConnection, setShowConnection] = useState(mode === "settings"),
    [step, setStep] = useState(0),
    [revealing, setRevealing] = useState(false);
  const [answers, setAnswers] = useState<InterviewAnswers>({
    scales: {},
    direction: "",
    background: "",
    interests: "",
    constraints: "",
    availableMinutes: 45,
    sleepHours: 7,
  });
  const [selected, setSelected] = useState("learning");
  const load = useCallback(async () => {
    try {
      const result = await api<SystemState>("/system/state");
      setState(result);
      if (result.profile.answers) setAnswers(result.profile.answers);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, data.user.id]);
  const call = async (path: string, body: unknown, label: string) => {
    if (busy) return false;
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await api(path, body);
      await load();
      await onRefresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy("");
    }
  };
  const submitInterview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step === 0) {
      if (await call("/system/interview/draft", answers, "保存问答"))
        setStep(1);
      return;
    }
    await call("/system/interview", answers, "正在分析问答与生成初始画像");
  };
  const connect = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget,
      values = new FormData(form);
    if (
      await call(
        "/system/connection",
        {
          apiKey: values.get("apiKey"),
          region: values.get("region"),
          model: values.get("model"),
        },
        "连接并验证模型",
      )
    ) {
      form.reset();
      setShowConnection(false);
      setNotice("百炼连接成功。密钥仅在服务端临时持有，重启后需重新连接。");
    }
  };
  const awakening = async () => {
    setRevealing(true);
    await call("/system/awaken", {}, "天赋觉醒中");
    setRevealing(false);
  };
  const profile = state?.profile;
  const a = profile?.assessment;
  const scores = a?.attributes;
  const taskAction = async (id: string, done: boolean) => {
    await call(
      `/tasks/${id}/${done ? "undo" : "complete"}`,
      {},
      done ? "撤销完成" : "结算任务奖励",
    );
  };
  return (
    <div className="system-space">
      <div className="system-heading">
        <div>
          <div className="eyebrow">
            <span className="live-dot" /> LIFE EVOLUTION / 宿主连接
          </div>
          <h1>
            {mode === "tasks"
              ? "系统任务"
              : mode === "goals"
                ? "命运主线"
                : mode === "settings"
                  ? "模型连接"
                  : "宿主，欢迎进入系统。"}
          </h1>
          <p>任务由系统发布。每一次行动，都是下一次觉醒的积累。</p>
        </div>
        <button
          className="subtle-button"
          onClick={() => setShowConnection((v) => !v)}
        >
          <ShieldCheck size={15} />
          {state?.ai.configured ? "百炼已连接" : "连接阿里云百炼"}
        </button>
      </div>
      {profile &&
        mode !== "settings" &&
        (!profile.talent || profile.routeStatus !== "approved") && (
          <section
            className="system-notice"
            aria-live="polite"
            aria-label="系统阶段引导"
          >
            <Sparkles size={22} aria-hidden="true" />
            <div>
              <h2>
                {!a
                  ? "进入宿主初始化能力评估阶段"
                  : !profile.talent
                    ? "进入天赋觉醒阶段"
                    : "进入人生主线确认阶段"}
              </h2>
              <p>
                {!a
                  ? "宿主，身份已确认。接下来请完成初始化问答，系统将根据你的回答生成 11 项初始能力数值与说明。评估完成后，将进入天赋觉醒阶段。"
                  : !profile.talent
                    ? "宿主，能力评估已完成。请先查看初始数值与解释，再点击「开启天赋觉醒」。觉醒后，系统会提出人生主线，由你确认。"
                    : "宿主，天赋已觉醒。请查看系统提出的主线；只有你确认后，系统才会据此发布今日任务。"}
              </p>
            </div>
          </section>
        )}
      {error && (
        <div className="system-error" role="alert">
          {error}
          <button className="text-button" onClick={() => void load()}>
            刷新状态
          </button>
        </div>
      )}
      {notice && (
        <div className="system-notice" role="status">
          {notice}
        </div>
      )}
      {busy && (
        <div className="system-working" role="status">
          <LoaderCircle className="spin" size={18} />
          {busy}… 请等待结果，不会重复结算。
        </div>
      )}
      {showConnection && (
        <section className="panel connection-panel">
          <h2>阿里云百炼 · 模型连接</h2>
          <p>
            使用你的百炼模型 API
            Key。连接会进行一次小请求验证；密钥不写入浏览器存储、数据库或 Git。
          </p>
          <form onSubmit={connect}>
            <label>
              API Key
              <input
                name="apiKey"
                type="password"
                required
                autoComplete="off"
                maxLength={500}
                placeholder="仅在服务端临时保存"
              />
            </label>
            <div className="form-columns">
              <label>
                服务地域
                <select
                  name="region"
                  defaultValue={state?.ai.region ?? "beijing"}
                >
                  <option value="beijing">中国 · 北京</option>
                  <option value="singapore">新加坡</option>
                  <option value="hongkong">中国 · 香港</option>
                  <option value="virginia">美国 · 弗吉尼亚</option>
                </select>
              </label>
              <label>
                模型 ID
                <input
                  name="model"
                  required
                  defaultValue={state?.ai.model ?? "deepseek-v4.1-flash"}
                  maxLength={100}
                />
              </label>
            </div>
            <button className="primary" disabled={!!busy}>
              <Zap size={15} />
              连接并验证
            </button>
          </form>
          {state?.ai.configured && (
            <small>
              当前：{state.ai.model} · {state.ai.region}。此页面不回显已有密钥。
            </small>
          )}
        </section>
      )}
      {!state && !error && (
        <div className="padding muted">
          <LoaderCircle className="spin" size={18} /> 正在读取宿主档案…
        </div>
      )}
      {state &&
        (!a ? (
          <div className="initialization-grid">
            <section className="panel interview-panel">
              <div className="panel-heading">
                <h2>
                  <MessageSquare size={18} /> 宿主初始化问答
                </h2>
                <span className="tag">{step + 1} / 2</span>
              </div>
              <div className="interview-intro">
                {step === 0
                  ? "系统需要了解你的方向、时间与现实情况。已有账号和记录会保留。"
                  : "根据最近的真实表现选择。50–60 是普通起点的游戏参考，不代表科学人群标准。"}
              </div>
              <form onSubmit={submitInterview}>
                {step === 0 ? (
                  <>
                    <label>
                      你当前的背景
                      <input
                        required
                        minLength={2}
                        maxLength={1000}
                        value={answers.background}
                        onChange={(e) =>
                          setAnswers({ ...answers, background: e.target.value })
                        }
                        placeholder="例如：在校学生，正在学习编程"
                      />
                    </label>
                    <label>
                      你希望靠近的方向
                      <input
                        required
                        minLength={2}
                        maxLength={300}
                        value={answers.direction}
                        onChange={(e) =>
                          setAnswers({ ...answers, direction: e.target.value })
                        }
                        placeholder="例如：独立完成一个 AI 项目"
                      />
                    </label>
                    <label>
                      兴趣与愿意探索的领域
                      <input
                        maxLength={500}
                        value={answers.interests}
                        onChange={(e) =>
                          setAnswers({ ...answers, interests: e.target.value })
                        }
                        placeholder="例如：人工智能、英语、运动"
                      />
                    </label>
                    <div className="form-columns">
                      <label>
                        每日可投入时间（分钟）
                        <input
                          type="number"
                          required
                          min={10}
                          max={360}
                          value={answers.availableMinutes}
                          onChange={(e) =>
                            setAnswers({
                              ...answers,
                              availableMinutes: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label>
                        最近平均睡眠（小时）
                        <input
                          type="number"
                          required
                          min={0}
                          max={12}
                          step={0.5}
                          value={answers.sleepHours}
                          onChange={(e) =>
                            setAnswers({
                              ...answers,
                              sleepHours: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    </div>
                    <label>
                      现实限制与需要避开的事情
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={answers.constraints}
                        onChange={(e) =>
                          setAnswers({
                            ...answers,
                            constraints: e.target.value,
                          })
                        }
                        placeholder="例如：晚上有课、膝盖不适、近期考试；可留空"
                      />
                    </label>
                  </>
                ) : (
                  <div className="question-scale-list">
                    {ATTRIBUTES.map((attr) => (
                      <label key={attr.key}>
                        <span>{attr.name}</span>
                        <small>{QUESTIONS[attr.key]}</small>
                        <select
                          aria-label={`${attr.name}问答`}
                          required
                          value={answers.scales[attr.key] ?? ""}
                          onChange={(e) =>
                            setAnswers({
                              ...answers,
                              scales: {
                                ...answers.scales,
                                [attr.key]: Number(e.target.value),
                              },
                            })
                          }
                        >
                          <option value="" disabled>
                            请选择实际情况
                          </option>
                          {OPTIONS.map((option, i) => (
                            <option key={i} value={i}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                <div className="interview-actions">
                  {step > 0 && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={!!busy}
                      onClick={() => setStep(0)}
                    >
                      返回背景
                    </button>
                  )}
                  <button className="primary" disabled={!!busy}>
                    <Sparkles size={16} />
                    {step === 0 ? "保存并继续问答" : "提交问答，开始系统分析"}
                  </button>
                </div>
                {step > 0 && !state.ai.configured && (
                  <p className="form-hint">
                    先连接百炼后进行真实分析。连接失败时答案会保留，不生成虚构数值。
                  </p>
                )}
              </form>
            </section>
            <section className="panel host-preview">
              <div className="panel-heading">
                <h2>宿主扫描舱</h2>
                <span className="tag">等待初始评估</span>
              </div>
              <Suspense
                fallback={<div className="human-loading">加载全息人体…</div>}
              >
                <Hologram />
              </Suspense>
              <p>完成问答后，系统将生成 11 项基础数值与优势线索。</p>
              <div className="baseline-caption">
                <strong>50–60</strong>
                <span>普通起点 · 游戏参考区间</span>
              </div>
            </section>
          </div>
        ) : (
          <>
            {(mode === "dashboard" || mode === "system") && (
              <>
                <div className="host-overview">
                  <section className="panel host-model">
                    <div className="panel-heading">
                      <h2>
                        <Sparkles size={18} /> {data.user.nickname} · 基础面板
                      </h2>
                      <span className="tag">LV.{data.stats.level}</span>
                    </div>
                    <Suspense
                      fallback={
                        <div className="human-loading">加载全息人体…</div>
                      }
                    >
                      <Hologram />
                    </Suspense>
                    <div className="host-level">
                      <span>
                        {data.stats.levelExp} / {data.stats.nextLevelExp} EXP
                      </span>
                      <div className="progress">
                        <span
                          style={{
                            width: `${(data.stats.levelExp / data.stats.nextLevelExp) * 100}%`,
                          }}
                        />
                      </div>
                      <small>完成系统任务后升级，逐步解除功能封印。</small>
                    </div>
                  </section>
                  <section className="panel host-attributes">
                    <div className="panel-heading">
                      <h2>初始成长数值</h2>
                      <span className="tag">AI 初始评估</span>
                    </div>
                    <div className="attribute-score-grid">
                      {ATTRIBUTES.map((attr) => (
                        <button
                          className={selected === attr.key ? "selected" : ""}
                          key={attr.key}
                          onClick={() => setSelected(attr.key)}
                        >
                          <span>{attr.name}</span>
                          <strong>{scores?.[attr.key]?.score ?? "—"}</strong>
                          <div className="progress">
                            <span
                              style={{
                                width: `${scores?.[attr.key]?.score ?? 0}%`,
                              }}
                            />
                          </div>
                        </button>
                      ))}
                    </div>
                    <div className="score-explanation">
                      <strong>
                        {ATTRIBUTES.find((attr) => attr.key === selected)?.name}{" "}
                        · 评估依据
                      </strong>
                      <p>{scores?.[selected]?.reason}</p>
                    </div>
                    <p className="assessment-disclaimer">
                      {a.summary} ·
                      以问答为依据的初始估计，后续需表现和复测验证。
                    </p>
                  </section>
                </div>
                <section
                  className={`panel talent-panel ${revealing ? "talent-revealing" : ""}`}
                >
                  <div className="talent-orb">
                    <Sparkles size={34} />
                  </div>
                  <div className="talent-content">
                    <div className="eyebrow">
                      TALENT AWAKENING / 85%分析 + 15%抽奖
                    </div>
                    <h2>
                      {profile?.talent
                        ? profile.talent.name
                        : "你的天赋，等待觉醒。"}
                    </h2>
                    <p>
                      {profile?.talent?.description ??
                        "系统已完成问答分析。觉醒会结合优势线索与一次性游戏抽奖。"}
                    </p>
                    {profile?.talent && (
                      <div className="talent-metrics">
                        <span>
                          {profile.talent.rank} · 品质 {profile.talent.quality}
                        </span>
                        <span>分析 {profile.talent.analysis} × 85%</span>
                        <span>抽奖 {profile.talent.lottery} × 15%</span>
                        <span>
                          关联方向任务 +{profile.talent.bonusPercent}% EXP
                        </span>
                      </div>
                    )}
                  </div>
                  {!profile?.talent && (
                    <button
                      className="primary"
                      disabled={!!busy}
                      onClick={() => void awakening()}
                    >
                      <WandSparkles size={16} /> 开启天赋觉醒
                    </button>
                  )}
                </section>
              </>
            )}
            {(mode === "dashboard" ||
              mode === "system" ||
              mode === "goals") && (
              <section className="panel system-route">
                <div className="panel-heading">
                  <h2>
                    <Target size={18} /> 系统提出的主线
                  </h2>
                  <span className="tag">
                    {profile?.routeStatus === "approved"
                      ? "宿主已确认"
                      : "等待宿主确认"}
                  </span>
                </div>
                <div className="route-content">
                  <h2>{a.route.title}</h2>
                  <p>{a.route.description}</p>
                  <span className="route-horizon">
                    建议周期：{a.route.horizon}
                  </span>
                  <ol>
                    {a.route.steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                  {profile?.routeStatus !== "approved" && (
                    <div className="route-actions">
                      <button
                        className="primary"
                        disabled={!!busy || !profile?.talent}
                        onClick={() =>
                          void call(
                            "/system/route/approve",
                            { proposalId: profile?.routeProposalId },
                            "确认人生主线",
                          )
                        }
                      >
                        <Check size={16} /> 我确认这条主线
                      </button>
                      <button
                        className="secondary"
                        onClick={() =>
                          setNotice(
                            "主线仍未确认，系统不会擅自生效。你可以稍后确认或在对话中说明顾虑。",
                          )
                        }
                      >
                        暂不确认
                      </button>
                    </div>
                  )}
                  {!profile?.talent && (
                    <p className="form-hint">先完成天赋觉醒，再确认主线。</p>
                  )}
                  {profile?.talent && (
                    <div className="route-actions">
                      <button
                        className="secondary"
                        disabled={!!busy}
                        onClick={() => {
                          const reason = window.prompt(
                            "告诉系统你希望调整什么，也可以要求根据近期表现复盘。",
                            "根据近期表现复盘我的主线",
                          );
                          if (reason?.trim())
                            void call(
                              "/system/route/review",
                              { reason },
                              "系统复盘长期路线",
                            );
                        }}
                      >
                        请求系统复盘主线
                      </button>
                      {profile.routeStatus === "pending" &&
                        profile.routeProposalId !== "initial" && (
                          <button
                            className="text-button"
                            disabled={!!busy}
                            onClick={() =>
                              void call(
                                "/system/route/reject",
                                { proposalId: profile.routeProposalId },
                                "拒绝路线调整",
                              )
                            }
                          >
                            拒绝这次调整
                          </button>
                        )}
                    </div>
                  )}
                </div>
              </section>
            )}
            {(mode === "dashboard" ||
              mode === "system" ||
              mode === "tasks") && (
              <section className="panel system-quest-panel">
                <div className="panel-heading">
                  <h2>
                    <Zap size={18} /> 今日系统任务
                  </h2>
                  <span className="tag">每日 08:00 / {data.user.timezone}</span>
                </div>
                <div className="quest-buttons">
                  <button
                    className="primary"
                    disabled={!!busy || profile?.routeStatus !== "approved"}
                    onClick={() =>
                      void call("/system/quests", {}, "系统发布今日任务")
                    }
                  >
                    <Sparkles size={16} />
                    系统，发布今日任务
                  </button>
                  <button
                    className="secondary"
                    disabled={!!busy || profile?.routeStatus !== "approved"}
                    onClick={() => {
                      const reason = window.prompt(
                        "告诉系统你今天的变化，例如身体不舒服、时间减少或任务太难。",
                      );
                      if (reason?.trim())
                        void call(
                          "/system/quests/adjust",
                          { reason },
                          "系统调整未完成任务",
                        );
                    }}
                  >
                    请求调整任务
                  </button>
                </div>
                {data.tasks.length ? (
                  data.tasks.map((task) => (
                    <div
                      className={`task-row ${task.completed ? "is-complete" : ""}`}
                      key={task.id}
                    >
                      <button
                        className="task-check"
                        disabled={!!busy}
                        aria-label={`${task.completed ? "撤销" : "完成"}：${task.title}`}
                        onClick={() => void taskAction(task.id, task.completed)}
                      >
                        {task.completed && <Check size={17} />}
                      </button>
                      <div className="task-text">
                        <strong>{task.title}</strong>
                        <span>
                          {
                            ATTRIBUTES.find(
                              (attr) => attr.key === task.attribute,
                            )?.name
                          }{" "}
                          · 系统发布
                        </span>
                      </div>
                      <div className="task-reward">
                        +{task.exp} EXP<small>+{task.coins} 系统币</small>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="system-quest-empty">
                    {profile?.routeStatus === "approved"
                      ? "系统会在每天 08:00 发布，也可以现在请求。"
                      : "完成觉醒并确认主线后，系统开始为你发布行动。"}
                    <small>未完成只不发奖励，不扣已有经验。</small>
                  </div>
                )}
              </section>
            )}
            {(mode === "system" || mode === "dashboard") && (
              <section className="panel system-dialogue">
                <div className="panel-heading">
                  <h2>
                    <MessageSquare size={18} /> 与系统对话
                  </h2>
                  <span className="muted small-text">{state.ai.model}</span>
                </div>
                <div className="system-message-list">
                  {state.messages.slice(-8).map((message) => (
                    <div
                      className={`system-message ${message.role === "user" ? "from-host" : ""}`}
                      key={message.id}
                    >
                      <span>{message.role === "user" ? "宿主" : "系统"}</span>
                      <p>{message.content}</p>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget,
                      value = String(new FormData(form).get("text"));
                    if (
                      await call(
                        "/system/command",
                        { text: value },
                        "系统正在回应",
                      )
                    )
                      form.reset();
                  }}
                >
                  <input
                    name="text"
                    required
                    maxLength={2000}
                    placeholder="系统，发布今日任务 / 告诉系统你的情况…"
                  />
                  <button
                    className="primary"
                    disabled={!!busy}
                    aria-label="向系统发送消息"
                  >
                    <ArrowRight size={17} />
                  </button>
                </form>
              </section>
            )}
          </>
        ))}
      <div className="system-unlock-strip">
        {[
          ["LV.1", "系统任务"],
          ["LV.3", "成长档案"],
          ["LV.5", "兑换商店"],
          ["LV.10", "技能职业"],
          ["LV.20", "高级决策"],
        ].map(([level, label]) => (
          <span key={level}>
            <LockKeyhole size={13} />
            <b>{level}</b>
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
