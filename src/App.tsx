import ProfilePage from "./profile/ProfilePage.tsx";
import LifeChapters from "./system/LifeChapters.tsx";
import { ProfileSession, ProfileAvatar } from "./profile/session.tsx";
import { ProfileMenu } from "./profile/ProfileMenu.tsx";
import "./profile/workspace.css";
import { WeeklyActionsPanel } from "./personal/WeeklyActionsPanel.tsx";
import FormalCommissionDesk from "./personal/FormalCommissionDesk.tsx";
import { PersonalSchedulePanel } from "./personal/PersonalSchedulePanel.tsx";
import { RandomEventsPage } from "./random-events/RandomEventsPage.tsx";
import { HiddenTasksPage } from "./hidden-tasks/HiddenTasksPage.tsx";
import { DirectionPanel } from "./careers/DirectionPanel.tsx";
import { InterestsPage } from "./interests/InterestsPage.tsx";
import { PersonalityPage } from "./personality/PersonalityPage.tsx";
import { ResearchPage } from "./research/ResearchPage.tsx";
import { ResearchNoticeBadge } from "./research/ResearchNoticeBadge.tsx";
import {
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Coins,
  Compass,
  Gift,
  GitBranch,
  Globe2,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  LockKeyhole,
  Menu,
  MoreHorizontal,
  MessageSquare,
  Radar as RadarIcon,
  Receipt,
  Settings,
  Sparkles,
  Scale,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api } from "./api.ts";
import { Auth } from "./auth/Auth.tsx";
import { DecisionPage } from "./decision/DecisionPage.tsx";
import { AchievementsPage } from "./pages/AchievementsPage.tsx";
import { FeedbackPage } from "./pages/FeedbackPage.tsx";
import { GrowthPage } from "./pages/GrowthPage.tsx";
import { ReportsPage } from "./pages/ReportsPage.tsx";
import { RewardsPage } from "./pages/RewardsPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { ExpensePage } from "./expenses/ExpensePage.tsx";
import { CareersPage } from "./careers/CareersPage.tsx";
import { SkillsPage } from "./pages/SkillsPage.tsx";
import { WorkspaceModal } from "./pages/WorkspaceModal.tsx";
import SystemConsole from "./system/SystemConsole.tsx";
import { Brand } from "./ui/components.tsx";
import { useWorkspace } from "./useWorkspace.ts";

const NAV = [
  { key: "dashboard", label: "指挥中心", icon: LayoutDashboard },
  { key: "hidden-tasks", label: "隐藏任务", icon: Sparkles },
  { key: "random-events", label: "随机事件", icon: Sparkles },
  { key: "tasks", label: "任务系统", icon: ListChecks },
  { key: "goals", label: "人生主线", icon: Compass },
  { key: "growth", label: "成长档案", icon: RadarIcon },
  { key: "directions", label: "方向建议", icon: Compass },
  { key: "interests", label: "兴趣探索", icon: Compass },
  { key: "personality", label: "性格自述", icon: MessageSquare },
  { key: "skills", label: "技能树", icon: GitBranch },
  { key: "careers", label: "职业路线", icon: BriefcaseBusiness },
  { key: "achievements", label: "成就殿堂", icon: Award },
  { key: "rewards", label: "奖励商店", icon: Gift },
  { key: "reports", label: "成长报告", icon: TrendingUp },
  { key: "decision", label: "智能决策", icon: Scale },
  { key: "research", label: "产品研究", icon: CircleHelp },
  { key: "expenses", label: "记账", icon: Receipt },
] as const;
const CORE_PAGES = [
  "dashboard",
  "tasks",
  "hidden-tasks",
  "rewards",
  "random-events",
] as const;
type Page =
  (typeof NAV)[number]["key"] | "system" | "feedback" | "settings" | "profile";
type ModalKind = "reward" | "assessment" | null;
const validPage = (hash: string): Page =>
  hash === "dialogue"
    ? "system"
    : [
          ...NAV.map((n) => n.key),
          "system",
          "feedback",
          "settings",
          "profile",
        ].includes(hash)
      ? (hash as Page)
      : "dashboard";

export default function App() {
  const {
    auth,
    setAuth,
    data,
    setData,
    loadError,
    toast,
    setToast,
    busy,
    busyRef,
    refresh,
    load,
    mutate,
  } = useWorkspace();
  const [page, setPage] = useState<Page>(validPage(location.hash.slice(1)));
  const [profileEdit, setProfileEdit] = useState(0);
  const [chapterAction, setChapterAction] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [taskView, setTaskView] = useState<"week" | "personal" | "action">(
    "week",
  );
  const [modal, setModal] = useState<ModalKind>(null);
  const [period, setPeriod] = useState(7);
  const [assessment, setAssessment] = useState<Record<string, number>>({});
  const closeModal = useCallback(() => {
    if (!busyRef.current) setModal(null);
  }, []);
  useEffect(() => {
    const handler = () => setPage(validPage(location.hash.slice(1)));
    window.addEventListener("hashchange", handler);
    return () => window.removeEventListener("hashchange", handler);
  }, []);
  function navigate(next: Page, actionDraft = "") {
    setChapterAction(actionDraft);
    setPage(next);
    location.hash = next;
    setMobileOpen(false);
  }
  const [assessmentVersions, setAssessmentVersions] = useState<
    Record<string, number>
  >({});
  function openAssessment() {
    setAssessmentVersions(
      Object.fromEntries(
        (data?.attributes ?? []).map((a) => [a.key, a.definitionVersion ?? 1]),
      ),
    );
    setAssessment({});
    setModal("assessment");
  }
  async function submitModal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    let success = false;
    if (modal === "reward")
      success = await mutate(
        "/rewards",
        { title: form.get("title"), cost: Number(form.get("cost")) },
        "奖励已加入商店",
      );
    if (modal === "assessment")
      success = await mutate(
        "/attributes",
        {
          values: assessment,
          definitionVersions: Object.fromEntries(
            Object.keys(assessment).map((key) => [
              key,
              assessmentVersions[key],
            ]),
          ),
        },
        "自评已保存，成长经验保持独立",
      );
    if (success) {
      if (modal === "assessment")
        globalThis.dispatchEvent(new Event("attribute-history-refresh"));
      setModal(null);
    }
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
  const lockedFeature =
    page !== "profile" &&
    page !== "expenses" &&
    data.features[page] &&
    !data.features[page].unlocked
      ? data.features[page]
      : null;
  const dateLabel = new Intl.DateTimeFormat("zh-CN", {
    timeZone: user.timezone,
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
  const pendingTasks = data.tasks.filter((t) => !t.completed);
  const dateTime = (date: string) =>
    new Intl.DateTimeFormat("zh-CN", {
      timeZone: user.timezone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));
  const sectionTitle = (
    title: string,
    description: string,
    action?: ReactNode,
  ) => (
    <div className="page-heading">
      <div>
        <h1>{NAV.find((n) => n.key === page)?.label ?? title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
  const pageProps = {
    data,
    stats,
    user,
    busy,
    sectionTitle,
    dateTime,
    mutate,
    openAssessment,
    setModal,
    period,
    setPeriod,
    navigate,
    logout: async () => {
      try {
        await api("/auth/logout", {});
        setData(null);
        setAuth({ ...auth, user: null });
      } catch (e) {
        setToast({ text: (e as Error).message, error: true });
      }
    },
  };
  return (
    <ProfileSession userId={user.id} key={user.id}>
      <div className="app-shell">
        {mobileOpen && (
          <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />
        )}
        <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
          <Brand />
          <div className="workspace-label">
            <i /> 个人成长空间 <span>01</span>
          </div>
          <div className="nav-caption">日常空间</div>
          <nav aria-label="核心功能">
            {CORE_PAGES.map((key) => NAV.find((n) => n.key === key)!).map(
              (item) => (
                <button
                  key={item.key}
                  className={
                    page === item.key ||
                    (item.key === "dashboard" && page === "system")
                      ? "active"
                      : ""
                  }
                  aria-current={
                    page === item.key ||
                    (item.key === "dashboard" && page === "system")
                      ? "page"
                      : undefined
                  }
                  onClick={() => navigate(item.key)}
                >
                  <item.icon size={19} />
                  <span>{item.label}</span>
                  {(
                    data.features as Record<
                      string,
                      { unlocked: boolean; requiredLevel: number }
                    >
                  )[item.key] &&
                    !(
                      data.features as Record<
                        string,
                        { unlocked: boolean; requiredLevel: number }
                      >
                    )[item.key].unlocked && (
                      <small className="nav-seal">
                        <LockKeyhole size={11} />
                        LV.
                        {
                          (
                            data.features as Record<
                              string,
                              { unlocked: boolean; requiredLevel: number }
                            >
                          )[item.key].requiredLevel
                        }
                      </small>
                    )}
                  {item.key === "tasks" && pendingTasks.length > 0 && (
                    <b>{pendingTasks.length}</b>
                  )}
                </button>
              ),
            )}
          </nav>
          <details
            className="more-navigation"
            open={
              page !== "system" &&
              !CORE_PAGES.some((key) => key === page) &&
              page !== "settings" &&
              page !== "feedback"
            }
          >
            <summary>
              <MoreHorizontal size={19} />
              更多功能
            </summary>
            <nav aria-label="更多功能">
              {NAV.filter(
                (item) => !CORE_PAGES.some((key) => key === item.key),
              ).map((item) => (
                <div key={item.key}>
                  {(item.key === "goals" || item.key === "decision") && (
                    <div className="nav-group-label">
                      {item.key === "goals" ? "角色成长" : "日常工具"}
                    </div>
                  )}
                  <button
                    key={item.key}
                    className={page === item.key ? "active" : ""}
                    aria-current={page === item.key ? "page" : undefined}
                    onClick={() => navigate(item.key)}
                  >
                    <item.icon size={17} />
                    <span>{item.label}</span>
                    {item.key === "research" && <ResearchNoticeBadge />}
                    {(
                      data.features as Record<
                        string,
                        { unlocked: boolean; requiredLevel: number }
                      >
                    )[item.key] &&
                      !(
                        data.features as Record<
                          string,
                          { unlocked: boolean; requiredLevel: number }
                        >
                      )[item.key].unlocked && (
                        <small className="nav-seal">
                          LV.
                          {
                            (
                              data.features as Record<
                                string,
                                { unlocked: boolean; requiredLevel: number }
                              >
                            )[item.key].requiredLevel
                          }
                        </small>
                      )}
                  </button>
                </div>
              ))}
            </nav>
          </details>
          <div className="sidebar-bottom">
            <div className="system-card">
              <Sparkles size={18} />
              <div>
                <strong>成长辅助系统</strong>
                <small>按自己的节奏成长</small>
              </div>
              <span className="live-dot" />
            </div>
            <button
              className={
                page === "feedback" ? "footer-nav active" : "footer-nav"
              }
              onClick={() => navigate("feedback")}
            >
              <MessageSquare size={17} /> 建议与反馈
            </button>
            <button
              className={
                page === "settings" ? "footer-nav active" : "footer-nav"
              }
              onClick={() => navigate("settings")}
            >
              <Settings size={17} /> 系统设置
            </button>
            <button
              className="sidebar-user"
              onClick={() => navigate("profile")}
              aria-label="查看个人主页"
            >
              <ProfileAvatar nickname={user.nickname} />
              <div>
                <strong>{user.nickname}</strong>
                <small>LV.{stats.level}</small>
              </div>
            </button>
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
                    (page === "system"
                      ? "指挥中心"
                      : page === "feedback"
                        ? "建议与反馈"
                        : page === "profile"
                          ? "个人主页"
                          : "系统设置")}
                </strong>
              </span>
            </div>
            <div className="topbar-right">
              <span className="today-date">{dateLabel}</span>
              <span className="coin-balance">
                <Coins size={16} /> {stats.coins} <small>系统币</small>
              </span>
              <ProfileMenu
                nickname={user.nickname}
                onProfile={() => navigate("profile")}
                onEdit={() => {
                  setProfileEdit((v) => v + 1);
                  navigate("profile");
                }}
                onSettings={() => navigate("settings")}
                onLogout={() =>
                  void api("/auth/logout", {})
                    .then(() => load())
                    .catch((e) =>
                      setToast({ text: (e as Error).message, error: true }),
                    )
                }
              />
            </div>
          </header>
          <main data-page={page}>
            {page === "profile" && (
              <ProfilePage
                data={data}
                onChanged={load}
                editRequested={profileEdit}
              />
            )}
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
            {page === "tasks" && (
              <>
                <FormalCommissionDesk
                  tasks={data.tasks}
                  active={taskView === "week"}
                  busy={busy}
                  onToggle={(task) =>
                    mutate(
                      `/tasks/${task.id}/${task.completed ? "undo" : "complete"}`,
                      {},
                      task.completed ? "已撤销完成" : "任务已完成",
                    )
                  }
                  controls={
                    <div
                      className="task-view-tabs"
                      role="tablist"
                      aria-label="任务分类"
                    >
                      {(
                        [
                          ["week", "委托台"],
                          ["personal", "个人安排"],
                          ["action", "登记行动"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          role="tab"
                          id={`tab-${key}`}
                          aria-controls={`task-${key}`}
                          aria-selected={taskView === key}
                          onClick={() => setTaskView(key)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  }
                >
                  <div
                    hidden={taskView === "personal"}
                    id={taskView === "action" ? "task-action" : "task-week"}
                    role="tabpanel"
                    aria-labelledby={`tab-${taskView === "action" ? "action" : "week"}`}
                  >
                    {data.features["weekly-actions"] && (
                      <WeeklyActionsPanel
                        data={data}
                        onChanged={refresh}
                        view={taskView === "action" ? "action" : "week"}
                        initialTitle={chapterAction}
                      />
                    )}
                    <details
                      className="legacy-task-section"
                      hidden={taskView !== "week"}
                    >
                      <summary>旧日任务与系统发布记录</summary>
                      <SystemConsole
                        data={data}
                        mode="tasks"
                        onRefresh={refresh}
                      />
                    </details>
                  </div>
                  <div
                    hidden={taskView !== "personal"}
                    id="task-personal"
                    role="tabpanel"
                    aria-labelledby="tab-personal"
                  >
                    {data.features["personal-schedules"] && (
                      <PersonalSchedulePanel data={data} onChanged={refresh} />
                    )}
                  </div>
                </FormalCommissionDesk>
              </>
            )}
            {page === "goals" && (
              <LifeChapters
                host={data.user.nickname}
                refresh={refresh}
                onRegister={(task) => {
                  setTaskView("action");
                  navigate("tasks", task);
                }}
              />
            )}
            {(page === "dashboard" ||
              page === "system" ||
              page === "goals") && (
              <SystemConsole
                data={data}
                mode={page === "system" ? "dashboard" : page}
                initialSection={page === "system" ? "system" : "overview"}
                onRefresh={refresh}
              />
            )}
            {page === "growth" && !lockedFeature && (
              <GrowthPage {...pageProps} refresh={refresh} />
            )}
            {page === "skills" && !lockedFeature && (
              <SkillsPage {...pageProps} refresh={refresh} />
            )}
            {page === "careers" && !lockedFeature && (
              <CareersPage {...pageProps} />
            )}
            {page === "achievements" && !lockedFeature && (
              <AchievementsPage {...pageProps} />
            )}
            {page === "rewards" && !lockedFeature && (
              <RewardsPage {...pageProps} />
            )}
            {page === "reports" && !lockedFeature && (
              <ReportsPage {...pageProps} />
            )}
            {page === "feedback" && <FeedbackPage {...pageProps} />}
            {page === "decision" && !lockedFeature && <DecisionPage />}
            {page === "research" && <ResearchPage />}
            {page === "expenses" && <ExpensePage timezone={user.timezone} />}
            {page === "random-events" &&
              (data.features["random-events"] ? (
                <RandomEventsPage
                  timezone={user.timezone}
                  onChanged={() => void refresh()}
                />
              ) : (
                <section className="panel">
                  <h1>随机事件暂未启用</h1>
                  <p>请更新本地服务后重试。</p>
                </section>
              ))}
            {page === "hidden-tasks" &&
              (data.features["hidden-tasks"] ? (
                <HiddenTasksPage
                  timezone={user.timezone}
                  onChanged={() => void refresh()}
                />
              ) : (
                <section className="panel">
                  <h1>隐藏任务暂未启用</h1>
                  <p>请更新本地服务后重试。</p>
                </section>
              ))}
            {page === "directions" && (
              <DirectionPanel
                skillStamp={data.skills
                  .map((s) => `${s.key}:${s.name}:${s.level}`)
                  .join("|")}
                dateTime={(at) =>
                  new Date(at).toLocaleString("zh-CN", {
                    timeZone: user.timezone,
                    hour12: false,
                  })
                }
                onChanged={() => {}}
              />
            )}
            {page === "interests" && <InterestsPage timezone={user.timezone} />}
            {page === "personality" && (
              <PersonalityPage timezone={user.timezone} />
            )}
            {page === "settings" && <SettingsPage {...pageProps} />}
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
            {toast.error ? (
              <CircleHelp size={19} />
            ) : (
              <CheckCircle2 size={19} />
            )}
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
          <WorkspaceModal
            data={data}
            modal={modal}
            busy={busy}
            closeModal={closeModal}
            submitModal={submitModal}
            assessment={assessment}
            setAssessment={setAssessment}
          />
        )}
      </div>
    </ProfileSession>
  );
}
