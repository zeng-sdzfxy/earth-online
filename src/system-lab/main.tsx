import DestinyPortrait from "../ui/DestinyPortrait.tsx";
import {
  StrictMode,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Check,
  CheckCheck,
  ChevronRight,
  Coins,
  Compass,
  Cpu,
  Crown,
  Crosshair,
  Eye,
  Fingerprint,
  Flame,
  Focus,
  Footprints,
  Gem,
  Heart,
  Hexagon,
  ListChecks,
  Menu,
  Orbit,
  Play,
  Plus,
  RotateCcw,
  ScanLine,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
const CharacterScene = lazy(() => import("./CharacterScene.tsx"));
import {
  THEMES,
  createDemo,
  completeTask,
  undoTask,
  addTask,
  stats,
  parseTheme,
  type Theme,
  type Group,
  type Effects,
  type Show,
  type Task,
} from "./state.ts";
import "./lab.css";

type Page = "dashboard" | "tasks" | "effects";
type Modal =
  | { kind: "task"; task: Task }
  | { kind: "form"; group: Group }
  | { kind: "reset" }
  | { kind: "show"; show: Show; serial: number }
  | null;
const icons = [
  BookOpen,
  Cpu,
  Brain,
  Zap,
  Footprints,
  Activity,
  Heart,
  Compass,
  Coins,
];
const showNames = {
  awakening: "天赋觉醒",
  level: "等级突破",
  achievement: "成就解锁",
};
const groupNames = {
  week: "本周任务",
  personal: "个人安排",
  action: "登记行动",
};
const shows = {
  awakening: {
    label: "洞察者",
    sub: "从细微之处，发现成长的线索。",
    tag: "天赋演示 · 不重新抽取真实天赋",
    icon: Eye,
  },
  level: {
    label: "LV.13",
    sub: "每一个微小的行动，都算数。",
    tag: "升级演示 · 不改变示例经验与余额",
    icon: Orbit,
  },
  achievement: {
    label: "知行合一",
    sub: "把一个想法，变成一次真实的行动。",
    tag: "成就演示 · 不写入正式荣誉",
    icon: Trophy,
  },
};

function Sigil({ small = false }: { small?: boolean }) {
  return (
    <svg
      className={small ? "sigil small" : "sigil"}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
    >
      <path d="M40 4 71 22v36L40 76 9 58V22Z" />
      <path d="m40 15 22 25-22 25-22-25Z" />
      <circle cx="40" cy="40" r="11" />
      <path d="M40 2v18m0 40v18M2 40h17m42 0h17" />
    </svg>
  );
}
function PanelHead({
  icon,
  title,
  meta,
}: {
  icon: ReactNode;
  title: string;
  meta?: string;
}) {
  return (
    <div className="panel-head">
      <span>
        {icon}
        {title}
      </span>
      {meta && <small>{meta}</small>}
    </div>
  );
}
function Dialog({
  children,
  onClose,
  show,
}: {
  children: ReactNode;
  onClose: () => void;
  show: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>("input")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`lab-dialog ${show ? "show-dialog" : ""}`}
      aria-labelledby="dialog-title"
      onCancel={onClose}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const targets = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>(
            "button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href]",
          ),
        ).filter((el) => el.checkVisibility());
        const first = targets[0],
          last = targets.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        className="dialog-close icon-button"
        aria-label={show ? "跳过演出" : "关闭弹窗"}
        onClick={onClose}
      >
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}

function App() {
  const [theme, setTheme] = useState<Theme>(() =>
    parseTheme(new URLSearchParams(location.search).get("theme")),
  );
  const [entered, setEntered] = useState(false);
  const [page, setPage] = useState<Page>("dashboard");
  const [group, setGroup] = useState<Group>("week");
  const [demo, setDemo] = useState(createDemo);
  const [selected, setSelected] = useState("learning");
  const [pulse, setPulse] = useState(0);
  const [resetView, setResetView] = useState(0);
  const [effects, setEffects] = useState<Effects>(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? "static" : "full",
  );
  const [sound, setSound] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [lastShow, setLastShow] = useState<Show>("awakening");
  const [notice, setNotice] = useState(
    "三种风格，同一份成长档案。请选择你喜欢的系统。",
  );
  const [mobileNav, setMobileNav] = useState(false);
  const [formError, setFormError] = useState("");
  const serial = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  const titleFocus = useRef<HTMLHeadingElement>(null);
  const values = stats(demo),
    variant = THEMES[theme];
  const Scene = theme === "c" ? DestinyPortrait : CharacterScene;
  const ability = demo.abilities.find((a) => a.key === selected)!;
  const completed = demo.tasks.filter(
    (t) => t.group === "week" && t.done,
  ).length;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      if (media.matches) setEffects("static");
    };
    media.addEventListener("change", change);
    return () => {
      media.removeEventListener("change", change);
      void audio.current?.close();
    };
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("theme", theme);
    history.replaceState(null, "", url);
    document.documentElement.dataset.labTheme = theme;
  }, [theme]);
  useEffect(() => {
    if (modal?.kind !== "show" || effects === "static") return;
    const timer = setTimeout(() => setModal(null), 6000);
    return () => clearTimeout(timer);
  }, [modal, effects]);
  function chime() {
    if (!sound) return;
    try {
      audio.current ??= new AudioContext();
      const ctx = audio.current;
      void ctx.resume();
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.025, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
      [523.25, 783.99].forEach((frequency, i) => {
        const oscillator = ctx.createOscillator();
        oscillator.frequency.value = frequency;
        oscillator.connect(gain);
        oscillator.start(ctx.currentTime + i * 0.12);
        oscillator.stop(ctx.currentTime + 0.7);
        oscillator.onended = () => {
          oscillator.disconnect();
          if (i === 1) gain.disconnect();
        };
      });
    } catch {
      setNotice("当前浏览器不支持音效，其他演出仍可正常使用。");
    }
  }
  function play(show: Show) {
    setLastShow(show);
    setModal({ kind: "show", show, serial: ++serial.current });
    chime();
  }
  function navigate(next: Page) {
    setPage(next);
    setMobileNav(false);
    requestAnimationFrame(() => titleFocus.current?.focus());
  }
  function finish(task: Task) {
    if (task.done) {
      setDemo((s) => undoTask(s, task.id));
      setNotice(`已撤销「${task.title}」，示例 EXP 与系统币一并扣回。`);
    } else {
      const next = completeTask(demo, task.id);
      setDemo(next);
      setNotice(
        `任务完成 · +${task.exp} EXP · +${task.coins} 系统币（仅示例）`,
      );
      chime();
      if (stats(next).level > values.level) play("level");
    }
  }
  function submitTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (modal?.kind !== "form") return;
    const title = String(new FormData(e.currentTarget).get("title") ?? "");
    if (!title.trim()) {
      setFormError("请填写行动名称。");
      return;
    }
    setDemo((s) => addTask(s, modal.group, title, crypto.randomUUID()));
    setNotice("示例已添加，尚未结算奖励。关闭网页后不保留。");
    setModal(null);
    setFormError("");
  }
  function taskCard(task: Task, compact = false) {
    return (
      <article
        className={`task-card ${task.done ? "is-done" : ""} ${compact ? "compact-task" : ""}`}
        key={task.id}
      >
        <div className="task-mark">
          {task.done ? <CheckCheck size={21} /> : <Target size={21} />}
        </div>
        <div className="task-copy">
          <span className="task-direction">
            {task.direction} · {task.done ? "已完成" : "待行动"}
          </span>
          <button
            className="task-title"
            onClick={() => setModal({ kind: "task", task })}
          >
            {task.title}
          </button>
          {!compact && <p>{task.detail}</p>}
          <div className="task-reward">
            <span>
              <Zap size={12} />
              {task.exp} EXP
            </span>
            <span>
              <Coins size={12} />
              {task.coins} 系统币
            </span>
          </div>
        </div>
        <button
          className={task.done ? "button subtle" : "button task-complete"}
          aria-label={`${task.done ? "撤销" : "完成"}：${task.title}`}
          onClick={() => finish(task)}
        >
          {task.done ? <RotateCcw size={15} /> : <Check size={15} />}
          <span>{task.done ? "撤销" : "完成"}</span>
        </button>
      </article>
    );
  }
  const settings = (
    <div className="quick-settings">
      <label className="effect-label">
        <Activity size={14} />
        <span className="sr-only">动态效果</span>
        <select
          aria-label="动态效果"
          value={effects}
          onChange={(e) => setEffects(e.target.value as Effects)}
        >
          <option value="full">完整效果</option>
          <option value="lite">轻量效果</option>
          <option value="static">静态模式</option>
        </select>
      </label>
      <button
        className="icon-button"
        aria-label={sound ? "关闭音效" : "开启音效"}
        aria-pressed={sound}
        onClick={() => setSound((s) => !s)}
      >
        {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
    </div>
  );
  return (
    <div
      className={`lab theme-${theme} ${!entered ? "at-portal" : ""}`}
      data-theme={theme}
      data-effects={effects}
    >
      <div className="space-noise" aria-hidden="true" />
      <div className="comparison-bar">
        <div className="lab-label">
          <span className="live-dot" />
          视觉实验室 <span className="demo-badge">独立演示</span>
        </div>
        <div className="theme-options" role="group" aria-label="风格选择">
          {(Object.keys(THEMES) as Theme[]).map((t) => (
            <button
              key={t}
              aria-pressed={theme === t}
              className={`theme-choice ${theme === t ? "selected" : ""}`}
              onClick={() => setTheme(t)}
            >
              <span className="theme-letter">{t.toUpperCase()}</span>
              <span>
                <strong>{THEMES[t].name}</strong>
                <small>{THEMES[t].genre}</small>
              </span>
              {theme === t && <Check size={15} />}
            </button>
          ))}
        </div>
        {settings}
      </div>
      {!entered ? (
        <main className="portal">
          <div className="portal-copy">
            <div className="eyebrow">
              <span />
              EARTH ONLINE / PERSONAL SYSTEM
            </div>
            <div className="portal-kicker">地球 Online</div>
            <h1>
              {variant.name}
              <span>
                你的故事，
                <br />
                从此刻开始。
              </span>
            </h1>
            <p>
              {variant.subtitle}
              <br />
              把现实中的每一次成长，变成看得见的力量。
            </p>
            <button
              className="button primary enter-button"
              onClick={() => {
                setEntered(true);
                setNotice("已进入独立演示，所有数值均为示例。");
              }}
            >
              进入系统 <ArrowRight size={20} />
            </button>
            <div className="portal-note">
              <Shield size={14} />
              无需登录 · 不连接正式数据 · 无 AI 调用
            </div>
          </div>
          <div className="portal-visual">
            <div className="portal-orbit" aria-hidden="true" />
            <div className="portal-scene">
              <Scene
                theme={theme}
                effects={effects}
                region="chest"
                pulse={pulse}
                reset={resetView}
              />
            </div>
            <div className="portal-floating top">
              <Fingerprint size={20} />
              <span>
                身份载体已就绪<small>DEMO HOST / 012</small>
              </span>
            </div>
            <div className="portal-floating bottom">
              <Sparkles size={20} />
              <span>
                无限可能，等待唤醒<small>AWAITING YOUR FIRST MOVE</small>
              </span>
            </div>
            <span className="scene-footnote">完整骨骼角色 · 左右拖动查看</span>
          </div>
          <div className="portal-footer">
            <Sigil small />
            <span>为现实成长，构建另一种界面。</span>
            <span>
              选择上方 A / B / C，体验三种系统世界 <ArrowDown size={13} />
            </span>
          </div>
        </main>
      ) : (
        <div className="workspace">
          <aside className={`system-rail ${mobileNav ? "open" : ""}`}>
            <button
              className="rail-brand"
              aria-label="返回系统入口"
              onClick={() => setEntered(false)}
            >
              <Sigil small />
              <span>
                地球<span>ONLINE</span>
              </span>
            </button>
            <nav aria-label="演示导航">
              {(
                [
                  { key: "dashboard", label: "指挥中心", icon: Hexagon },
                  { key: "tasks", label: "任务系统", icon: ListChecks },
                  { key: "effects", label: "演出控制台", icon: Sparkles },
                ] as const
              ).map((n) => (
                <button
                  key={n.key}
                  className={page === n.key ? "active" : ""}
                  aria-current={page === n.key ? "page" : undefined}
                  onClick={() => navigate(n.key)}
                >
                  <n.icon size={21} />
                  <span>{n.label}</span>
                  <ChevronRight size={13} />
                </button>
              ))}
            </nav>
            <div className="rail-bottom">
              <span className="rail-rule" />
              <button
                aria-label="恢复初始示例"
                onClick={() => setModal({ kind: "reset" })}
              >
                <RotateCcw size={19} />
                <span>恢复示例</span>
              </button>
              <span className="version">DESIGN STUDY / 01</span>
            </div>
          </aside>
          <div className="main-workspace">
            <header className="workspace-top">
              <div className="workspace-heading">
                <button
                  className="icon-button mobile-menu"
                  aria-label={mobileNav ? "关闭导航" : "打开导航"}
                  aria-expanded={mobileNav}
                  onClick={() => setMobileNav((s) => !s)}
                >
                  <Menu size={20} />
                </button>
                <span className="edition-label">{variant.en}</span>
                <span className="crumb-divider">/</span>
                <h1 ref={titleFocus} tabIndex={-1}>
                  {page === "dashboard"
                    ? "指挥中心"
                    : page === "tasks"
                      ? "任务系统"
                      : "演出控制台"}
                </h1>
              </div>
              <div className="system-state">
                <span className="live-dot" />
                示例运行中{" "}
                <span className="top-coins">
                  <Coins size={15} />
                  <b data-testid="coins">{values.coins.toLocaleString()}</b>
                </span>
              </div>
            </header>
            <main className="workspace-content">
              <div className="welcome-line">
                <div>
                  <span className="eyebrow">
                    {theme === "c"
                      ? "修行有迹 · 来日可期"
                      : "REAL LIFE. EXTRAORDINARY GROWTH."}
                  </span>
                  <h2>
                    {page === "dashboard"
                      ? "欢迎回来，探索者。"
                      : page === "tasks"
                        ? "今天，也向前一步。"
                        : "让成长，拥有仪式感。"}
                  </h2>
                </div>
                <span className="workspace-caption">
                  {page === "dashboard"
                    ? "你正在塑造的，是未来的自己。"
                    : page === "tasks"
                      ? "行动是真正的经验来源。"
                      : "演出仅供选型，不会改变任何奖励。"}
                </span>
              </div>
              {page === "dashboard" && (
                <div className="overview-grid">
                  <section className="panel profile-panel">
                    <PanelHead
                      icon={<Fingerprint size={16} />}
                      title="宿主档案"
                      meta="HOST 012"
                    />
                    <div className="identity-emblem">
                      <Sigil />
                      <span className="identity-orbit" />
                    </div>
                    <div className="identity-name">
                      <span>示例宿主</span>
                      <h3>探索者 · 林</h3>
                      <div className="title-pill">
                        <Crown size={13} />
                        星途行者
                      </div>
                    </div>
                    <div className="level-block">
                      <div>
                        <span>成长等级</span>
                        <strong data-testid="level">LV.{values.level}</strong>
                      </div>
                      <div
                        className="exp-track"
                        role="progressbar"
                        aria-label="等级经验"
                        aria-valuemin={0}
                        aria-valuemax={300}
                        aria-valuenow={values.exp}
                      >
                        <i style={{ width: `${values.exp / 3}%` }} />
                      </div>
                      <div className="exp-caption">
                        <span>等级经验 EXP</span>
                        <b>
                          {values.exp} / {values.next}
                        </b>
                      </div>
                    </div>
                    <div className="identity-talent">
                      <Eye size={19} />
                      <div>
                        <span>觉醒天赋</span>
                        <strong>洞察者</strong>
                      </div>
                      <span className="rank">A</span>
                    </div>
                    <p className="profile-note">
                      星辰不会替你前行，
                      <br />
                      但会记得你走过的路。
                    </p>
                    <span className="panel-coordinate">EARTH / 31.2304° N</span>
                  </section>
                  <section className="character-panel">
                    <div className="scene-heading">
                      <span>
                        <span className="live-dot" />{" "}
                        {theme === "c"
                          ? "命盘 · 本我之相"
                          : theme === "b"
                            ? "DIGITAL TWIN / 身份载体"
                            : "全息载体 · 意识映射"}
                      </span>
                      <button
                        className="icon-button"
                        aria-label="复位角色视角"
                        onClick={() => setResetView((n) => n + 1)}
                      >
                        <Focus size={16} />
                      </button>
                    </div>
                    <div className="scene-runes" aria-hidden="true">
                      {theme === "c"
                        ? "乾  ·  坤  ·  巽  ·  震  ·  坎  ·  离  ·  艮  ·  兑"
                        : "NEURAL LINK  /  BODY MAPPING  /  POTENTIAL UNLIMITED"}
                    </div>
                    <div className="scene-crosshair" aria-hidden="true" />
                    <div className="main-character">
                      <Scene
                        theme={theme}
                        effects={effects}
                        region={ability.region}
                        pulse={pulse}
                        reset={resetView}
                      />
                    </div>
                    <div className="scene-callout">
                      <span className="callout-line" />
                      <Crosshair size={13} />
                      {ability.name}
                      <strong>{ability.score ?? "—"}</strong>
                    </div>
                    <div className="scene-bottom">
                      <div>
                        <span className="scene-wave">▂ ▅ ▃ ▆ ▄ ▂ ▅</span>
                        <span>通用角色展示 · 非本人外貌</span>
                      </div>
                      <button
                        onClick={() => {
                          setPulse((n) => n + 1);
                          setNotice("已重新播放角色扫描，不修改任何评分。");
                        }}
                      >
                        <ScanLine size={14} />
                        重新扫描
                      </button>
                    </div>
                  </section>
                  <section className="panel ability-panel">
                    <PanelHead
                      icon={<Activity size={16} />}
                      title="基础能力"
                      meta="九维成长"
                    />
                    <div className="ability-caption">
                      <span>真实能力参考</span>
                      <span>
                        点击查看依据 <ArrowDown size={12} />
                      </span>
                    </div>
                    <div className="abilities">
                      {demo.abilities.map((a, i) => {
                        const Icon = icons[i];
                        return (
                          <button
                            key={a.key}
                            aria-pressed={selected === a.key}
                            aria-label={`查看${a.name}依据`}
                            className={`ability ${selected === a.key ? "selected" : ""}`}
                            onClick={() => {
                              setSelected(a.key);
                              setPulse((n) => n + 1);
                            }}
                          >
                            <Icon size={17} />
                            <strong>{a.score ?? "—"}</strong>
                            <span>{a.name}</span>
                            <div className="ability-meter">
                              <i style={{ width: `${a.score ?? 0}%` }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="ability-detail" aria-live="polite">
                      <div>
                        <strong>{ability.name}</strong>
                        <span>
                          {ability.score === null
                            ? "尚未评估"
                            : `参考评分 ${ability.score}`}{" "}
                          · 练习 {ability.practice}
                        </span>
                      </div>
                      <p>{ability.reason}</p>
                    </div>
                    <div className="ability-note">
                      <Shield size={12} />
                      真实能力 ≠ 练习经验 ≠ 游戏 EXP
                    </div>
                  </section>
                  <section className="panel mission-panel">
                    <PanelHead
                      icon={<Target size={16} />}
                      title="本周行动"
                      meta={`${completed} / 3 已完成`}
                    />
                    {demo.tasks
                      .filter((t) => t.group === "week")
                      .slice(0, 2)
                      .map((t) => taskCard(t, true))}
                    <button
                      className="text-link"
                      onClick={() => navigate("tasks")}
                    >
                      进入任务系统 <ArrowRight size={14} />
                    </button>
                  </section>
                  <section className="panel honor-panel">
                    <PanelHead
                      icon={<Award size={16} />}
                      title="成长印记"
                      meta="示例荣誉"
                    />
                    <div className="honor-list">
                      <div>
                        <div className="honor-icon">
                          <Flame size={23} />
                        </div>
                        <strong>初醒之光</strong>
                        <span>开始探索</span>
                      </div>
                      <div>
                        <div className="honor-icon">
                          <BookOpen size={23} />
                        </div>
                        <strong>求知之心</strong>
                        <span>持续学习</span>
                      </div>
                      <div>
                        <div className="honor-icon">
                          <Gem size={23} />
                        </div>
                        <strong>微光成炬</strong>
                        <span>积累行动</span>
                      </div>
                    </div>
                    <button
                      className="text-link"
                      onClick={() => play("achievement")}
                    >
                      预览成就演出 <ArrowRight size={14} />
                    </button>
                  </section>
                </div>
              )}
              {page === "tasks" && (
                <div className="tasks-layout">
                  <section className="panel task-board">
                    <div
                      className="task-tabs"
                      role="tablist"
                      aria-label="任务分类"
                    >
                      {(Object.keys(groupNames) as Group[]).map((g) => (
                        <button
                          key={g}
                          role="tab"
                          aria-selected={group === g}
                          aria-controls="task-list"
                          id={`tab-${g}`}
                          onClick={() => setGroup(g)}
                        >
                          {groupNames[g]}
                          <span>
                            {demo.tasks.filter((t) => t.group === g).length}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="board-intro">
                      <div>
                        <h3>{groupNames[group]}</h3>
                        <p>
                          {group === "week"
                            ? "完成一件，再开始下一件。"
                            : group === "personal"
                              ? "为重要的事，留一段自己的时间。"
                              : "已经做过的事，也值得被认真记录。"}
                        </p>
                      </div>
                      {group !== "week" && (
                        <button
                          className="button"
                          onClick={() => {
                            setFormError("");
                            setModal({ kind: "form", group });
                          }}
                        >
                          <Plus size={16} />
                          {group === "personal" ? "新建安排" : "登记行动"}
                        </button>
                      )}
                    </div>
                    <div
                      id="task-list"
                      role="tabpanel"
                      aria-labelledby={`tab-${group}`}
                    >
                      {demo.tasks
                        .filter((t) => t.group === group)
                        .map((t) => taskCard(t))}
                    </div>
                    <div className="board-note">
                      <Shield size={15} />
                      本页为交互样板，奖励仅在示例中结算；新增安排和行动关闭后不保留。
                    </div>
                  </section>
                  <aside className="task-sidebar">
                    <section className="panel week-summary">
                      <div className="eyebrow">EVERY STEP COUNTS</div>
                      <h3>行动，会留下回响。</h3>
                      <div className="week-orbit">
                        <span>
                          {completed}
                          <small>/ 3</small>
                        </span>
                      </div>
                      <p>本周示例任务已完成</p>
                      <div className="mini-metrics">
                        <span>
                          成长等级<strong>LV.{values.level}</strong>
                        </span>
                        <span>
                          系统币<strong>{values.coins}</strong>
                        </span>
                      </div>
                    </section>
                    <section className="panel quiet-tip">
                      <Sparkles size={21} />
                      <h3>试着完成第一项任务</h3>
                      <p>
                        当前经验接近升级。完成阅读任务，可以体验一次等级突破，再撤销查看奖励回退。
                      </p>
                    </section>
                  </aside>
                </div>
              )}
              {page === "effects" && (
                <section className="effects-page">
                  <div className="effects-intro">
                    <Sigil />
                    <div>
                      <h3>把高光，留给值得铭记的瞬间。</h3>
                      <p>
                        三种关键演出，均可跳过、重播。静态模式只显示结果，不播放闪动或旋转。
                      </p>
                    </div>
                  </div>
                  <div className="show-cards">
                    {(Object.keys(showNames) as Show[]).map((s, i) => {
                      const Icon = shows[s].icon;
                      return (
                        <article
                          className={`panel show-card show-${s}`}
                          key={s}
                        >
                          <span className="show-number">0{i + 1} / MOMENT</span>
                          <div className="show-card-visual">
                            <div className="show-orbit" />
                            <Icon size={58} />
                          </div>
                          <span className="eyebrow">
                            {s === "awakening"
                              ? "AWAKEN YOUR POTENTIAL"
                              : s === "level"
                                ? "BREAK YOUR LIMITS"
                                : "MAKE IT HAPPEN"}
                          </span>
                          <h3>{showNames[s]}</h3>
                          <p>
                            {s === "awakening"
                              ? "扫描收束，天赋纹章于光中浮现。"
                              : s === "level"
                                ? "经验汇入，等级环向外展开。"
                                : "印记凝聚，为你的行动授予荣誉。"}
                          </p>
                          <button className="button" onClick={() => play(s)}>
                            <Play size={15} />
                            播放演出
                          </button>
                        </article>
                      );
                    })}
                  </div>
                  <div className="effects-settings panel">
                    <div>
                      <h3>按自己的节奏使用系统</h3>
                      <p>声音默认关闭。减少动画偏好会自动启用静态模式。</p>
                    </div>
                    {settings}
                    <button
                      className="button subtle"
                      onClick={() => play(lastShow)}
                    >
                      <RotateCcw size={15} />
                      重播上次演出
                    </button>
                  </div>
                </section>
              )}
              <footer className="workspace-footer">
                <span>
                  <span className="live-dot" /> 独立演示 ·
                  所有角色、评分与奖励均为示例
                </span>
                <span>{variant.name} / FRONTEND STUDY</span>
              </footer>
            </main>
          </div>
        </div>
      )}
      {notice && (
        <div className="lab-notice" role="status" key={notice}>
          <Sparkles size={15} />
          <span>{notice}</span>
        </div>
      )}
      {modal && (
        <Dialog
          key={modal.kind === "show" ? modal.serial : modal.kind}
          show={modal.kind === "show"}
          onClose={() => setModal(null)}
        >
          {modal.kind === "task" && (
            <>
              <span className="eyebrow">MISSION BRIEFING / 示例任务</span>
              <h2 id="dialog-title">{modal.task.title}</h2>
              <p>{modal.task.detail}</p>
              <div className="dialog-rewards">
                <span>
                  <Zap size={18} />
                  {modal.task.exp} EXP
                </span>
                <span>
                  <Coins size={18} />
                  {modal.task.coins} 系统币
                </span>
              </div>
              <p className="dialog-hint">
                这里只展示任务内容，奖励结算请使用任务列表中的“完成”。
              </p>
              <button className="button primary" onClick={() => setModal(null)}>
                返回任务
              </button>
            </>
          )}
          {modal.kind === "form" && (
            <form onSubmit={submitTask}>
              <span className="eyebrow">YOUR NEXT STEP / 独立演示</span>
              <h2 id="dialog-title">
                {modal.group === "personal" ? "新建个人安排" : "登记已完成行动"}
              </h2>
              <label className="form-field">
                行动名称
                <input
                  name="title"
                  maxLength={80}
                  placeholder="例如：练习二十分钟书法"
                  required
                  autoFocus
                />
              </label>
              <p className="dialog-hint">
                仅体验添加流程。示例奖励固定为 15 EXP / 5 币，无 AI
                评奖，添加后需手动确认完成。
              </p>
              {formError && <p role="alert">{formError}</p>}
              <button className="button primary" type="submit">
                添加示例
              </button>
            </form>
          )}
          {modal.kind === "reset" && (
            <>
              <span className="eyebrow">RESET DEMO</span>
              <h2 id="dialog-title">恢复初始示例？</h2>
              <p>
                清除本网页中添加和完成的示例行动，恢复初始等级与余额。正式账号和数据不受影响。
              </p>
              <div className="dialog-actions">
                <button
                  className="button subtle"
                  onClick={() => setModal(null)}
                >
                  取消
                </button>
                <button
                  className="button primary"
                  onClick={() => {
                    setDemo(createDemo());
                    setModal(null);
                    setNotice("已恢复初始示例，正式资料未访问。");
                  }}
                >
                  确认恢复示例
                </button>
              </div>
            </>
          )}
          {modal.kind === "show" &&
            (() => {
              const show = shows[modal.show],
                Icon = show.icon;
              return (
                <div className={`ceremony ceremony-${modal.show}`}>
                  <span className="ceremony-label">
                    {showNames[modal.show]} / 独立演示
                  </span>
                  <div className="ceremony-emblem">
                    <div className="ceremony-ring outer" />
                    <div className="ceremony-ring inner" />
                    <div className="ceremony-rays" />
                    {theme === "c" ? (
                      <span className="ceremony-glyph">
                        {modal.show === "awakening"
                          ? "觉"
                          : modal.show === "level"
                            ? "升"
                            : "成"}
                      </span>
                    ) : (
                      <Icon size={68} />
                    )}
                  </div>
                  <div className="eyebrow">
                    {theme === "b"
                      ? "SYSTEM EVENT CONFIRMED"
                      : theme === "c"
                        ? "星命已启 · 前路无疆"
                        : "THE NEXT CHAPTER BEGINS"}
                  </div>
                  <h2 id="dialog-title">{show.label}</h2>
                  <p>{show.sub}</p>
                  <span className="ceremony-hint">{show.tag}</span>
                  <button
                    className="button primary"
                    onClick={() => setModal(null)}
                  >
                    继续前行 <ArrowRight size={16} />
                  </button>
                  <small>
                    {effects === "static"
                      ? "静态模式 · 按 Esc 或点击按钮关闭"
                      : "6 秒后自动收起 · 可随时跳过"}
                  </small>
                </div>
              );
            })()}
        </Dialog>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense
      fallback={<div className="boot-loading">正在打开系统视觉实验室…</div>}
    >
      <App />
    </Suspense>
  </StrictMode>,
);
