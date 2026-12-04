import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  CircleDot,
  Crosshair,
  Diamond,
  Fingerprint,
  Flame,
  Focus,
  Layers3,
  LockKeyhole,
  Radio,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import {
  TALENT_CATALOG,
  TALENT_FAMILIES,
  getTalentAbility,
  drawPreviewTalent,
  type TalentAbility,
  type TalentGrade,
} from "./catalog.ts";
import {
  activeChapter,
  availablePreviewTasks,
  createPreviewState,
  createCustomPreviewState,
  previewChapters,
  previewClue,
  previewProgress,
  previewStats,
  previewTaskReward,
  previewTitles,
  reportChanged,
  restorePreviewState,
  type PreviewAction,
  type PreviewReport,
  type PreviewState,
  type PreviewLineId,
  type PreviewTask,
} from "./progress.ts";
import { downloadPoster, reportDate } from "./poster.ts";
import rainArt from "./assets/rain-city.webp";
import { reportArtwork, storyArtwork } from "./chapter-art.ts";
import archiveArt from "./assets/archive-core.webp";
import crimsonArt from "./assets/crimson-rift.webp";
import {
  createAwakeningAudio,
  type AwakeningAudio,
} from "../system/awakening-audio.ts";
import {
  RewardDetails,
  RewardReceipt,
  TitleUnlocks,
  TitleRack,
  type RewardBreakdown,
  type TaskReceipt,
} from "./PreviewRewards.tsx";
import { TitleBadge } from "./TitleBadge.tsx";
import SystemCommand, { type SystemDestination } from "./SystemCommand.tsx";
import ChapterWall from "./ChapterWall.tsx";
import CommissionDesk from "./CommissionDesk.tsx";
import SystemCommunications from "./SystemCommunications.tsx";
import HostForm from "./HostForm.tsx";
import HostProfile from "./HostProfile.tsx";
import {
  ToolNavigation,
  toolRoutes,
  type ToolPage,
} from "./ToolNavigation.tsx";
import "./preview.css";
import "./visual-pass.css";

const Atmosphere = lazy(() => import("./Atmosphere.tsx"));
const HomeCinematic = lazy(() => import("./HomeCinematic.tsx"));
const AwakeningCinematic = lazy(() => import("./AwakeningCinematic.tsx"));
const TrialVisual = lazy(() => import("./TrialVisual.tsx"));
const ChapterClearVisual = lazy(() => import("./ChapterClearVisual.tsx"));
const PreviewExchange = lazy(() => import("./PreviewExchange.tsx"));
const PreviewReports = lazy(() => import("./PreviewReports.tsx"));
const PreviewExpenses = lazy(() =>
  import("./PreviewUtilities.tsx").then((module) => ({
    default: module.PreviewExpenses,
  })),
);
const PreviewSettings = lazy(() =>
  import("./PreviewUtilities.tsx").then((module) => ({
    default: module.PreviewSettings,
  })),
);
const runKey = "earth-online-p012-preview-v1";
const lineKey = runKey + "-line";
const nav = [
  { key: "home", label: "系统", icon: Focus },
  { key: "tasks", label: "任务", icon: Crosshair },
  { key: "chapters", label: "主线", icon: BookOpen },
  { key: "dialogue", label: "对话", icon: AudioLines },
  { key: "archive", label: "档案", icon: UserRound },
] as const;
type Page = (typeof nav)[number]["key"] | ToolPage;
type Modal =
  | "awaken"
  | "trial"
  | "report"
  | "clue"
  | "visual"
  | "system"
  | "create-host"
  | null;

type DemoHost = { id: string; name: string; goal: string; actions: string[] };
const hostKey = runKey + "-hosts";
const hostStorage = (id: string) => runKey + "-" + id;

const exampleReport: PreviewReport = {
  id: "visual-only",
  kind: "chapter",
  title: "雨夜初临",
  at: "2026-11-30T12:00:00Z",
  actions: 3,
  days: 2,
  exp: 75,
  coins: 22,
  fragments: 1,
  entries: [
    {
      eventId: 0,
      taskId: "visual",
      chapterId: "visual",
      title: "完成可交付原型",
      at: "2026-11-30T12:00:00Z",
      exp: 30,
      coins: 10,
      fragments: 0,
      bonuses: [],
    },
  ],
  equippedTitle: "夜航者",
  equippedTitles: ["夜航者"],
  nextTitle: "第一道讯号",
};
type Scenario = {
  id: string;
  label: string;
  abilityIndex: number;
  grade: TalentGrade;
};
const scenarios: Scenario[] = [
  { id: "healing", label: "治疗 · C", abilityIndex: 0, grade: "C" },
  { id: "attack", label: "强攻 · B", abilityIndex: 4, grade: "B" },
  { id: "blood", label: "血液操控 · S", abilityIndex: 12, grade: "S" },
  { id: "summon", label: "召唤与契约 · A", abilityIndex: 32, grade: "A" },
  { id: "dormant", label: "未觉醒", abilityIndex: 44, grade: "NONE" },
  { id: "random", label: "真实概率抽样", abilityIndex: 0, grade: "NONE" },
];
const gradeColor: Record<TalentGrade, string> = {
  NONE: "#a9becb",
  D: "#8ce3ae",
  C: "#75d6ff",
  B: "#c8a3ff",
  A: "#ffaf7a",
  S: "#ffe3a4",
};

function loadState(
  key: string,
  line: PreviewLineId,
  host?: DemoHost,
): PreviewState {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const restored = restorePreviewState(JSON.parse(saved));
      if (restored.lineId === line) return restored;
    }
  } catch {
    /* Recover from an unreadable preview snapshot. */
  }
  return host
    ? createCustomPreviewState(host.goal, host.actions)
    : createPreviewState(line === "fieldwork" ? "fieldwork" : "default");
}

function currentPage(): Page {
  return (
    [...nav, ...toolRoutes].find((item) => "#" + item.key === location.hash)
      ?.key ?? "home"
  );
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Diamond size={25} strokeWidth={1.35} />
        <CircleDot size={11} />
      </span>
      <span>
        <strong>
          地球 <em>Online</em>
        </strong>
        <small>EARTH ONLINE</small>
      </span>
    </div>
  );
}

function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <Suspense fallback={null}>
        <Atmosphere />
      </Suspense>
    </div>
  );
}

function PowerGlyph({ ability }: { ability: TalentAbility }) {
  return (
    <span aria-hidden="true" className="power-glyph">
      {ability.icon}
    </span>
  );
}

function Frame({
  label,
  onClose,
  children,
  kind,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  kind?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog?.open) dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"modal " + (kind ?? "")}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <button
        className="close icon-btn"
        type="button"
        title={"关闭" + label}
        aria-label={"关闭" + label}
        onClick={onClose}
      >
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}

function Time({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="telemetry">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function App({
  line,
  host,
  hosts,
  onLineChange,
  onCreateHost,
}: {
  line: PreviewLineId;
  host?: DemoHost;
  hosts: DemoHost[];
  onLineChange: (line: string) => void;
  onCreateHost: (name: string, goal: string, actions: string[]) => void;
}) {
  const saveKey = line === "default" ? runKey : hostStorage(host?.id ?? line);
  const [signedIn, setSignedIn] = useState(
    () => sessionStorage.getItem(runKey) === "1",
  );
  const [state, setState] = useState(() => loadState(saveKey, line, host));
  const [page, setPage] = useState(currentPage);
  const [chapterShowcase, setChapterShowcase] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [systemLeaving, setSystemLeaving] = useState(false);
  const [momentTitles, setMomentTitles] = useState<string[]>([]);
  const [reportId, setReportId] = useState("");
  const [receipt, setReceipt] = useState<TaskReceipt | null>(null);
  const [scenario, setScenario] = useState(scenarios[0]);
  const [revealing, setRevealing] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [cut, setCut] = useState<"scan" | "reveal">("scan");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [trial, setTrial] = useState<TalentAbility | null>(null);
  const [trialDone, setTrialDone] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [posterError, setPosterError] = useState("");
  const [family, setFamily] = useState(TALENT_FAMILIES[0].id);
  const scan = useRef<number | undefined>(undefined);
  const cutTimer = useRef<number | undefined>(undefined);
  const systemTimer = useRef<number | undefined>(undefined);
  const systemTrigger = useRef<HTMLButtonElement>(null);
  const restoreSystemFocus = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const receiptId = useRef(0);
  const audio = useRef<AwakeningAudio | null>(null);

  useEffect(() => {
    localStorage.setItem(saveKey, JSON.stringify(state));
  }, [saveKey, state]);
  useEffect(() => {
    if (modal === null && restoreSystemFocus.current) {
      restoreSystemFocus.current = false;
      systemTrigger.current?.focus({ preventScroll: true });
    }
  }, [modal]);
  useEffect(() => {
    const handleHash = () => setPage(currentPage());
    window.addEventListener("hashchange", handleHash);
    return () => {
      window.removeEventListener("hashchange", handleHash);
      clearTimeout(scan.current);
      clearTimeout(cutTimer.current);
      clearTimeout(systemTimer.current);
      clearTimeout(timer.current);
      audio.current?.close();
    };
  }, []);
  function go(next: Page, showcase = false) {
    if (next !== page) {
      clearTimeout(timer.current);
      setReceipt(null);
    }
    setPage(next);
    setChapterShowcase(showcase);
    location.hash = next;
    window.scrollTo(0, 0);
  }
  function act(action: PreviewAction) {
    const next = previewProgress(state, action);
    setState(next);
    return next;
  }
  function close() {
    clearTimeout(scan.current);
    clearTimeout(cutTimer.current);
    clearTimeout(systemTimer.current);
    setSystemLeaving(false);
    audio.current?.close();
    audio.current = null;
    setRevealing(false);
    setModal(null);
  }
  function closeSystem() {
    if (systemLeaving) return;
    const finish = () => {
      restoreSystemFocus.current = true;
      close();
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
    setSystemLeaving(true);
    systemTimer.current = window.setTimeout(finish, 180);
  }
  function openSystem() {
    setSystemLeaving(false);
    setModal("system");
  }
  function unlockedSince(next: PreviewState) {
    const known = new Set(
      previewTitles(state)
        .filter((title) => title.unlocked)
        .map((title) => title.id),
    );
    return previewTitles(next).filter(
      (title) => title.unlocked && !known.has(title.id),
    );
  }
  function showReport(report: PreviewReport, unlocked: string[] = []) {
    setReportId(report.id);
    setPosterError("");
    setMomentTitles(unlocked);
    setModal("report");
  }
  function completeChapter(id: string) {
    const next = act({ type: "chapter", id, at: new Date().toISOString() });
    const saved = next.reports.find(
      (candidate) => candidate.id === "chapter:" + id,
    );
    if (saved)
      showReport(
        saved,
        unlockedSince(next).map((title) => title.id),
      );
  }
  function toggleTask(task: PreviewTask) {
    const done = Boolean(state.completions[task.id]);
    const reward = previewTaskReward(state, task);
    const before = previewStats(state);
    const next = act({
      type: "task",
      id: task.id,
      completed: !done,
      at: new Date().toISOString(),
    });
    const after = previewStats(next);
    clearTimeout(timer.current);
    setReceipt({
      id: ++receiptId.current,
      undo: done,
      title: task.title,
      reward,
      nextLevel: after.level > before.level ? after.level : null,
      previousLevel: before.level,
      newTitles: unlockedSince(next).map((title) => title.name),
    });
    timer.current = window.setTimeout(() => setReceipt(null), 6200);
    const settled = next.reports.find(
      (item) =>
        item.kind === "week" &&
        !state.reports.some((original) => original.id === item.id),
    );
    if (settled) showReport(settled);
  }
  function openAwakening() {
    setShowResult(false);
    setMomentTitles([]);
    setModal("awaken");
  }
  function finishSequence(grade: TalentGrade) {
    clearTimeout(scan.current);
    clearTimeout(cutTimer.current);
    setRevealing(false);
    setShowResult(true);
    audio.current?.cue(grade);
  }
  function reveal() {
    let grade = state.awakenings[scenario.id]?.grade ?? scenario.grade;
    if (!state.awakenings[scenario.id]) {
      const draw =
        scenario.id === "random"
          ? drawPreviewTalent({
              branch: Math.random(),
              grade: Math.random(),
              ability: Math.random(),
              scores: [67, 79, 90],
            })
          : null;
      const ability = draw
        ? draw.ability
        : TALENT_CATALOG[scenario.abilityIndex];
      grade = draw?.grade ?? scenario.grade;
      const result = act({
        type: "awaken",
        scenario: scenario.id,
        powerId: ability.id,
        grade,
        at: new Date().toISOString(),
      });
      setMomentTitles(unlockedSince(result).map((title) => title.id));
    } else {
      setMomentTitles([]);
    }
    audio.current?.close();
    audio.current = soundEnabled ? createAwakeningAudio(false, 0.42) : null;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      return finishSequence(grade);
    audio.current?.cue("start");
    setCut("scan");
    setRevealing(true);
    cutTimer.current = window.setTimeout(() => {
      setCut("reveal");
      audio.current?.cue("surge");
    }, 2150);
    scan.current = window.setTimeout(() => finishSequence(grade), 4500);
  }
  function openTrial(ability: TalentAbility) {
    audio.current?.close();
    audio.current = null;
    setTrial(ability);
    setTrialDone(false);
    setModal("trial");
  }
  const awakening = state.awakenings[scenario.id];
  const power = awakening && getTalentAbility(awakening.powerId);
  const stats = previewStats(state);
  const hostName =
    host?.name ?? (line === "fieldwork" ? "山野调查" : "城市巡查");
  const toolPage = toolRoutes.find((route) => route.key === page)?.key;
  const equippedTitles = previewTitles(state).filter((title) => title.equipped);
  const chapter = activeChapter(state);
  const chapters = previewChapters(state);
  const opening = chapters[0];
  const clue = previewClue(state);
  const visualReport: PreviewReport = {
    ...exampleReport,
    title: opening.title,
    artKey: opening.artKey,
    nextTitle: chapters[1]?.title ?? null,
    entries: line === "default" ? exampleReport.entries : [],
  };
  const sceneChapter = chapter ?? chapters.at(-1);
  const cityOpening = line === "default" && state.chapterIndex === 0;
  const homeArt = cityOpening ? rainArt : storyArtwork(sceneChapter?.artKey);
  const report =
    reportId === visualReport.id
      ? visualReport
      : state.reports.find((item) => item.id === reportId);
  const tasks = availablePreviewTasks(state);
  const nextTask = tasks.find(
    (task) =>
      task.id !== clue.id &&
      !state.completions[task.id] &&
      task.chapterId === chapter?.id,
  );
  const previousChapter = chapters[state.chapterIndex - 1];
  const currentChapterStarted = tasks.some(
    (task) => task.chapterId === chapter?.id && state.completions[task.id],
  );
  const archive = [...state.reports].reverse();
  const revealed = Object.values(state.awakenings)
    .filter((item) => item.grade !== "NONE")
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const archivePower =
    (revealed && getTalentAbility(revealed.powerId)) ??
    getTalentAbility("scarlet-thread") ??
    TALENT_CATALOG[0];
  function fromSystem(destination: SystemDestination) {
    if (systemLeaving) return;
    if (destination === "trial") return openTrial(archivePower);
    if (destination === "visual") return setModal("visual");
    close();
    go(destination === "tools" ? "rewards" : destination);
  }

  if (!signedIn)
    return (
      <div className="login">
        <Scene />
        <header className="login-top">
          <Brand />
          <span className="connection">
            <i /> 本机演示
          </span>
        </header>
        <main className="login-content">
          <div className="eyebrow">
            <Radio size={16} /> 地球成长辅助系统
          </div>
          <h1>
            系统<span>降临</span>
          </h1>
          <p>觉醒一种异能，开始你的人生主线。</p>
          <button
            className="primary"
            onClick={() => {
              sessionStorage.setItem(runKey, "1");
              setSignedIn(true);
            }}
          >
            <Fingerprint size={20} /> 接入演示系统 <ArrowRight size={18} />
          </button>
          <small>样片使用合成账号，无需输入密码。</small>
        </main>
        <div className="login-footer">
          <span>
            <Glint /> 等待宿主接入
          </span>
          <span>异能觉醒 · 人生章节</span>
        </div>
      </div>
    );

  return (
    <div className="shell">
      <header className="top">
        <Brand />
        <div className="top-right">
          <button className="visual-entry" onClick={() => setModal("visual")}>
            <Focus size={15} /> 画面直达
          </button>
          <span className="connection">
            <i /> 本机演示
          </span>
          {equippedTitles.length > 0 && (
            <button
              className="equipped-title"
              title={equippedTitles.map((title) => title.name).join("、")}
              onClick={() => go("archive")}
            >
              {equippedTitles[0].name}
              {equippedTitles.length > 1 && " +" + (equippedTitles.length - 1)}
            </button>
          )}
          <button
            className="top-avatar system-trigger"
            ref={systemTrigger}
            type="button"
            title="呼出系统"
            aria-label="呼出系统"
            aria-haspopup="dialog"
            onClick={openSystem}
          >
            {equippedTitles.length > 0 ? (
              <TitleBadge id={equippedTitles[0].id} size={24} />
            ) : (
              <Focus size={18} />
            )}
          </button>
        </div>
      </header>
      <aside className="rail">
        <nav aria-label="主要导航">
          {nav.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              aria-current={page === key ? "page" : undefined}
              onClick={() => go(key)}
            >
              <Icon size={20} strokeWidth={1.55} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <button
          className="exit"
          onClick={() => {
            sessionStorage.removeItem(runKey);
            setSignedIn(false);
          }}
        >
          <LockKeyhole size={15} /> 返回接入页
        </button>
      </aside>
      <main className="workspace page-arrival" key={page}>
        {toolPage && (
          <>
            <ToolNavigation current={toolPage} onNavigate={go} />
            <Suspense
              fallback={
                <p className="preview-tool-loading" role="status">
                  正在载入页面…
                </p>
              }
            >
              {toolPage === "rewards" && (
                <PreviewExchange coins={stats.coins} />
              )}
              {toolPage === "reports" && (
                <PreviewReports reports={archive} onOpenReport={showReport} />
              )}
              {toolPage === "expenses" && <PreviewExpenses />}
              {toolPage === "settings" && <PreviewSettings />}
            </Suspense>
          </>
        )}
        {page === "home" && (
          <>
            <section
              className="hero chapter-hero"
              data-chapter={state.chapterIndex}
            >
              <Suspense fallback={<Scene />}>
                <HomeCinematic
                  key={homeArt}
                  art={homeArt}
                  variant={
                    cityOpening
                      ? "city"
                      : state.chapterIndex === 0
                        ? "dawn"
                        : "signal"
                  }
                />
              </Suspense>
              <div className="hero-content">
                <div className="eyebrow">
                  <BookOpen size={15} />{" "}
                  {chapter
                    ? "人生主线 / 第 " +
                      String(state.chapterIndex + 1).padStart(2, "0") +
                      " 章"
                    : "人生主线 / 已通关"}
                </div>
                <h1>{chapter?.title ?? "主线已通关"}</h1>
                <div className="hero-host-controls">
                  <label className="hero-line-selector">
                    演示主线{" "}
                    <select
                      value={host?.id ?? line}
                      onChange={(event) => onLineChange(event.target.value)}
                    >
                      <option value="default">城市巡查</option>
                      <option value="fieldwork">山野调查</option>
                      {hosts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.goal}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="text-button"
                    onClick={() => setModal("create-host")}
                  >
                    创建宿主主线 <ArrowRight size={15} />
                  </button>
                  <button className="text-button" onClick={() => go("archive")}>
                    <UserRound size={16} aria-hidden="true" /> 个人档案
                  </button>
                </div>
                {host && <p className="host-goal">主线目标 · {host.goal}</p>}
                {(!host || !chapter) && (
                  <p>
                    {chapter?.description ?? "主线已通关。结算记录已收入档案。"}
                  </p>
                )}
                {nextTask && (
                  <div className="next-action">
                    <Crosshair size={15} />
                    <small>下一步</small>
                    <strong>{nextTask.title}</strong>
                  </div>
                )}
                <div className="hero-actions">
                  {nextTask ? (
                    <button className="primary" onClick={() => go("tasks")}>
                      {previousChapter && !currentChapterStarted
                        ? "继续下一章"
                        : "查看当前任务"}{" "}
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  ) : chapter ? (
                    <button
                      className="primary"
                      onClick={() => completeChapter(chapter.id)}
                    >
                      领取章节结算 <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  ) : (
                    <button className="primary" onClick={() => go("archive")}>
                      查看通关档案 <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  )}
                  <button className="quiet" onClick={() => go("chapters")}>
                    查看章节 <ChevronRight size={17} />
                  </button>
                  <button className="quiet" onClick={openAwakening}>
                    <Sparkles size={17} aria-hidden="true" /> 开启异能觉醒
                  </button>
                </div>
              </div>
              <div className="hero-identity">
                <span className="reticle" />
                <div>
                  <small>当前等级</small>
                  <strong>{String(stats.level).padStart(2, "0")}</strong>
                </div>
              </div>
              <div className="hero-data">
                <Time label="成长经验" value={stats.exp} />
                <Time label="系统币" value={stats.coins} />
                <Time label="信号碎片" value={stats.fragments} />
                <Time
                  label="任务进度"
                  value={stats.completed + "/" + stats.available}
                />
              </div>
            </section>
            <div className="home-panels">
              <section className="panel task-panel">
                <div className="section-head">
                  <h2>
                    <Crosshair size={19} /> 行动任务
                  </h2>
                  <button className="text-button" onClick={() => go("tasks")}>
                    全部任务 <ChevronRight size={16} />
                  </button>
                </div>
                {tasks.slice(0, 3).map((task) => {
                  const done = Boolean(state.completions[task.id]);
                  return (
                    <Task
                      key={task.id}
                      task={task}
                      done={done}
                      reward={previewTaskReward(state, task)}
                      onAction={() => toggleTask(task)}
                    />
                  );
                })}
              </section>
              <section
                className="panel chapter-card dossier-card"
                style={
                  {
                    "--dossier-art":
                      'url("' +
                      reportArtwork(archive[0] ?? visualReport) +
                      '")',
                  } as CSSProperties
                }
              >
                <div className="section-head">
                  <h2>
                    <BookOpen size={18} /> 通关档案
                  </h2>
                  <span className="stage-tag">
                    {state.reports.length} 份记录
                  </span>
                </div>
                <h3>{archive[0]?.title ?? "章节结算预览"}</h3>
                <button
                  className="text-button"
                  onClick={() => showReport(archive[0] ?? visualReport)}
                >
                  {archive.length ? "查看最新结算" : "预览章节结算"}{" "}
                  <ArrowRight size={16} />
                </button>
              </section>
            </div>
            {state.clue === "pending" && (
              <button className="clue" onClick={() => setModal("clue")}>
                <Radio size={20} />
                <span>发现一条新线索</span>
                <ChevronRight size={17} />
              </button>
            )}
          </>
        )}
        {page === "tasks" && (
          <CommissionDesk
            state={state}
            focusTask={nextTask}
            onToggle={toggleTask}
            onClue={() => setModal("clue")}
          />
        )}
        {page === "chapters" && (
          <ChapterWall
            state={state}
            onComplete={completeChapter}
            onReadReport={showReport}
            showcase={chapterShowcase}
          />
        )}
        {page === "dialogue" && (
          <SystemCommunications onOpenChapters={() => go("chapters")} />
        )}
        {page === "archive" && (
          <section className="page-body archive-layout">
            <header
              className="archive-hero"
              style={
                { "--archive-art": "url(" + archiveArt + ")" } as CSSProperties
              }
            >
              <div className="eyebrow">
                <UserRound size={17} aria-hidden="true" /> 宿主个人档案
              </div>
              <h1>{hostName}</h1>
              {host && <p className="archive-goal">{host.goal}</p>}
              <div
                className="archive-signature"
                style={
                  {
                    "--accent": revealed ? archivePower.color : "#7ab2be",
                  } as CSSProperties
                }
              >
                {revealed && <PowerGlyph ability={archivePower} />}
                <div>
                  <small>
                    {revealed ? `最近觉醒 · ${revealed.grade}` : "觉醒状态"}
                  </small>
                  <strong>{revealed ? archivePower.name : "待觉醒"}</strong>
                </div>
                <button
                  className="text-button"
                  onClick={
                    revealed ? () => openTrial(archivePower) : openAwakening
                  }
                >
                  {revealed ? "查看试炼" : "开启异能觉醒"}{" "}
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="archive-profile">
                <span>Lv. {String(stats.level).padStart(2, "0")}</span>
                <span>
                  {equippedTitles.length
                    ? equippedTitles.map((title) => title.name).join(" · ")
                    : "称号 " +
                      equippedTitles.length +
                      " / " +
                      stats.titleSlots}
                </span>
              </div>
            </header>
            <HostProfile
              storageKey={saveKey + "-initial-attributes"}
              stats={stats}
            />
            <TitleRack
              state={state}
              onToggle={(id, equipped) => act({ type: "title", id, equipped })}
            />
            <div className="section-head">
              <h2>异能图鉴</h2>
              <span className="stage-tag">12 系 / 48 项</span>
            </div>
            <div className="family-picker" aria-label="异能系别">
              {TALENT_FAMILIES.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={family === item.id}
                  onClick={() => setFamily(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>
            <div className="catalog">
              {TALENT_CATALOG.filter((item) => item.familyId === family).map(
                (item) => (
                  <button
                    key={item.id}
                    className="panel ability"
                    style={{ "--accent": item.color } as CSSProperties}
                    onClick={() => openTrial(item)}
                  >
                    <PowerGlyph ability={item} />
                    <strong>{item.name}</strong>
                    <ChevronRight size={17} />
                  </button>
                ),
              )}
            </div>
            <div className="section-head">
              <h2>通关档案</h2>
            </div>
            {archive.length ? (
              archive.map((item) => (
                <button
                  className="panel ability"
                  key={item.id}
                  onClick={() => showReport(item)}
                >
                  <BookOpen size={19} />
                  <strong>{item.title}</strong>
                  <span>{reportDate(item.at)}</span>
                  <ChevronRight size={17} />
                </button>
              ))
            ) : (
              <p className="muted">完成章节或模块后，结算报告会保存在这里。</p>
            )}
          </section>
        )}
      </main>
      {receipt && <RewardReceipt key={receipt.id} receipt={receipt} />}
      {modal === "create-host" && (
        <Frame label="创建宿主主线" onClose={close} kind="host-editor">
          <HostForm onCreate={onCreateHost} />
        </Frame>
      )}
      {modal === "system" && (
        <Frame
          label="系统面板"
          onClose={closeSystem}
          kind={"system-drawer" + (systemLeaving ? " system-leaving" : "")}
        >
          <SystemCommand
            chapter={chapter}
            level={stats.level}
            ability={revealed ? archivePower.name : null}
            titles={equippedTitles}
            onNavigate={fromSystem}
          />
        </Frame>
      )}
      {modal === "visual" && (
        <Frame key="visual" label="画面直达" onClose={close} kind="visual-menu">
          <div className="modal-pad">
            <div className="eyebrow">
              <Focus size={16} /> 本机演示
            </div>
            <h2>画面直达</h2>
            <p>直接查看界面，无需完成任务或觉醒。</p>
            <div className="visual-options">
              <button
                onClick={() => {
                  close();
                  go("home");
                }}
              >
                <BookOpen size={21} /> 预览系统首页 <ChevronRight size={16} />
              </button>
              <button
                onClick={() => {
                  close();
                  go("tasks");
                }}
              >
                <Crosshair size={21} /> 预览任务委托台{" "}
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => {
                  close();
                  go("dialogue");
                }}
              >
                <AudioLines size={21} /> 预览系统通讯 <ChevronRight size={16} />
              </button>
              <button
                onClick={() => {
                  close();
                  go("rewards");
                }}
              >
                <Layers3 size={21} /> 预览全部功能 <ChevronRight size={16} />
              </button>
              <button onClick={() => openTrial(archivePower)}>
                <Crosshair size={21} /> 预览试炼场 <ChevronRight size={16} />
              </button>
              <button onClick={() => showReport(visualReport)}>
                <Flame size={21} /> 预览章节结算 <ChevronRight size={16} />
              </button>
              <button
                onClick={() => {
                  close();
                  go("chapters", true);
                }}
              >
                <BookOpen size={21} /> 预览章节选集 <ChevronRight size={16} />
              </button>
              <button
                onClick={() => {
                  close();
                  go("archive");
                }}
              >
                <UserRound size={21} /> 预览个人档案 <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </Frame>
      )}
      {modal === "clue" && (
        <Frame label="幕后支线" onClose={close}>
          <div className="modal-pad">
            <div className="eyebrow">
              <Radio size={18} /> 幕后支线
            </div>
            <h2>{clue.title}</h2>
            <p>{clue.description}</p>
            <p className="reward">
              {clue.minutes} 分钟 · +{clue.exp} EXP · +{clue.coins} 系统币
            </p>
            <div className="hero-actions">
              <button
                className="primary"
                onClick={() => {
                  act({ type: "clue", accepted: true });
                  close();
                  go("tasks");
                }}
              >
                接取支线 <ArrowRight size={17} />
              </button>
              <button
                className="quiet"
                onClick={() => {
                  act({ type: "clue", accepted: false });
                  close();
                }}
              >
                拒绝
              </button>
            </div>
          </div>
        </Frame>
      )}
      {modal === "awaken" && (
        <Frame
          label="觉醒仪式"
          onClose={close}
          kind={revealing || showResult ? "ritual theatre" : "ritual"}
        >
          {!revealing && !showResult && (
            <div className="modal-pad choose">
              <div className="eyebrow">
                <Sparkles size={17} /> 异能觉醒
              </div>
              <h2>启动觉醒仪式</h2>
              <p>选择一段演出，或者按初评与基础概率抽样。</p>
              <div className="scenario-list">
                {scenarios.map((item) => (
                  <button
                    key={item.id}
                    aria-pressed={scenario.id === item.id}
                    onClick={() => setScenario(item)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="audio-option">
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(event) => setSoundEnabled(event.target.checked)}
                />{" "}
                启用觉醒音效
              </label>
              <button className="primary" onClick={reveal}>
                {state.awakenings[scenario.id] ? "开始觉醒 · 回看" : "开始觉醒"}{" "}
                <ArrowRight size={17} />
              </button>
            </div>
          )}
          {(revealing || showResult) && awakening && power && (
            <div
              className="cinema-shell"
              data-cut={showResult ? "result" : cut}
              style={
                {
                  "--accent":
                    awakening.grade === "NONE" ? gradeColor.NONE : power.color,
                  "--grade": gradeColor[awakening.grade],
                } as CSSProperties
              }
            >
              <Suspense fallback={null}>
                <AwakeningCinematic
                  mode={power.trial.mode}
                  grade={awakening.grade}
                  color={power.color}
                  phase={showResult ? "result" : cut}
                />
              </Suspense>
              {awakening.grade === "S" &&
                power.trial.mode === "bind" &&
                (showResult || cut !== "scan") && (
                  <img className="crimson-plate" src={crimsonArt} alt="" />
                )}
              <div className="cinema-wash" aria-hidden="true" />
              {revealing && (
                <div className="cinematic-interlude">
                  <div
                    aria-live="polite"
                    className="cinematic-caption"
                    key={cut}
                  >
                    <div className="eyebrow">
                      <Focus size={17} /> 异能觉醒
                    </div>
                    <strong>{cut === "scan" ? "锁定宿主" : "异能破界"}</strong>
                  </div>
                  <div className="cinema-controls">
                    <span className="cinema-progress" aria-hidden="true">
                      <i />
                    </span>
                    <button
                      className="quiet"
                      onClick={() => finishSequence(awakening.grade)}
                    >
                      跳过演出
                    </button>
                  </div>
                </div>
              )}
              {showResult && (
                <div className="cinematic-result">
                  <div className="result-rank">
                    <small>觉醒评级</small>
                    <strong>
                      {awakening.grade === "NONE" ? "—" : awakening.grade}
                    </strong>
                  </div>
                  <div className="cinematic-result-copy">
                    <div className="eyebrow">
                      {awakening.grade === "NONE" ? "仪式结束" : power.family}
                    </div>
                    <h2>
                      {awakening.grade === "NONE" ? "天赋尚未觉醒" : power.name}
                    </h2>
                    <p>
                      {awakening.grade === "NONE"
                        ? "完成三个不同日期的觉醒挑战后，可解锁此次感应的能力。"
                        : power.description}
                    </p>
                    <TitleUnlocks ids={momentTitles} />
                    <div className="hero-actions">
                      {awakening.grade !== "NONE" && (
                        <button
                          className="primary"
                          onClick={() => openTrial(power)}
                        >
                          进入试炼场 <ArrowRight size={17} />
                        </button>
                      )}
                      <button
                        className="quiet"
                        onClick={() => setShowResult(false)}
                      >
                        返回演出选择
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </Frame>
      )}
      {modal === "trial" && trial && (
        <Frame label="试炼场" onClose={close} kind="trial">
          <Suspense fallback={<div className="modal-pad">正在载入试炼场…</div>}>
            <TrialVisual
              ability={trial}
              done={trialDone}
              onCast={() => setTrialDone(true)}
              onReset={() => setTrialDone(false)}
            />
          </Suspense>
        </Frame>
      )}
      {modal === "report" && report && (
        <Frame
          label="通关报告"
          onClose={close}
          kind="report-modal chapter-theatre"
        >
          {momentTitles.length > 0 && (
            <div className="chapter-title-award">
              <TitleUnlocks ids={momentTitles} />
            </div>
          )}
          <Suspense
            fallback={<div className="modal-pad">正在载入通关报告…</div>}
          >
            <ChapterClearVisual
              report={report}
              changed={
                report.id !== visualReport.id && reportChanged(state, report)
              }
              busy={downloadBusy}
              error={posterError}
              onNext={() => {
                close();
                if (chapter && report.id === `chapter:${previousChapter?.id}`) {
                  go(nextTask ? "tasks" : "home");
                } else {
                  go("chapters");
                }
              }}
              onDownload={async () => {
                setDownloadBusy(true);
                setPosterError("");
                try {
                  await downloadPoster(report);
                } catch {
                  setPosterError("海报下载失败，请重试。");
                } finally {
                  setDownloadBusy(false);
                }
              }}
              onClose={close}
            />
          </Suspense>
        </Frame>
      )}
    </div>
  );
}

function Glint() {
  return <CircleDot size={14} strokeWidth={1.5} />;
}

function Task({
  task,
  done,
  reward,
  onAction,
}: {
  task: ReturnType<typeof availablePreviewTasks>[number];
  done: boolean;
  reward: RewardBreakdown;
  onAction: () => void;
}) {
  return (
    <article className={"task " + (done ? "done" : "")}>
      <button
        type="button"
        className="task-check"
        aria-label="切换任务状态"
        aria-pressed={done}
        onClick={onAction}
      >
        {done && <Check size={17} />}
      </button>
      <div className="task-copy">
        <strong>{task.title}</strong>
        <span>{task.description}</span>
      </div>
      <RewardDetails reward={reward} />
    </article>
  );
}

function PreviewShell() {
  const [hosts, setHosts] = useState<DemoHost[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(hostKey) ?? "[]");
      return Array.isArray(stored)
        ? stored.filter(
            (item) =>
              typeof item?.id === "string" &&
              typeof item.name === "string" &&
              typeof item.goal === "string" &&
              Array.isArray(item.actions),
          )
        : [];
    } catch {
      return [];
    }
  });
  const [selected, setSelected] = useState(
    () => localStorage.getItem(lineKey) ?? "default",
  );
  const host = hosts.find((item) => item.id === selected);
  const line = host
    ? "custom"
    : selected === "fieldwork"
      ? "fieldwork"
      : "default";
  function select(next: string) {
    localStorage.setItem(lineKey, next);
    location.hash = "home";
    setSelected(next);
  }
  return (
    <App
      key={host?.id ?? line}
      line={line}
      host={host}
      hosts={hosts}
      onLineChange={select}
      onCreateHost={(name, goal, actions) => {
        if (!name) throw new RangeError("Missing host name");
        const created = createCustomPreviewState(goal, actions);
        const item = { id: crypto.randomUUID(), name, goal, actions };
        const next = [...hosts, item];
        localStorage.setItem(hostStorage(item.id), JSON.stringify(created));
        localStorage.setItem(hostKey, JSON.stringify(next));
        setHosts(next);
        select(item.id);
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(<PreviewShell />);
