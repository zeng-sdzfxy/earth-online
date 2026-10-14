import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Coins,
  Compass,
  Flame,
  Gift,
  Globe2,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Radar as RadarIcon,
  Rocket,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Undo2,
  X,
  Zap,
  Archive,
  GitBranch,
  CheckCircle2,
} from "lucide-react";
import { api, ApiError } from "./api.ts";
import {
  ATTRIBUTES,
  TASK_LABELS,
  DIFFICULTY_LABELS,
  type Dashboard,
  type Task,
  type User,
} from "./shared.ts";

const NAV = [
  { key: "dashboard", label: "指挥中心", icon: LayoutDashboard },
  { key: "tasks", label: "任务日志", icon: ListChecks },
  { key: "goals", label: "人生主线", icon: Compass },
  { key: "growth", label: "成长档案", icon: RadarIcon },
  { key: "skills", label: "技能树", icon: GitBranch },
  { key: "achievements", label: "成就殿堂", icon: Award },
  { key: "rewards", label: "奖励商店", icon: Gift },
  { key: "reports", label: "成长报告", icon: TrendingUp },
] as const;
type Page = (typeof NAV)[number]["key"] | "feedback" | "settings";
type ModalKind = "task" | "goal" | "reward" | "assessment" | null;
const validPage = (hash: string): Page =>
  [...NAV.map((n) => n.key), "feedback", "settings"].includes(hash)
    ? (hash as Page)
    : "dashboard";

function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Globe2 size={25} />
      </span>
      <div>
        地球<span className="brand-light"> Online</span>
        <small>YOUR LIFE. YOUR ADVENTURE.</small>
      </div>
    </div>
  );
}
function Planet({ small = false }: { small?: boolean }) {
  return (
    <div className={`planet-scene ${small ? "small" : ""}`} aria-hidden="true">
      <div className="orbit orbit-one" />
      <div className="orbit orbit-two" />
      <div className="planet">
        <div className="planet-lines" />
        <div className="land land-one" />
        <div className="land land-two" />
        <div className="land land-three" />
      </div>
      <span className="orbit-dot" />
      <span className="planet-caption">EARTH / PERSONAL ORBIT</span>
    </div>
  );
}
function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label ?? "进度"}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
function Empty({
  icon = <Compass />,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span>{icon}</span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.querySelector<HTMLElement>("input,select,button")?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const nodes = Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]",
        ) ?? [],
      );
      const first = nodes[0],
        last = nodes.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      }
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button
            className="icon-button"
            aria-label="关闭弹窗"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function Radar({ data }: { data: Dashboard["attributes"] }) {
  const selected = [
    "learning",
    "professional",
    "language",
    "execution",
    "fitness",
    "mindset",
  ].map((key) => data.find((a) => a.key === key)!);
  const point = (i: number, radius: number) => {
    const angle = ((i * 60 - 90) * Math.PI) / 180;
    return [150 + Math.cos(angle) * radius, 130 + Math.sin(angle) * radius];
  };
  return (
    <svg
      className="radar-chart"
      viewBox="0 0 300 270"
      role="img"
      aria-label="学习、专业、语言、执行、体能与韧性的自评雷达图，未评估项不代表零分"
    >
      <defs>
        <linearGradient id="radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#65dfcf" stopOpacity=".33" />
          <stop offset="1" stopColor="#5c82fb" stopOpacity=".12" />
        </linearGradient>
      </defs>
      {[25, 50, 75, 100].map((r) => (
        <polygon
          key={r}
          points={selected.map((_, i) => point(i, r).join(",")).join(" ")}
          fill="none"
          stroke="#2b3c53"
          strokeWidth=".7"
        />
      ))}
      {selected.map((a, i) => (
        <g key={a.key}>
          <line
            x1="150"
            y1="130"
            x2={point(i, 100)[0]}
            y2={point(i, 100)[1]}
            stroke="#27364b"
          />
          <text
            x={point(i, 124)[0]}
            y={point(i, 124)[1] + 4}
            textAnchor="middle"
            fill="#a7b6cc"
            fontSize="11"
          >
            {a.short} {a.score ?? "—"}
          </text>
        </g>
      ))}
      <polygon
        points={selected
          .map((a, i) => point(i, a.score ?? 0).join(","))
          .join(" ")}
        fill="url(#radar-fill)"
        stroke="#75daca"
        strokeWidth="1.8"
      />
      {selected.map(
        (a, i) =>
          a.score !== null && (
            <circle
              key={a.key}
              cx={point(i, a.score)[0]}
              cy={point(i, a.score)[1]}
              r="3"
              fill="#a4f0e4"
            />
          ),
      )}
    </svg>
  );
}
function Auth({
  initialized,
  requiresSetupToken,
  onReady,
}: {
  initialized: boolean;
  requiresSetupToken: boolean;
  onReady: () => void;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [awakening, setAwakening] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError("");
    try {
      if (!initialized && form.get("password") !== form.get("confirm"))
        throw new Error("两次输入的密码不一致");
      await api(
        initialized ? "/auth/login" : "/auth/setup",
        initialized
          ? { password: form.get("password") }
          : {
              nickname: form.get("nickname"),
              password: form.get("password"),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              attributes: {},
              setupToken: form.get("setupToken") || undefined,
            },
      );
      if (!initialized) {
        setAwakening(true);
        window.setTimeout(onReady, 1400);
      } else onReady();
    } catch (error) {
      setError((error as Error).message);
      setPending(false);
    }
  }
  return (
    <div className="auth-page">
      <div className="auth-brand">
        <Brand />
      </div>
      <div className="auth-story">
        <div className="eyebrow">LIFE EVOLUTION SYSTEM / V0.1</div>
        <h1>
          你的人生，
          <br />
          由你<span>升级。</span>
        </h1>
        <p>
          把遥远的目标变成今天的一小步。
          <br />
          记录真实成长，开启属于你的主线。
        </p>
        <Planet />
        <div className="auth-principles">
          <span>
            <ShieldCheck size={16} /> 私人成长档案
          </span>
          <span>
            <Zap size={16} /> 每一步都有回响
          </span>
        </div>
      </div>
      <div className="auth-form-wrap">
        <div className="auth-form">
          {awakening ? (
            <div className="awakening">
              <Sparkles size={42} />
              <h2>宿主初始化完成</h2>
              <p>你的成长档案已建立。旅程，从这里开始。</p>
              <Progress value={100} />
              <span className="muted">正在进入指挥中心…</span>
            </div>
          ) : (
            <>
              <span className="status-pill">
                <i /> 系统已就绪
              </span>
              <h2>{initialized ? "欢迎回来，探索者" : "建立你的初始档案"}</h2>
              <p className="muted">
                {initialized
                  ? "输入密码，继续你的成长旅程。"
                  : "不需要完美的起点。先给自己一个开始。"}
              </p>
              <form onSubmit={submit}>
                {!initialized && (
                  <label>
                    宿主昵称
                    <input
                      name="nickname"
                      placeholder="你希望被如何称呼？"
                      required
                      maxLength={24}
                      autoComplete="nickname"
                    />
                  </label>
                )}
                <label>
                  访问密码
                  <input
                    name="password"
                    type="password"
                    minLength={initialized ? 1 : 10}
                    maxLength={128}
                    required
                    placeholder={
                      initialized ? "输入你的密码" : "至少 10 位，请妥善保存"
                    }
                    autoComplete={
                      initialized ? "current-password" : "new-password"
                    }
                  />
                </label>
                {!initialized && (
                  <label>
                    确认密码
                    <input
                      name="confirm"
                      type="password"
                      required
                      placeholder="再次输入密码"
                      autoComplete="new-password"
                    />
                  </label>
                )}
                {!initialized && requiresSetupToken && (
                  <label>
                    服务器初始化口令
                    <input
                      name="setupToken"
                      type="password"
                      required
                      autoComplete="off"
                      placeholder="部署时配置的 SETUP_TOKEN"
                    />
                  </label>
                )}
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="primary wide" disabled={pending}>
                  {pending ? (
                    <LoaderCircle className="spin" size={18} />
                  ) : (
                    <Rocket size={18} />
                  )}
                  {initialized ? "进入指挥中心" : "启动我的成长旅程"}
                </button>
              </form>
              <p className="auth-note">
                <LockKeyhole size={14} />{" "}
                {initialized
                  ? "成长数据保存在当前服务器。"
                  : "当前版本为单用户系统。能力自评可在进入后完成。"}
              </p>
            </>
          )}
        </div>
      </div>
      <footer>
        EARTH ONLINE <span>每个普通的今天，都可以是新的起点。</span>
      </footer>
    </div>
  );
}

export default function App() {
  const [auth, setAuth] = useState<{
    initialized: boolean;
    user: User | null;
    requiresSetupToken: boolean;
  } | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [loadError, setLoadError] = useState("");
  const [page, setPage] = useState<Page>(validPage(location.hash.slice(1)));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [taskFilter, setTaskFilter] = useState("all");
  const [period, setPeriod] = useState(7);
  const [assessment, setAssessment] = useState<Record<string, number>>({});
  const closeModal = useCallback(() => {
    if (!busyRef.current) setModal(null);
  }, []);
  const refresh = useCallback(async () => {
    try {
      setData(await api<Dashboard>("/dashboard"));
      setLoadError("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setAuth((a) => a && { ...a, user: null });
        setData(null);
      } else throw error;
    }
  }, []);
  const load = useCallback(async () => {
    try {
      const status = await api<NonNullable<typeof auth>>("/auth/status");
      setAuth(status);
      if (status.user) await refresh();
      setLoadError("");
    } catch (error) {
      setLoadError((error as Error).message || "无法连接服务器");
    }
  }, [refresh]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const handler = () => setPage(validPage(location.hash.slice(1)));
    window.addEventListener("hashchange", handler);
    return () => window.removeEventListener("hashchange", handler);
  }, []);
  useEffect(() => {
    if (!auth?.user) return;
    const timer = setInterval(() => {
      if (!document.hidden && !busyRef.current) void refresh().catch(() => {});
    }, 60000);
    return () => clearInterval(timer);
  }, [auth?.user, refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function mutate(path: string, body: unknown, message: string) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      await api(path, body);
      await refresh();
      setToast({ text: message, error: false });
      return true;
    } catch (error) {
      setToast({ text: (error as Error).message, error: true });
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function navigate(next: Page) {
    setPage(next);
    location.hash = next;
    setMobileOpen(false);
  }
  function openAssessment() {
    setAssessment({});
    setModal("assessment");
  }
  async function submitModal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    let success = false;
    if (modal === "task")
      success = await mutate(
        "/tasks",
        {
          title: form.get("title"),
          type: form.get("type"),
          difficulty: form.get("difficulty"),
          attribute: form.get("attribute"),
          goalId: form.get("goalId") || undefined,
        },
        "新任务已加入日志",
      );
    if (modal === "goal")
      success = await mutate(
        "/goals",
        {
          title: form.get("title"),
          description: form.get("description"),
          targetDate: form.get("targetDate"),
        },
        "新的人生主线已建立",
      );
    if (modal === "reward")
      success = await mutate(
        "/rewards",
        { title: form.get("title"), cost: Number(form.get("cost")) },
        "奖励已加入商店",
      );
    if (modal === "assessment")
      success = await mutate(
        "/attributes",
        assessment,
        "自评已保存，成长经验保持独立",
      );
    if (success) setModal(null);
  }
  if (loadError)
    return (
      <div className="loading-screen">
        <Globe2 size={40} />
        <h2>暂时无法连接系统</h2>
        <p>{loadError}</p>
        <button className="primary" onClick={() => void load()}>
          重新连接
        </button>
      </div>
    );
  if (!auth)
    return (
      <div className="loading-screen">
        <Globe2 size={40} />
        <p>正在连接你的成长空间…</p>
        <LoaderCircle className="spin" />
      </div>
    );
  if (!auth.user)
    return (
      <Auth
        initialized={auth.initialized}
        requiresSetupToken={auth.requiresSetupToken}
        onReady={() => void load()}
      />
    );
  if (!data)
    return (
      <div className="loading-screen">
        <LoaderCircle className="spin" />
        <p>正在加载成长档案…</p>
      </div>
    );
  const { stats, user } = data;
  const lockedFeature = !data.features[page].unlocked
    ? data.features[page]
    : null;
  const dateLabel = new Intl.DateTimeFormat("zh-CN", {
    timeZone: user.timezone,
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
  const activeGoals = data.goals.filter((g) => g.status === "active");
  const pendingTasks = data.tasks.filter((t) => !t.completed);
  const completionRate = data.tasks.length
    ? Math.round(
        (data.tasks.filter((t) => t.completed).length / data.tasks.length) *
          100,
      )
    : 0;
  const dateTime = (date: string) =>
    new Intl.DateTimeFormat("zh-CN", {
      timeZone: user.timezone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));
  function taskRow(task: Task) {
    return (
      <div
        className={`task-row ${task.completed ? "is-complete" : ""}`}
        key={task.id}
      >
        <button
          className="task-check"
          aria-label={
            task.completed ? `撤销：${task.title}` : `完成：${task.title}`
          }
          disabled={busy}
          onClick={() =>
            void mutate(
              `/tasks/${task.id}/${task.completed ? "undo" : "complete"}`,
              {},
              task.completed
                ? "完成记录已撤销，奖励已退回"
                : `任务完成！+${task.exp} EXP · +${task.coins} 系统币`,
            )
          }
        >
          {task.completed ? <Check size={17} /> : null}
        </button>
        <div className="task-text">
          <strong>{task.title}</strong>
          <span>
            <b className={`tag ${task.type}`}>{TASK_LABELS[task.type]}</b>
            {ATTRIBUTES.find((a) => a.key === task.attribute)?.name}
            {task.goal_id && (
              <span className="task-goal">
                {" "}
                / {data!.goals.find((g) => g.id === task.goal_id)?.title}
              </span>
            )}
          </span>
        </div>
        <div className="task-reward">
          <span>
            +{task.exp} <small>EXP</small>
          </span>
          <small>
            <Coins size={12} /> {task.coins}
          </small>
        </div>
        {page === "tasks" && (
          <button
            className="icon-button archive-task"
            disabled={busy}
            aria-label={`归档：${task.title}`}
            title="归档任务，保留历史"
            onClick={() => {
              if (
                window.confirm(
                  "归档后不再显示此任务，历史记录和奖励会保留。继续吗？",
                )
              )
                void mutate(
                  `/tasks/${task.id}/archive`,
                  {},
                  "任务已归档，历史记录已保留",
                );
            }}
          >
            <Archive size={16} />
          </button>
        )}
      </div>
    );
  }
  const sectionTitle = (
    title: string,
    description: string,
    action?: ReactNode,
  ) => (
    <div className="page-heading">
      <div>
        <div className="eyebrow">YOUR GROWTH SPACE</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
  return (
    <div className="app-shell">
      {mobileOpen && (
        <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />
      )}
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <Brand />
        <div className="workspace-label">
          <i /> 个人成长空间 <span>01</span>
        </div>
        <div className="nav-caption">探索你的世界</div>
        <nav>
          {NAV.map((item) => (
            <button
              key={item.key}
              className={page === item.key ? "active" : ""}
              onClick={() => navigate(item.key)}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              {!data.features[item.key].unlocked && (
                <small className="nav-seal">
                  <LockKeyhole size={11} /> LV.
                  {data.features[item.key].requiredLevel}
                </small>
              )}
              {item.key === "tasks" && pendingTasks.length > 0 && (
                <b>{pendingTasks.length}</b>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="system-card">
            <Sparkles size={18} />
            <div>
              <strong>成长辅助系统</strong>
              <small>核心系统 · v0.1.0</small>
            </div>
            <span className="live-dot" />
          </div>
          <button
            className={page === "feedback" ? "footer-nav active" : "footer-nav"}
            onClick={() => navigate("feedback")}
          >
            <MessageSquare size={17} /> 建议与反馈
          </button>
          <button
            className={page === "settings" ? "footer-nav active" : "footer-nav"}
            onClick={() => navigate("settings")}
          >
            <Settings size={17} /> 系统设置
          </button>
          <div className="sidebar-user">
            <div className="avatar">{user.nickname.slice(0, 1)}</div>
            <div>
              <strong>{user.nickname}</strong>
              <small>LV.{stats.level} · 新的可能正在发生</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div>
            <button
              className="icon-button mobile-menu"
              aria-label="打开导航"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </button>
            <span className="breadcrumb">
              成长空间 <ChevronRight size={13} />{" "}
              <strong>
                {NAV.find((n) => n.key === page)?.label ??
                  (page === "feedback" ? "建议与反馈" : "系统设置")}
              </strong>
            </span>
          </div>
          <div className="topbar-right">
            <span className="today-date">{dateLabel}</span>
            <span className="coin-balance">
              <Coins size={16} /> {stats.coins} <small>系统币</small>
            </span>
            <div className="avatar mini">{user.nickname.slice(0, 1)}</div>
          </div>
        </header>
        <main>
          {lockedFeature && (
            <section className="panel sealed-feature">
              <LockKeyhole size={48} />
              <div className="eyebrow">SYSTEM CAPABILITY / SEALED</div>
              <h1>功能封印中</h1>
              <p>
                完成系统任务，提升至{" "}
                <strong>LV.{lockedFeature.requiredLevel}</strong> 后解锁。
              </p>
              <span>
                当前 LV.{stats.level} · {stats.levelExp}/{stats.nextLevelExp}{" "}
                EXP
              </span>
              <button className="primary" onClick={() => navigate("tasks")}>
                <Zap size={17} /> 查看系统任务
              </button>
            </section>
          )}
          {page === "dashboard" && (
            <>
              <div className="welcome-heading">
                <div className="eyebrow">
                  <span className="live-dot" /> SYSTEM ONLINE ·
                  新的一天，新的可能
                </div>
                <h1>
                  欢迎回来，{user.nickname}
                  <span>。</span>
                </h1>
                <p>不必一次改变人生。今天，向前走一步就好。</p>
              </div>
              <section className="hero">
                <div className="hero-content">
                  <span className="chapter-label">
                    <Compass size={14} /> 你的主线，由你定义
                  </span>
                  <h2>{activeGoals[0]?.title ?? "下一站，更好的自己。"}</h2>
                  <p>
                    {activeGoals[0]?.description ||
                      "把想做的事变成清晰的目标，把成长藏进每一天。"}
                  </p>
                  <button
                    className="hero-button"
                    onClick={() =>
                      activeGoals.length ? navigate("goals") : setModal("goal")
                    }
                  >
                    {activeGoals.length ? "查看人生主线" : "建立第一个目标"}
                    <ArrowRight size={17} />
                  </button>
                  <div className="hero-footer">
                    <span>CHAPTER {String(stats.level).padStart(2, "0")}</span>
                    <i />
                    {stats.totalCompleted
                      ? `已经走过 ${stats.totalCompleted} 个行动`
                      : "你的故事，刚刚开始"}
                  </div>
                </div>
                <Planet />
              </section>
              <div className="stat-grid">
                <div className="stat-card">
                  <span className="stat-icon blue">
                    <Zap />
                  </span>
                  <div>
                    <span className="stat-label">当前等级</span>
                    <strong>
                      <small>LV.</small>
                      {stats.level}
                      <em>探索者</em>
                    </strong>
                    <Progress
                      value={(stats.levelExp / stats.nextLevelExp) * 100}
                    />
                    <span className="stat-detail">
                      {stats.levelExp} / {stats.nextLevelExp} EXP
                    </span>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon mint">
                    <CheckCircle2 />
                  </span>
                  <div>
                    <span className="stat-label">今日完成</span>
                    <strong>
                      {stats.todayCompleted}
                      <small> 项任务</small>
                    </strong>
                    <span className="stat-detail">每一次行动，都值得记录</span>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon amber">
                    <Flame />
                  </span>
                  <div>
                    <span className="stat-label">连续行动</span>
                    <strong>
                      {stats.streak}
                      <small> 天</small>
                    </strong>
                    <span className="stat-detail">
                      休息之后，也可以重新出发
                    </span>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon purple">
                    <Award />
                  </span>
                  <div>
                    <span className="stat-label">已获成就</span>
                    <strong>
                      {data.achievements.filter((a) => a.unlocked).length}
                      <small> / {data.achievements.length}</small>
                    </strong>
                    <span className="stat-detail">见证那些不平凡的小事</span>
                  </div>
                </div>
              </div>
              <div className="dashboard-columns">
                <div className="dashboard-left">
                  <section className="panel tasks-panel">
                    <div className="panel-heading">
                      <h2>
                        <ListChecks size={19} /> 今日行动
                        <span className="count-badge">
                          {pendingTasks.length}
                        </span>
                      </h2>
                      <button
                        className="text-button"
                        onClick={() => setModal("task")}
                      >
                        <Plus size={15} /> 添加任务
                      </button>
                    </div>
                    {data.tasks.length ? (
                      <>
                        <div className="task-summary">
                          <span>当前任务完成度</span>
                          <strong>{completionRate}%</strong>
                        </div>
                        <Progress value={completionRate} />
                        {[
                          ...pendingTasks,
                          ...data.tasks.filter((t) => t.completed),
                        ]
                          .slice(0, 5)
                          .map(taskRow)}
                        <button
                          className="panel-footer"
                          onClick={() => navigate("tasks")}
                        >
                          查看全部任务 <ArrowRight size={14} />
                        </button>
                      </>
                    ) : (
                      <Empty icon={<ListChecks />} title="从一件小事开始">
                        添加今天想完成的任务，完成后获得经验与系统币。
                        <br />
                        <button
                          className="secondary"
                          onClick={() => setModal("task")}
                        >
                          <Plus size={15} /> 创建第一个任务
                        </button>
                      </Empty>
                    )}
                  </section>
                  <section className="panel activity-panel">
                    <div className="panel-heading">
                      <h2>
                        <Activity size={18} /> 行动足迹
                      </h2>
                      <span className="muted small-text">最近 30 天</span>
                    </div>
                    <div className="activity-grid">
                      {data.activity.map((d) => (
                        <div
                          key={d.date}
                          className={`activity-cell intensity-${Math.min(d.count, 3)}`}
                          title={`${d.date}：完成 ${d.count} 项任务`}
                          aria-label={`${d.date}，完成 ${d.count} 项任务`}
                        />
                      ))}
                    </div>
                    <div className="activity-footer">
                      <span>积累，看得见。</span>
                      <div>
                        少{" "}
                        {[0, 1, 2, 3].map((n) => (
                          <i key={n} className={`intensity-${n}`} />
                        ))}{" "}
                        多
                      </div>
                    </div>
                  </section>
                </div>
                <div className="dashboard-right">
                  <section className="panel radar-panel">
                    <div className="panel-heading">
                      <h2>
                        <RadarIcon size={18} /> 成长雷达
                      </h2>
                      <button
                        className="text-button"
                        onClick={() => navigate("growth")}
                      >
                        档案 <ChevronRight size={14} />
                      </button>
                    </div>
                    <Radar data={data.attributes} />
                    <div className="radar-note">
                      <i /> 能力自评 <span>— 表示尚未评估</span>
                    </div>
                    <button
                      className="subtle-button wide"
                      onClick={openAssessment}
                    >
                      更新我的自评 <ArrowRight size={14} />
                    </button>
                  </section>
                  <section className="next-achievement">
                    <div className="achievement-symbol">
                      <Award size={27} />
                    </div>
                    <div>
                      <span className="eyebrow">下一个里程碑</span>
                      <h3>
                        {data.achievements.find((a) => !a.unlocked)?.name ??
                          "你的坚持，已被看见"}
                      </h3>
                      <p>
                        {data.achievements.find((a) => !a.unlocked)
                          ?.description ?? "所有基础成就已解锁"}
                      </p>
                    </div>
                    <ChevronRight size={17} />
                  </section>
                </div>
              </div>
            </>
          )}
          {page === "tasks" && (
            <>
              {sectionTitle(
                "把想法，变成行动。",
                "主线指引方向，日常积累力量。任务奖励按创建时的规则固定。",
                <button className="primary" onClick={() => setModal("task")}>
                  <Plus size={17} /> 新建任务
                </button>,
              )}
              <div className="tabs">
                {[
                  ["all", "全部任务"],
                  ["main", "主线"],
                  ["side", "支线"],
                  ["daily", "日常"],
                  ["done", "已完成"],
                ].map(([key, label]) => (
                  <button
                    className={taskFilter === key ? "active" : ""}
                    key={key}
                    onClick={() => setTaskFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <section className="panel">
                {data.tasks
                  .filter(
                    (t) =>
                      taskFilter === "all" ||
                      (taskFilter === "done"
                        ? t.completed
                        : t.type === taskFilter),
                  )
                  .map(taskRow)}
                {!data.tasks.some(
                  (t) =>
                    taskFilter === "all" ||
                    (taskFilter === "done"
                      ? t.completed
                      : t.type === taskFilter),
                ) && (
                  <Empty icon={<ListChecks />} title="这里还没有任务">
                    给今天一个明确的小目标。
                    <br />
                    <button
                      className="secondary"
                      onClick={() => setModal("task")}
                    >
                      添加任务
                    </button>
                  </Empty>
                )}
              </section>
              <div className="info-note">
                <CircleHelp size={17} />
                <span>
                  日常任务按 {user.timezone}{" "}
                  每日重置。主线、支线完成后保持完成。撤销会退回经验与系统币；奖励币已消费且余额不足时不能撤销。
                </span>
              </div>
            </>
          )}
          {page === "goals" && (
            <>
              {sectionTitle(
                "每段旅程，都有方向。",
                "写下你真正想实现的事情，再用任务一步步靠近。",
                <button className="primary" onClick={() => setModal("goal")}>
                  <Plus size={17} /> 新建目标
                </button>,
              )}
              <div className="goal-grid">
                {data.goals.map((g, i) => (
                  <article
                    className={`panel goal-card ${g.status === "completed" ? "goal-done" : ""}`}
                    key={g.id}
                  >
                    <div className="goal-top">
                      <span className="chapter-label">
                        <Compass size={14} /> 主线{" "}
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="tag">
                        {g.status === "completed" ? "已达成" : "进行中"}
                      </span>
                    </div>
                    <h2>{g.title}</h2>
                    <p>
                      {g.description ||
                        "为这个目标安排一个行动，让改变开始发生。"}
                    </p>
                    <div className="goal-progress">
                      <span>关联任务（每日任务按今日状态）</span>
                      <strong>
                        {g.done} / {g.total}
                      </strong>
                    </div>
                    <Progress value={g.total ? (g.done / g.total) * 100 : 0} />
                    <div className="goal-footer">
                      <span>
                        {g.target_date
                          ? `目标日期 ${g.target_date}`
                          : "按自己的节奏前进"}
                      </span>
                      {g.status === "active" && (
                        <button
                          disabled={busy}
                          className="text-button"
                          onClick={() => {
                            if (
                              window.confirm(
                                "确认这个人生目标已经达成？关联任务和历史将保留。",
                              )
                            )
                              void mutate(
                                `/goals/${g.id}/finish`,
                                {},
                                "恭喜，你完成了一条人生主线！",
                              );
                          }}
                        >
                          标记达成 <Check size={14} />
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              {!data.goals.length && (
                <section className="panel">
                  <Empty title="你想去哪里？">
                    从一个可描述、可验证的目标开始。
                    <br />
                    <button
                      className="secondary"
                      onClick={() => setModal("goal")}
                    >
                      建立人生主线
                    </button>
                  </Empty>
                </section>
              )}
            </>
          )}
          {page === "growth" && !lockedFeature && (
            <>
              {sectionTitle(
                "成长，有迹可循。",
                "能力自评记录你的判断；练习经验记录你的行动。两者不会自动换算。",
                <button className="primary" onClick={openAssessment}>
                  <Plus size={17} /> 记录新自评
                </button>,
              )}
              <div className="growth-layout">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>核心维度</h2>
                    <span className="tag">自评 · 0–100</span>
                  </div>
                  <Radar data={data.attributes} />
                  <p className="muted centered">
                    没有评分的维度显示为 —，不代表能力为零。
                  </p>
                </section>
                <section className="panel attribute-list">
                  {data.attributes.map((a) => (
                    <div className="attribute-row" key={a.key}>
                      <div>
                        <strong>{a.name}</strong>
                        <small>
                          {a.assessedAt
                            ? `最近自评 ${dateTime(a.assessedAt)}`
                            : "尚未记录自评"}
                        </small>
                      </div>
                      <div className="attribute-score">
                        {a.score ?? "—"}
                        {a.previous !== null && a.score !== null && (
                          <small
                            className={
                              a.score - a.previous >= 0 ? "positive" : "muted"
                            }
                          >
                            {a.score - a.previous >= 0 ? "+" : ""}
                            {a.score - a.previous}
                          </small>
                        )}
                      </div>
                      <span className="practice">
                        {a.practice} <small>练习 EXP</small>
                      </span>
                    </div>
                  ))}
                </section>
              </div>
            </>
          )}
          {page === "skills" && !lockedFeature && (
            <>
              {sectionTitle(
                "把能力，连成路径。",
                "程序员路线 · 熟练度由你自评。前置技能达到入门后，下一节点开放。",
              )}
              <div className="skill-route">
                {data.skills.map((skill, i) => (
                  <article
                    className={`panel skill-card ${!skill.available ? "locked" : ""}`}
                    key={skill.key}
                  >
                    <div className="skill-number">
                      {skill.available ? (
                        String(i + 1).padStart(2, "0")
                      ) : (
                        <LockKeyhole size={19} />
                      )}
                    </div>
                    <div className="skill-body">
                      <span className="eyebrow">
                        {skill.level
                          ? `熟练度 ${skill.level} / 5`
                          : skill.available
                            ? "可以开始探索"
                            : "等待前置技能"}
                      </span>
                      <h2>{skill.name}</h2>
                      <p>{skill.description}</p>
                      <div className="skill-pips">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <i
                            className={skill.level >= n ? "filled" : ""}
                            key={n}
                          />
                        ))}
                      </div>
                    </div>
                    <label className="skill-select">
                      自评等级
                      <select
                        disabled={!skill.available || busy}
                        value={skill.level}
                        onChange={(e) =>
                          void mutate(
                            `/skills/${skill.key}`,
                            { level: Number(e.target.value) },
                            "技能熟练度已更新",
                          )
                        }
                      >
                        {[
                          "尚未开始",
                          "入门",
                          "基础",
                          "熟练",
                          "进阶",
                          "深入掌握",
                        ].map((label, index) => (
                          <option value={index} key={index}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                ))}
              </div>
              <div className="info-note">
                <BookOpen size={18} />{" "}
                当前提供一条基础路线。等级代表个人学习记录，不作为专业认证。
              </div>
            </>
          )}
          {page === "achievements" && !lockedFeature && (
            <>
              {sectionTitle(
                "每个突破，都值得被铭记。",
                "成就在完成任务时自动解锁；历史荣誉保留，不附加可重复刷取的奖励。",
              )}
              <div className="achievement-grid">
                {data.achievements.map((a, i) => (
                  <article
                    className={`panel achievement-card ${a.unlocked ? "unlocked" : ""}`}
                    key={a.key}
                  >
                    <span className={`medal medal-${i}`}>
                      <Award size={44} />
                    </span>
                    <span className="eyebrow">
                      {a.unlocked ? "ACHIEVEMENT UNLOCKED" : "等待你的故事"}
                    </span>
                    <h2>{a.name}</h2>
                    <p>{a.description}</p>
                    <Progress
                      value={a.unlocked ? 100 : (a.progress / a.target) * 100}
                    />
                    <small>
                      {a.unlockedAt
                        ? `获得于 ${dateTime(a.unlockedAt)}`
                        : `${a.progress} / ${a.target} 次有效完成`}
                    </small>
                  </article>
                ))}
              </div>
            </>
          )}
          {page === "rewards" && !lockedFeature && (
            <>
              {sectionTitle(
                "认真成长，也好好奖励自己。",
                "用行动积累系统币，为自己兑换一点生活的甜。实物与活动由你自行兑现。",
                <button className="primary" onClick={() => setModal("reward")}>
                  <Plus size={17} /> 添加奖励
                </button>,
              )}
              <div className="wallet-banner">
                <Coins size={28} />
                <div>
                  <span>当前可用系统币</span>
                  <strong>
                    {stats.coins}
                    <small> COINS</small>
                  </strong>
                </div>
                <p>
                  奖励不是终点，
                  <br />
                  是下一次出发的能量。
                </p>
              </div>
              <div className="reward-grid">
                {data.rewards.map((reward, i) => (
                  <article className="panel reward-card" key={reward.id}>
                    <div className={`reward-art art-${i % 3}`}>
                      <Gift size={42} />
                      <span>FOR YOURSELF</span>
                    </div>
                    <h3>{reward.title}</h3>
                    <div>
                      <span className="price">
                        <Coins size={16} />
                        {reward.cost}
                      </span>
                      <button
                        className="secondary"
                        disabled={busy || stats.coins < reward.cost}
                        onClick={() => {
                          if (
                            window.confirm(
                              `使用 ${reward.cost} 系统币兑换「${reward.title}」？兑换后会记录消费。`,
                            )
                          )
                            void mutate(
                              `/rewards/${reward.id}/redeem`,
                              { requestKey: crypto.randomUUID() },
                              "兑换成功，记得兑现给自己的奖励！",
                            );
                        }}
                      >
                        {stats.coins >= reward.cost ? "兑换奖励" : "继续积累"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <section className="panel history-panel">
                <div className="panel-heading">
                  <h2>兑换记录</h2>
                  <span className="muted">{data.redemptions.length} 次</span>
                </div>
                {data.redemptions.length ? (
                  data.redemptions.map((r) => (
                    <div className="history-row" key={r.id}>
                      <Gift size={18} />
                      <strong>{r.title}</strong>
                      <span>{dateTime(r.created_at)}</span>
                      <b>−{r.cost}</b>
                    </div>
                  ))
                ) : (
                  <p className="muted centered padding">
                    你的第一次奖励，正在路上。
                  </p>
                )}
              </section>
            </>
          )}
          {page === "reports" && !lockedFeature && (
            <>
              {sectionTitle(
                "停下来，看看走过的路。",
                "根据真实记录生成的统计复盘，不使用 AI 推断。",
              )}
              <div className="tabs">
                {[
                  [1, "日报"],
                  [7, "周报"],
                  [30, "月报"],
                ].map(([days, label]) => (
                  <button
                    key={days}
                    className={period === days ? "active" : ""}
                    onClick={() => setPeriod(Number(days))}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Report
                data={data}
                period={period}
                onCreate={() => setModal("task")}
              />
            </>
          )}
          {page === "feedback" && (
            <>
              {sectionTitle(
                "一起让系统，变得更好。",
                "建议与问题保存在本服务器中，可随个人数据导出。当前没有自动发送给开发者。",
              )}
              <section className="panel feedback-form">
                <h2>记录一个想法</h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const element = e.currentTarget,
                      form = new FormData(element);
                    if (
                      await mutate(
                        "/feedback",
                        {
                          type: form.get("type"),
                          content: form.get("content"),
                        },
                        "反馈已记录",
                      )
                    )
                      element.reset();
                  }}
                >
                  <label>
                    反馈类型
                    <select name="type">
                      <option value="suggestion">功能建议</option>
                      <option value="bug">问题反馈</option>
                    </select>
                  </label>
                  <label>
                    具体内容
                    <textarea
                      name="content"
                      required
                      minLength={3}
                      maxLength={2000}
                      rows={5}
                      placeholder="你希望改进什么？如果遇到问题，可以描述操作步骤。"
                    />
                  </label>
                  <button className="primary" disabled={busy}>
                    <MessageSquare size={16} /> 保存反馈
                  </button>
                </form>
              </section>
              <section className="panel history-panel">
                <div className="panel-heading">
                  <h2>我的反馈</h2>
                </div>
                {data.feedback.length ? (
                  data.feedback.map((f) => (
                    <article className="feedback-item" key={f.id}>
                      <div>
                        <span className="tag">
                          {f.type === "bug" ? "问题" : "建议"}
                        </span>
                        <span className="muted">
                          已记录 · {dateTime(f.created_at)}
                        </span>
                      </div>
                      <p>{f.content}</p>
                    </article>
                  ))
                ) : (
                  <p className="centered muted padding">还没有反馈记录。</p>
                )}
              </section>
            </>
          )}
          {page === "settings" && (
            <>
              {sectionTitle(
                "你的空间，你来掌控。",
                "保留成长记录的所有权，也保留自己的节奏。",
              )}
              <section className="panel settings-panel">
                <div className="setting-row">
                  <div>
                    <h3>宿主档案</h3>
                    <p>
                      {user.nickname} · {user.timezone}
                    </p>
                  </div>
                  <span className="tag">单用户空间</span>
                </div>
                <div className="setting-row">
                  <div>
                    <h3>导出个人数据</h3>
                    <p>
                      下载目标、任务、成长流水、自评、成就与兑换记录。不包含密码和登录凭证。
                    </p>
                  </div>
                  <a className="secondary" href="/api/export" download>
                    <ArrowDownToLine size={17} /> 导出 JSON
                  </a>
                </div>
                <div className="setting-row">
                  <div>
                    <h3>AI 与桌宠</h3>
                    <p>
                      计划在后续阶段接入。当前不会向任何模型服务发送个人数据。
                    </p>
                  </div>
                  <span className="tag">尚未接入</span>
                </div>
                <div className="setting-row">
                  <div>
                    <h3>当前版本</h3>
                    <p>Earth Online · 核心成长系统 0.1.0</p>
                  </div>
                  <ShieldCheck size={21} />
                </div>
                <div className="setting-row">
                  <div>
                    <h3>退出登录</h3>
                    <p>数据保留在服务器，下次登录继续成长。</p>
                  </div>
                  <button
                    className="secondary"
                    onClick={async () => {
                      try {
                        await api("/auth/logout", {});
                        setData(null);
                        setAuth({ ...auth, user: null });
                      } catch (e) {
                        setToast({ text: (e as Error).message, error: true });
                      }
                    }}
                  >
                    <LogOut size={16} /> 退出登录
                  </button>
                </div>
              </section>
            </>
          )}
          <footer className="main-footer">
            <span>
              <Globe2 size={13} /> EARTH ONLINE
            </span>
            <span>按照自己的节奏，成为想成为的人。</span>
            <span>v0.1.0</span>
          </footer>
        </main>
      </div>
      {toast && (
        <div
          className={`toast ${toast.error ? "error" : ""}`}
          role={toast.error ? "alert" : "status"}
        >
          {toast.error ? <CircleHelp size={19} /> : <CheckCircle2 size={19} />}
          <span>{toast.text}</span>
          <button
            className="icon-button"
            aria-label="关闭提示"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {modal && (
        <Modal
          title={
            {
              task: "新建成长任务",
              goal: "建立人生主线",
              reward: "添加我的奖励",
              assessment: "记录能力自评",
            }[modal]
          }
          onClose={closeModal}
        >
          <form onSubmit={submitModal}>
            {modal === "task" && (
              <>
                <label>
                  任务名称
                  <input
                    name="title"
                    required
                    maxLength={160}
                    placeholder="例如：学习 Python 30 分钟"
                  />
                </label>
                <div className="form-columns">
                  <label>
                    任务类型
                    <select name="type" defaultValue="daily">
                      {Object.entries(TASK_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                          {key === "daily" ? " · 每日重复" : " · 一次性"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    投入难度
                    <select name="difficulty" defaultValue="normal">
                      {Object.entries(DIFFICULTY_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  成长方向
                  <select name="attribute">
                    {ATTRIBUTES.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  关联目标
                  <select name="goalId">
                    <option value="">暂不关联</option>
                    {activeGoals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="form-hint">
                  轻量 / 标准 / 挑战任务分别奖励 5 / 10 / 20
                  系统币。任务完成只增加练习经验，不改变能力自评。
                </p>
              </>
            )}
            {modal === "goal" && (
              <>
                <label>
                  目标名称
                  <input
                    name="title"
                    required
                    maxLength={160}
                    placeholder="例如：独立完成我的第一个项目"
                  />
                </label>
                <label>
                  成功是什么样子？
                  <textarea
                    name="description"
                    rows={4}
                    maxLength={2000}
                    placeholder="写下具体成果与衡量标准…"
                  />
                </label>
                <label>
                  目标日期（可选）
                  <input name="targetDate" type="date" />
                </label>
              </>
            )}
            {modal === "reward" && (
              <>
                <label>
                  奖励名称
                  <input
                    name="title"
                    required
                    maxLength={160}
                    placeholder="例如：一个自由安排的下午"
                  />
                </label>
                <label>
                  所需系统币
                  <input
                    name="cost"
                    type="number"
                    required
                    min={1}
                    max={100000}
                    defaultValue={50}
                  />
                </label>
                <p className="form-hint">
                  兑换会扣除系统币并保存历史，实物与活动由你自己安排。
                </p>
              </>
            )}
            {modal === "assessment" && (
              <>
                <p className="form-hint">
                  按当前感受填写
                  0–100。只保存你修改的项；留空表示暂不评估。这是自评，不是客观能力检测。
                </p>
                <div className="assessment-fields">
                  {data.attributes.map((a) => (
                    <label key={a.key}>
                      {a.name}
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        placeholder={
                          a.score === null ? "待评估" : String(a.score)
                        }
                        value={assessment[a.key] ?? ""}
                        onChange={(e) => {
                          const value = e.target.value;
                          setAssessment((previous) => {
                            const next = { ...previous };
                            if (value === "") delete next[a.key];
                            else next[a.key] = Number(value);
                            return next;
                          });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={closeModal}
                disabled={busy}
              >
                取消
              </button>
              <button
                className="primary"
                disabled={
                  busy ||
                  (modal === "assessment" && !Object.keys(assessment).length)
                }
              >
                {busy ? (
                  <LoaderCircle className="spin" size={16} />
                ) : (
                  <Check size={16} />
                )}
                保存
                {modal === "assessment"
                  ? "自评"
                  : modal === "task"
                    ? "任务"
                    : modal === "goal"
                      ? "目标"
                      : "奖励"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Report({
  data,
  period,
  onCreate,
}: {
  data: Dashboard;
  period: number;
  onCreate: () => void;
}) {
  const days = data.activity.slice(-period),
    count = days.reduce((sum, d) => sum + d.count, 0),
    exp = days.reduce((sum, d) => sum + d.exp, 0),
    active = days.filter((d) => d.count > 0).length;
  const best = [...data.attributes].sort((a, b) => b.practice - a.practice)[0];
  const assessed = data.attributes.filter((a) => a.score !== null);
  return (
    <>
      <div className="report-summary">
        <div>
          <span className="eyebrow">
            {days[0].date} — {data.today}
          </span>
          <h2>{count ? "行动留下了痕迹。" : "给这段时间，一个新的开始。"}</h2>
          <p>
            {count
              ? `这段时间，你在 ${active} 天里完成了 ${count} 次任务。每一次投入，都在为未来积累。`
              : "还没有完成记录。选一件足够小的事情，从今天开始。"}
          </p>
        </div>
        <BookOpen size={48} />
      </div>
      <div className="report-stats">
        <div>
          <span>完成任务</span>
          <strong>
            {count}
            <small> 次</small>
          </strong>
        </div>
        <div>
          <span>净增长经验</span>
          <strong>
            {exp}
            <small> EXP</small>
          </strong>
        </div>
        <div>
          <span>行动天数</span>
          <strong>
            {active}
            <small> / {period} 天</small>
          </strong>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>行动分布</h2>
          <span className="muted small-text">每日完成任务数</span>
        </div>
        <div className="bar-chart">
          {days.map((d) => (
            <div className="bar-column" key={d.date}>
              <span>{d.count || ""}</span>
              <div className="bar-track">
                <div
                  style={{
                    height: `${Math.max(2, (d.count / Math.max(1, ...days.map((day) => day.count))) * 100)}%`,
                  }}
                />
              </div>
              <small>{d.date.slice(5)}</small>
            </div>
          ))}
        </div>
      </section>
      <div className="report-notes">
        <article className="panel">
          <span className="stat-icon mint">
            <TrendingUp />
          </span>
          <h3>你的积累</h3>
          <p>
            {best.practice
              ? `截至目前，${best.name}累计练习经验最多：${best.practice} EXP。可以通过作品或测验验证这些投入的实际效果。`
              : "完成任务后，这里会展示你积累最多的成长方向。"}
          </p>
        </article>
        <article className="panel">
          <span className="stat-icon blue">
            <Target />
          </span>
          <h3>下一小步</h3>
          <p>
            {count
              ? "回看完成的任务：哪一项最接近主线目标？下一周期可以优先安排同类行动。"
              : "先设定一个 15 分钟内能完成的任务。小到可以开始，比大到难以行动更有帮助。"}
          </p>
          <button className="text-button" onClick={onCreate}>
            安排一个行动 <ArrowRight size={14} />
          </button>
        </article>
      </div>
      <div className="info-note">
        <CircleHelp size={17} />
        <span>
          当前有 {assessed.length}{" "}
          项能力自评。能力变化请在成长档案查看相邻自评记录；本报告不把练习次数换算成能力增长。
        </span>
      </div>
    </>
  );
}
