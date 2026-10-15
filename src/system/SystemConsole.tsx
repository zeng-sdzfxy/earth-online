import SystemDialogue from "./SystemDialogue.tsx";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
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
import {
  CHOICE_QUESTIONS,
  WRITTEN_QUESTIONS,
  INTERVIEW_STAGES,
} from "./questionnaire.ts";
import {
  TALENT_RULES,
  talentGrade,
  talentEffect,
  GRADE_ORDER,
} from "./talent.ts";
import AwakeningScene from "./AwakeningScene.tsx";
import {
  createAwakeningAudio,
  loadSoundPreference,
  type AwakeningAudio,
} from "./awakening-audio.ts";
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
  const [step, setStep] = useState(0),
    [revealing, setRevealing] = useState(false),
    [editingInterview, setEditingInterview] = useState(false),
    [challengeProof, setChallengeProof] = useState("");
  const [answers, setAnswers] = useState<InterviewAnswers>({
    questionnaireVersion: 2,
    choices: {},
    written: {},
    scales: {},
    direction: "",
    background: "",
    interests: "",
    constraints: "",
    availableMinutes: 45,
    sleepHours: 7,
  });
  const restored = useRef(false);
  const [selected, setSelected] = useState("learning");
  const load = useCallback(async () => {
    try {
      const result = await api<SystemState>("/system/state");
      setState(result);
      if (
        !restored.current &&
        result.profile.answers &&
        !result.profile.assessment
      ) {
        const saved = result.profile.answers;
        let next =
          saved.background.trim().length >= 2 &&
          saved.direction.trim().length >= 2
            ? 1
            : 0;
        while (
          next > 0 &&
          next < 3 &&
          CHOICE_QUESTIONS.filter((q) => q.stage === next).every(
            (q) => saved.choices?.[q.id] !== undefined,
          ) &&
          WRITTEN_QUESTIONS.filter((q) => q.stage === next).every(
            (q) => (saved.written?.[q.id]?.trim().length ?? 0) >= 20,
          )
        )
          next++;
        setStep(next);
      }
      restored.current = true;
      if (result.profile.answers)
        setAnswers({
          ...result.profile.answers,
          questionnaireVersion: 2,
          choices: result.profile.answers.choices ?? {},
          written: result.profile.answers.written ?? {},
        });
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
    if (step < 3) {
      if (await call("/system/interview/draft", answers, "保存问答"))
        setStep(step + 1);
      return;
    }
    if (
      await call(
        state?.profile.assessment
          ? "/system/interview/reassess"
          : "/system/interview",
        answers,
        "正在综合情境选择与经历生成能力画像",
      )
    )
      setEditingInterview(false);
  };
  const audioRef = useRef<AwakeningAudio | null>(null);
  const openAwakening = () => {
    audioRef.current?.close();
    const preference = loadSoundPreference();
    audioRef.current = createAwakeningAudio(
      preference.muted,
      preference.volume,
    );
    setRevealing(true);
  };
  const closeAwakening = () => {
    audioRef.current?.close();
    audioRef.current = null;
    setRevealing(false);
  };
  useEffect(
    () => () => {
      audioRef.current?.close();
    },
    [],
  );
  const awakening = async () => {
    openAwakening();
    await call("/system/awaken", {}, "天赋觉醒中");
  };
  const profile = state?.profile;
  const a = editingInterview ? null : profile?.assessment;
  const grade = profile?.talent ? talentGrade(profile.talent) : null;
  const growth = profile?.talentGrowth;
  const scores = a?.attributes;
  const taskAction = async (id: string, done: boolean) => {
    await call(
      `/tasks/${id}/${done ? "undo" : "complete"}`,
      {},
      done ? "撤销完成" : "结算任务奖励",
    );
  };
  if (mode === "dashboard")
    return (
      <div className="system-space command-dashboard">
        <div className="system-heading">
          <div>
            <div className="eyebrow">DAILY COMMAND / 今日行动</div>
            <h1>{data.user.nickname}，把今天向前推进。</h1>
            <p>这里查看进度与行动；能力评估和对话在系统核心。</p>
          </div>
          <a className="secondary" href="#system">
            进入系统核心 <ArrowRight size={16} />
          </a>
        </div>
        <div className="command-stats">
          <section className="panel">
            <span>今日完成</span>
            <strong>
              {data.stats.todayCompleted}
              <small> / {data.tasks.length}</small>
            </strong>
          </section>
          <section className="panel">
            <span>成长等级</span>
            <strong>LV.{data.stats.level}</strong>
            <small>
              {data.stats.levelExp} / {data.stats.nextLevelExp} EXP
            </small>
          </section>
          <section className="panel">
            <span>持续行动</span>
            <strong>
              {data.stats.streak}
              <small> 天</small>
            </strong>
          </section>
        </div>
        {error && (
          <p className="system-error" role="alert">
            {error}
          </p>
        )}
        <section className="panel command-mainline">
          <div className="panel-heading">
            <h2>
              <Target size={18} /> 当前主线
            </h2>
            <a href="#goals">查看主线</a>
          </div>
          <h3>
            {data.goals.find((g) => g.status === "active")?.title ??
              "尚未确认人生主线"}
          </h3>
          <p className="muted">
            {profile?.routeStatus === "approved"
              ? "沿着已确认的方向，完成今天的具体行动。"
              : "前往系统核心完成初始化与觉醒，再确认主线。"}
          </p>
          {profile?.routeStatus !== "approved" && (
            <a className="text-button" href="#system">
              继续系统引导 →
            </a>
          )}
        </section>
        <section className="panel system-quest-panel">
          <div className="panel-heading">
            <h2>
              <Zap size={18} /> 今日行动清单
            </h2>
            <a href="#tasks">全部任务</a>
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
                    {task.minutes
                      ? `约 ${task.minutes} 分钟`
                      : "按自己的节奏完成"}
                  </span>
                </div>
                <div className="task-reward">+{task.exp} EXP</div>
              </div>
            ))
          ) : (
            <p className="system-quest-empty">
              {profile?.routeStatus === "approved"
                ? "今日还没有任务，前往任务日志请求系统发布。"
                : "完成初始化后，这里会展示系统发布的今日行动。"}
            </p>
          )}
        </section>
      </div>
    );
  return (
    <div className="system-space">
      {revealing && (
        <AwakeningScene
          talent={profile?.talent ?? null}
          error={error}
          audio={audioRef.current}
          onClose={closeAwakening}
        />
      )}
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
                  ? "系统陪伴"
                  : "宿主，欢迎进入系统。"}
          </h1>
          <p>任务由系统发布。每一次行动，都是下一次觉醒的积累。</p>
        </div>
        {profile?.assessment && (
          <button
            className="subtle-button"
            onClick={() => {
              setEditingInterview(true);
              setStep(0);
            }}
          >
            补充能力评估
          </button>
        )}
        <span className="system-presence">
          <span className="live-dot" />
          {state?.ai.configured ? "系统与你同在" : "系统正在恢复连接"}
        </span>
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
                <span className="tag">
                  {step + 1} / 4 · {INTERVIEW_STAGES[step]}
                </span>
              </div>
              <div className="interview-intro">
                {step === 0
                  ? "系统需要了解你的方向、时间与现实情况。已有账号和记录会保留。"
                  : "33 道情境选择＋11 道经历问答。请按真实经历作答；缺少经验可以如实说明。每阶段保存，可稍后继续。"}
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
                  <div className="mixed-question-list">
                    {ATTRIBUTES.filter(
                      (attr) =>
                        WRITTEN_QUESTIONS.find((q) => q.id === attr.key)
                          ?.stage === step,
                    ).map((attr) => (
                      <fieldset className="question-domain" key={attr.key}>
                        <legend>{attr.name}</legend>
                        {CHOICE_QUESTIONS.filter(
                          (q) => q.attribute === attr.key,
                        ).map((q, index) => (
                          <label key={q.id}>
                            <span>
                              {index + 1}. {q.prompt}
                            </span>
                            <select
                              aria-label={q.id}
                              required
                              value={answers.choices?.[q.id] ?? ""}
                              onChange={(e) =>
                                setAnswers({
                                  ...answers,
                                  choices: {
                                    ...answers.choices,
                                    [q.id]: Number(e.target.value),
                                  },
                                  scales: {
                                    ...answers.scales,
                                    [attr.key]: Number(e.target.value),
                                  },
                                })
                              }
                            >
                              <option value="" disabled>
                                选择最接近实际情况的选项
                              </option>
                              {q.options.map((option, i) => (
                                <option key={i} value={i}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          </label>
                        ))}
                        <label>
                          <span>经历问答 · {attr.name}</span>
                          <small>
                            {
                              WRITTEN_QUESTIONS.find((q) => q.id === attr.key)
                                ?.prompt
                            }
                          </small>
                          <textarea
                            aria-label={`${attr.key}_evidence`}
                            rows={4}
                            required
                            minLength={20}
                            maxLength={1500}
                            placeholder="写清背景、你的行动、结果与不足。至少 20 字；没有经验也可以说明尝试和困难。"
                            value={answers.written?.[attr.key] ?? ""}
                            onChange={(e) =>
                              setAnswers({
                                ...answers,
                                written: {
                                  ...answers.written,
                                  [attr.key]: e.target.value,
                                },
                              })
                            }
                          />
                        </label>
                      </fieldset>
                    ))}
                  </div>
                )}
                <div className="interview-actions">
                  <button
                    type="button"
                    className="text-button"
                    disabled={!!busy}
                    onClick={async () => {
                      if (
                        await call(
                          "/system/interview/draft",
                          answers,
                          "保存问卷草稿",
                        )
                      )
                        setNotice("问卷草稿已保存，下次登录可以继续。");
                    }}
                  >
                    保存草稿
                  </button>
                  {editingInterview && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setEditingInterview(false)}
                    >
                      返回现有评估
                    </button>
                  )}
                  {step > 0 && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={!!busy}
                      onClick={() => setStep(step - 1)}
                    >
                      上一步
                    </button>
                  )}
                  <button className="primary" disabled={!!busy}>
                    <Sparkles size={16} />
                    {step < 3 ? "保存并继续问答" : "提交问答，开始系统分析"}
                  </button>
                </div>
                {step > 0 && !state.ai.configured && (
                  <p className="form-hint">
                    宿主，系统正在恢复连接。你可以先保存问卷，稍后继续分析。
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
            {mode === "system" && (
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
                  className="panel talent-panel"
                  style={
                    {
                      "--talent-color": grade
                        ? TALENT_RULES[grade].color
                        : "#94dff3",
                    } as React.CSSProperties
                  }
                >
                  <div className="talent-orb">
                    <span>
                      {grade ? (grade === "NONE" ? "—" : grade) : "?"}
                    </span>
                  </div>
                  <div className="talent-content">
                    <div className="eyebrow">TALENT / 你的成长潜能</div>
                    <h2>{profile?.talent?.name ?? "你的天赋，等待觉醒。"}</h2>
                    <p>
                      {profile?.talent?.description ??
                        "能力画像已经生成。进入觉醒舱，揭晓属于你的成长潜能。首次有 50% 概率尚未觉醒，后续可以通过行动解锁。"}
                    </p>
                    {profile?.talent && grade && (
                      <>
                        <div className="talent-metrics">
                          <span>{TALENT_RULES[grade].label}</span>
                          <span>
                            关联：
                            {
                              ATTRIBUTES.find(
                                (attr) =>
                                  attr.key === profile.talent?.attribute,
                              )?.name
                            }
                          </span>
                          <span>
                            {profile.talent.ruleVersion === 2
                              ? "首次抽取已保存"
                              : "保留的历史觉醒"}
                          </span>
                        </div>
                        <p className="talent-effect">
                          {talentEffect(
                            grade,
                            ATTRIBUTES.find(
                              (attr) => attr.key === profile.talent?.attribute,
                            )?.name ?? "关联",
                          )}
                        </p>
                      </>
                    )}
                  </div>
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={() =>
                      profile?.talent ? openAwakening() : void awakening()
                    }
                  >
                    <WandSparkles size={16} />
                    {profile?.talent ? "回看觉醒演出" : "开启天赋觉醒"}
                  </button>
                  <div className="talent-probabilities">
                    {GRADE_ORDER.map((g) => (
                      <span key={g}>
                        {g === "NONE" ? "无天赋" : g}{" "}
                        {TALENT_RULES[g].probability}%
                      </span>
                    ))}
                  </div>
                </section>
                {profile?.talent && grade !== "S" && (
                  <section className="panel talent-challenge">
                    <div className="panel-heading">
                      <h2>
                        <Zap size={18} />{" "}
                        {grade === "NONE" ? "后天觉醒挑战" : "天赋晋升挑战"}
                      </h2>
                      <span className="tag">行动塑造潜能</span>
                    </div>
                    <div className="challenge-content">
                      {!growth || growth.status === "completed" ? (
                        <>
                          <p>
                            {growth?.status === "completed"
                              ? `上一阶段已完成，当前 ${grade} 级。`
                              : "首次没有觉醒也可以通过持续行动获得天赋。"}{" "}
                            下一阶段需要 {grade ? TALENT_RULES[grade].steps : 3}{" "}
                            个不同日期的行动记录。
                          </p>
                          <button
                            className="primary"
                            disabled={!!busy}
                            onClick={() =>
                              void call(
                                "/system/talent/challenge",
                                {},
                                "开始天赋挑战",
                              )
                            }
                          >
                            开始{grade === "NONE" ? "觉醒" : "晋升"}挑战
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="challenge-progress">
                            <strong>
                              {growth.fromRank === "NONE"
                                ? "未觉醒"
                                : growth.fromRank}{" "}
                              → {growth.targetRank}
                            </strong>
                            <span>
                              {growth.completedSteps} / {growth.requiredSteps}{" "}
                              个行动日
                            </span>
                          </div>
                          <progress
                            max={growth.requiredSteps}
                            value={growth.completedSteps}
                          />
                          <p>{growth.nextAction}</p>
                          <small>
                            按你的实际能力完成安全的小行动。每天最多记入一次；以自主记录为依据，不额外发放
                            EXP，也不会改变能力分数。
                          </small>
                          <label>
                            今日挑战行动记录
                            <textarea
                              rows={3}
                              aria-label="今日挑战行动记录"
                              minLength={20}
                              maxLength={1500}
                              value={challengeProof}
                              onChange={(e) =>
                                setChallengeProof(e.target.value)
                              }
                              placeholder="记录具体行动、保存的作品或过程、结果与反思（至少 20 字）"
                            />
                          </label>
                          <button
                            className="primary"
                            disabled={
                              !!busy ||
                              growth.recordedToday ||
                              challengeProof.trim().length < 20
                            }
                            onClick={async () => {
                              if (
                                await call(
                                  "/system/talent/challenge/record",
                                  {
                                    challengeId: growth.id,
                                    proof: challengeProof,
                                  },
                                  "记录挑战进度",
                                )
                              )
                                setChallengeProof("");
                            }}
                          >
                            {growth.recordedToday
                              ? "今日已记录，明天继续"
                              : "记录行动并推进挑战"}
                          </button>
                        </>
                      )}
                    </div>
                  </section>
                )}
              </>
            )}
            {mode === "goals" && (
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
            {mode === "tasks" && (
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
          </>
        ))}
      {mode === "system" && profile?.talent && (
        <div className="system-notice">
          <div>
            <h2>下一步行动</h2>
            <p>在人生主线中确认或复盘方向，到任务日志发布和调整今日任务。</p>
            <a className="secondary" href="#goals">
              查看人生主线
            </a>{" "}
            <a className="text-button" href="#tasks">
              前往任务日志 →
            </a>
          </div>
        </div>
      )}
      {mode === "system" && state && (
        <SystemDialogue
          messages={state.messages}
          disabled={!!busy}
          onRefresh={async () => {
            await load();
            await onRefresh();
          }}
        />
      )}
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
