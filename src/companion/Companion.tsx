import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle, Volume2, X } from "lucide-react";
import type { Dashboard } from "../shared.ts";
import type { CompanionProposal } from "../../server/companion/tasks.ts";
import { api } from "../api.ts";
import { CompanionVoice, clampCompanion, chooseChineseVoice } from "./voice.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import "./companion.css";
import { OnlineCompanionVoice } from "./online-voice.ts";
type Encounter = {
  id: string;
  title: string;
  day: string;
  status: string;
  exp: number;
  coins: number;
  source: string;
};
const dragon = new URL(
  "../../desktop/pet/assets/white-dragon-v1.png",
  import.meta.url,
).href;

export default function Companion({
  data,
  onRefresh,
}: {
  data: Dashboard;
  onRefresh: () => Promise<void>;
}) {
  const [encounter, setEncounter] = useState<Encounter | null>(null);
  const [scheduled, setScheduled] = useState<
    { id: string; title: string; scheduled_date: string }[]
  >([]);
  const [date, setDate] = useState("");
  const [scheduleTask, setScheduleTask] = useState<
    Dashboard["tasks"][number] | null
  >(null);
  const [open, setOpen] = useState(
    new URLSearchParams(location.search).get("companion") === "tasks",
  );
  const [small, setSmall] = useState(false),
    [scale, setScale] = useState(100),
    [menu, setMenu] = useState(false);
  const [point, setPoint] = useState({
    x: innerWidth - 156,
    y: innerHeight - 245,
  });
  const [bubble, setBubble] = useState("叮~宿主，我在这里。点击我查看任务吧~");
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [reason, setReason] = useState("");
  const [consent, setConsent] = useState(false),
    [proposal, setProposal] = useState<CompanionProposal | null>(null),
    [confirm, setConfirm] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false),
    [volume, setVolume] = useState(0.65),
    [hasVoice, setHasVoice] = useState(false);
  const [voiceMode, setVoiceMode] = useState<"online" | "local">("online");
  const [voiceError, setVoiceError] = useState("");
  const [automatic, setAutomatic] = useState(true);
  const automaticShown = useRef(new Set<string>());
  const priorTaskIds = useRef(new Set(data.tasks.map((t) => t.id)));
  const ownTaskNotice = useRef(false);
  const alive = useRef(true);
  const voice = useRef<CompanionVoice | OnlineCompanionVoice | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    lock = useRef(false);
  const lastLevel = useRef(data.stats.level),
    drag = useRef<{
      x: number;
      y: number;
      origin: { x: number; y: number };
      moved: boolean;
    } | null>(null);
  const size = small
    ? { w: 58, h: 58 }
    : { w: (130 * scale) / 100, h: (205 * scale) / 100 };
  const say = (id: string, text: string) => {
    if (!alive.current) return;
    setBubble(text);
    const spoken = voice.current?.say(id, text);
    if (timer.current) clearTimeout(timer.current);
    if (!(spoken && voice.current instanceof OnlineCompanionVoice))
      timer.current = setTimeout(() => setBubble(""), 8000);
  };
  useEffect(() => {
    alive.current = true;
    const synth =
      "speechSynthesis" in window ? window.speechSynthesis : undefined;
    const player =
      voiceMode === "online"
        ? new OnlineCompanionVoice({
            onState: (event) => {
              if (!alive.current || voice.current !== player) return;
              if (timer.current) clearTimeout(timer.current);
              if (event.type === "loading" || event.type === "playing") {
                setBubble(event.text);
                setVoiceError("");
              }
              if (event.type === "ended")
                timer.current = setTimeout(() => setBubble(""), 1600);
              if (event.type === "error") {
                setVoiceError(event.message ?? "在线语音失败，文字仍保留。");
                timer.current = setTimeout(() => setBubble(""), 8000);
              }
            },
          })
        : new CompanionVoice(synth);
    voice.current = player;
    player.enabled = voiceOn;
    player.volume = volume;
    setVoiceError("");
    const statusController = new AbortController();
    if (player instanceof OnlineCompanionVoice) {
      setHasVoice(false);
      void api<{ available: boolean }>("/speech/status")
        .then((result) => {
          if (
            alive.current &&
            voice.current === player &&
            !statusController.signal.aborted
          ) {
            player.available = result.available;
            setHasVoice(result.available);
          }
        })
        .catch(() => {
          if (alive.current && voice.current === player) setHasVoice(false);
        });
    }
    const update = () => {
      if (voiceMode === "local")
        setHasVoice(!!synth && !!chooseChineseVoice(synth.getVoices()));
    };
    update();
    synth?.addEventListener("voiceschanged", update);
    const scan = (event: Event) => {
      if (!document.hidden)
        say(
          (event as CustomEvent<{ id: string }>).detail.id,
          "叮~宿主信息录入完毕，新的历练即将开始~",
        );
    };
    const hide = () => {
      if (document.hidden) {
        voice.current?.stop();
        setBubble("");
      }
    };
    window.addEventListener("earth-online:scan-complete", scan);
    document.addEventListener("visibilitychange", hide);
    return () => {
      alive.current = false;
      statusController.abort();
      voice.current?.stop();
      if (timer.current) clearTimeout(timer.current);
      synth?.removeEventListener("voiceschanged", update);
      window.removeEventListener("earth-online:scan-complete", scan);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [voiceMode]);
  useEffect(() => {
    if (voice.current) {
      voice.current.enabled = voiceOn;
      voice.current.volume = volume;
      if (!voiceOn) voice.current.stop();
    }
  }, [voiceOn, volume]);
  useEffect(() => {
    if (data.stats.level > lastLevel.current)
      say(
        `level-${data.stats.level}`,
        `叮~恭喜宿主进阶至 Lv.${data.stats.level}，继续向前吧~`,
      );
    lastLevel.current = data.stats.level;
  }, [data.stats.level]);
  useEffect(() => {
    const fit = () =>
      setPoint((p) =>
        clampCompanion(p, innerWidth, innerHeight, size.w, size.h),
      );
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [scale, small]);
  useEffect(() => {
    if (open)
      void api<{
        items: { id: string; title: string; scheduled_date: string }[];
      }>("/companion/tasks/scheduled")
        .then((r) => setScheduled(r.items))
        .catch((e) => setError(e.message));
  }, [open, data]);
  useEffect(() => {
    const fresh = data.tasks.filter(
      (t) => !priorTaskIds.current.has(t.id) && !t.completed,
    );
    priorTaskIds.current = new Set(data.tasks.map((t) => t.id));
    if (ownTaskNotice.current) {
      ownTaskNotice.current = false;
      return;
    }
    if (fresh.length && !document.hidden && !small) {
      const t = fresh[0];
      say(
        `new-task-${t.id}`,
        `叮~宿主，收到新的${t.type === "main" ? "主线" : t.origin === "event" ? "探索" : "日常"}任务哦~`,
      );
    }
  }, [data.tasks]);
  useEffect(() => {
    if (
      !automatic ||
      small ||
      !data.goals.some((g) => g.status === "active") ||
      automaticShown.current.has(data.today)
    )
      return;
    const timer = setTimeout(() => {
      if (document.hidden || lock.current) return;
      automaticShown.current.add(data.today);
      void api<Encounter>("/companion/event", { action: "view" })
        .then((r) => {
          if (r.status === "pending" && !document.hidden)
            say(
              `offer-${r.id}`,
              "叮~宿主，发现一项可选机缘，点击任务面板查看，接受或拒绝都由你决定~",
            );
        })
        .catch(() => {});
    }, 30000);
    return () => clearTimeout(timer);
  }, [automatic, small, data.today, data.goals]);
  async function action(key: string, work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(key);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  const draft = (mode: "publish" | "adjust") =>
    action("draft", async () => {
      const p = await api<CompanionProposal>("/companion/tasks/draft", {
        mode,
        reason,
        requestKey: crypto.randomUUID(),
      });
      setProposal(p);
      setConsent(false);
      say(p.id, "叮~任务候选已准备好，请宿主先查看，再决定是否批准哦~");
    });
  const decide = (decision: "approve" | "reject") =>
    action("decide", async () => {
      if (!proposal) return;
      const p = await api<CompanionProposal>(
        `/companion/tasks/${proposal.id}/decide`,
        { action: decision },
      );
      setProposal(p);
      setConfirm(false);
      ownTaskNotice.current = true;
      await onRefresh();
      say(
        p.id + decision,
        decision === "approve"
          ? p.mode === "adjust"
            ? "你的任务调整申请已经通过啦~"
            : "叮~宿主，收到新的日常任务哦~"
          : "叮~候选已驳回，原任务保持不变。",
      );
    });
  return (
    <>
      <div
        className={`dragon-companion ${small ? "minimized" : ""}`}
        style={{ left: point.x, top: point.y, width: size.w, height: size.h }}
      >
        {bubble && !small && (
          <div
            className={`dragon-bubble ${point.x < innerWidth / 2 ? "bubble-right" : "bubble-left"}`}
            role="status"
          >
            {bubble}
          </div>
        )}
        <button
          className="dragon-character"
          aria-label={small ? "展开白龙少女" : "白龙少女任务助手"}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu((m) => !m);
          }}
          onWheel={(e) =>
            setScale((s) =>
              Math.max(75, Math.min(150, s + (e.deltaY < 0 ? 25 : -25))),
            )
          }
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              origin: point,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x,
              dy = e.clientY - d.y;
            if (Math.hypot(dx, dy) > 6) d.moved = true;
            if (d.moved)
              setPoint(
                clampCompanion(
                  { x: d.origin.x + dx, y: d.origin.y + dy },
                  innerWidth,
                  innerHeight,
                  size.w,
                  size.h,
                ),
              );
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.releasePointerCapture(e.pointerId);
            if (d && !d.moved) {
              if (small) setSmall(false);
              else {
                setOpen((v) => !v);
                say(
                  crypto.randomUUID(),
                  [
                    "叮~宿主，今天也一起前进一步吧~",
                    "宿主，我在哦。先完成一件小事就很棒啦~",
                  ][Math.floor(Math.random() * 2)],
                );
              }
            }
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setSmall(false);
              setOpen((v) => !v);
            }
          }}
        >
          {small ? (
            "龙"
          ) : (
            <img src={dragon} alt="白发紫瞳白龙少女" draggable={false} />
          )}
        </button>
        {!small && (
          <button
            className="dragon-minimize"
            aria-label="最小化白龙少女"
            onClick={() => {
              setSmall(true);
              setOpen(false);
              voice.current?.stop();
            }}
          >
            <ChevronDown size={14} />
          </button>
        )}
        {menu && (
          <div className="dragon-context" role="menu">
            <button
              onClick={() => {
                setScale((s) => (s >= 150 ? 75 : s + 25));
                setMenu(false);
              }}
            >
              大小 {scale}%
            </button>
            <button
              onClick={() => {
                setSmall(true);
                setOpen(false);
                setMenu(false);
              }}
            >
              最小化
            </button>
            <button
              onClick={() => {
                setVoiceOn((v) => !v);
                setMenu(false);
              }}
            >
              语音{voiceOn ? "关闭" : "开启"}
            </button>
            <button onClick={() => setMenu(false)}>关闭菜单</button>
            <small>桌面置顶与退出在原生桌宠右键菜单</small>
          </div>
        )}
      </div>
      {open && (
        <aside className="companion-task-panel" aria-label="白龙任务面板">
          <header>
            <div>
              <span className="eyebrow">DRAGON / 任务执事</span>
              <h2>宿主，今日历练已就绪。</h2>
            </div>
            <button
              className="icon-button"
              aria-label="关闭白龙任务面板"
              onClick={() => {
                setOpen(false);
                voice.current?.stop();
              }}
            >
              <X size={18} />
            </button>
          </header>
          <div className="companion-task-scroll">
            {error && (
              <p role="alert" className="system-error">
                {error}
              </p>
            )}
            <div className="companion-voice">
              <label>
                <input
                  type="checkbox"
                  checked={voiceOn}
                  onChange={(e) => {
                    setVoiceOn(e.target.checked);
                    if (e.target.checked) {
                      voice.current!.enabled = true;
                      say(
                        crypto.randomUUID(),
                        "叮~语音已开启，宿主，我会陪着你哦~",
                      );
                    }
                  }}
                />
                语音播放
              </label>
              <Volume2 size={14} />
              <input
                aria-label="桌宠音量"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
              />
              <button onClick={() => voice.current?.stop()}>停止</button>
            </div>
            <label className="companion-voice-select">
              声线
              <select
                aria-label="桌宠声线"
                value={voiceMode}
                onChange={(e) => {
                  voice.current?.stop();
                  setVoiceMode(e.target.value as "online" | "local");
                }}
              >
                <option value="online">千雪在线女声</option>
                <option value="local">本机朗读（离线备选）</option>
              </select>
            </label>
            {voiceMode === "online" && (
              <p className="companion-hint">
                千雪自然声线；温柔、活泼是你的偏好，当前服务未启用精细表达控制。开启后只发送当前朗读文字，按量计费，可随时关闭。语音费用暂未并入原AI用量统计。
              </p>
            )}
            {voiceError && (
              <p role="alert" className="companion-hint">
                {voiceError}
              </p>
            )}
            {!hasVoice && (
              <p className="companion-hint">
                {voiceMode === "online"
                  ? "千雪在线语音暂未就绪，文字气泡仍可使用。不会自动切回机械声线。"
                  : "本机暂无可用中文声线，文字气泡仍可使用。"}
              </p>
            )}
            <p className="companion-hint">
              主线：
              {data.goals.find((g) => g.status === "active")?.title ??
                "尚未确认"}
            </p>
            {data.tasks.length ? (
              data.tasks.map((t) => (
                <article
                  className={`companion-task ${t.completed ? "done" : ""}`}
                  key={t.id}
                >
                  <span className="tag">
                    {t.origin === "event"
                      ? "随机探索"
                      : t.type === "main"
                        ? "主线"
                        : t.type === "daily"
                          ? "日常"
                          : "支线"}{" "}
                    · {t.scheduled_date ?? "不限日期"}
                  </span>
                  <strong>{t.title}</strong>
                  <small>
                    {t.origin === "event"
                      ? "每日可选随机探索"
                      : t.rationale || "按自己的节奏完成"}{" "}
                    · 约 {t.minutes ?? 0} 分钟
                  </small>
                  <div>
                    <b>
                      +{t.exp} EXP · +{t.coins} 系统币
                    </b>
                    <button
                      className="secondary"
                      disabled={!!busy || t.completed}
                      onClick={() =>
                        void action(t.id, async () => {
                          await api(`/tasks/${t.id}/complete`, {});
                          await onRefresh();
                          say(
                            `done-${t.id}-${data.today}`,
                            "太棒啦宿主，任务完成，奖励已发放~",
                          );
                        })
                      }
                    >
                      {t.completed ? (
                        <>
                          <Check size={13} />
                          已完成
                        </>
                      ) : (
                        "完成历练"
                      )}
                    </button>
                  </div>
                  {(t.origin === "system" || t.origin === "rescheduled") &&
                    !t.completed && (
                      <button
                        className="text-button"
                        disabled={!!busy}
                        onClick={() => {
                          setScheduleTask(t);
                          setDate("");
                        }}
                      >
                        申请修改执行日期
                      </button>
                    )}
                </article>
              ))
            ) : (
              <p className="companion-hint">
                暂无任务，完成评估并确认主线后，可向系统申请。
              </p>
            )}
            {scheduled.length > 0 && (
              <section className="companion-proposal">
                <h3>已排期的历练</h3>
                {scheduled.map((t) => (
                  <p key={t.id}>
                    {t.scheduled_date} · {t.title}
                  </p>
                ))}
              </section>
            )}
            <section className="companion-application">
              <h3>随机机缘 · 每日一次</h3>
              <label className="companion-consent">
                <input
                  type="checkbox"
                  checked={automatic}
                  onChange={(e) => setAutomatic(e.target.checked)}
                />
                显示今日随机机缘提示
              </label>
              <p className="companion-hint">
                可选 5
                分钟探索，接受后才加入任务；拒绝后今日不再推送，刷新不会重抽。
              </p>
              {!encounter ? (
                <button
                  className="secondary"
                  disabled={!!busy}
                  onClick={() =>
                    void action("event", async () => {
                      const r = await api<Encounter>("/companion/event", {
                        action: "view",
                      });
                      setEncounter(r);
                      say(
                        r.id,
                        "叮~宿主，发现一个可选探索哦，接受或拒绝都由你决定~",
                      );
                    })
                  }
                >
                  检测今日机缘
                </button>
              ) : (
                <>
                  <p>
                    {encounter.title} · +{encounter.exp} EXP / +
                    {encounter.coins} 币
                  </p>
                  {encounter.status === "pending" ? (
                    <div className="companion-buttons">
                      {(["accept", "reject"] as const).map((a) => (
                        <button
                          key={a}
                          className="secondary"
                          disabled={!!busy}
                          onClick={() =>
                            void action("event", async () => {
                              setEncounter(
                                await api("/companion/event", { action: a }),
                              );
                              await onRefresh();
                            })
                          }
                        >
                          {a === "accept" ? "接受探索任务" : "拒绝本次机缘"}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p role="status">
                      {encounter.status === "accepted"
                        ? "已接受 · 可在任务列表完成"
                        : "已拒绝 · 今天不再推送"}
                    </p>
                  )}
                </>
              )}
            </section>
            <section className="companion-application">
              <h3>向系统申请任务</h3>
              <label>
                修改内容或时限说明
                <textarea
                  aria-label="桌宠任务调整理由"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={1000}
                  placeholder="例如：今天时间较少，请替换为约 10 分钟的练习。修改执行日期请点任务下方入口。"
                />
              </label>
              <label className="companion-consent">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                本次允许使用已确认主线、能力数值、时间约束和今日完成记录生成候选；不读取聊天或长期记忆。
              </label>
              <div className="companion-buttons">
                <button
                  className="secondary"
                  disabled={!!busy || !consent}
                  onClick={() => void draft("publish")}
                >
                  申请发布任务
                </button>
                <button
                  className="secondary"
                  disabled={!!busy || !consent || reason.trim().length < 2}
                  onClick={() => void draft("adjust")}
                >
                  申请调整任务
                </button>
              </div>
              <small>
                候选先预览，批准后执行。任务改期保留原奖励，已完成任务不可改写。
              </small>
            </section>
            {busy && (
              <p role="status">
                <LoaderCircle className="spin" size={14} />
                【系统提示】处理中，请稍候…
              </p>
            )}
            {proposal && (
              <section className="companion-proposal">
                <h3>
                  【
                  {proposal.status === "pending"
                    ? "审核中 · 等待本人批准"
                    : proposal.status === "approved"
                      ? "已通过并执行"
                      : "已驳回"}
                  】
                </h3>
                {proposal.tasks.map((t, i) => (
                  <p key={i}>
                    {t.title} · {t.minutes}分钟
                    <br />
                    <b>
                      +{t.exp} EXP · +{t.coins} 系统币
                    </b>
                    <br />
                    <small>{t.rationale}</small>
                  </p>
                ))}
                {proposal.status === "pending" && (
                  <div className="companion-buttons">
                    <button
                      className="primary"
                      disabled={!!busy}
                      onClick={() => setConfirm(true)}
                    >
                      批准具体任务
                    </button>
                    <button
                      className="secondary"
                      disabled={!!busy}
                      onClick={() => void decide("reject")}
                    >
                      驳回申请
                    </button>
                  </div>
                )}
                <small>候选 10 分钟内有效，服务重启后须重新申请。</small>
              </section>
            )}
          </div>
        </aside>
      )}
      {scheduleTask && (
        <ConfirmDialog
          title="申请修改任务日期"
          confirmLabel="确认改期"
          busy={!!busy}
          disabled={!date || reason.trim().length < 2}
          onCancel={() => setScheduleTask(null)}
          onConfirm={() =>
            void action("schedule", async () => {
              await api("/companion/tasks/reschedule", {
                taskId: scheduleTask.id,
                date,
                reason,
                confirmation: "确认改期",
              });
              await onRefresh();
              say(
                crypto.randomUUID(),
                `你的任务调整申请已经通过啦~执行日期已改为 ${date}`,
              );
              setScheduleTask(null);
            })
          }
        >
          <p>
            将「{scheduleTask.title}」改期，原记录归档保留；奖励仍为{" "}
            {scheduleTask.exp} EXP / {scheduleTask.coins} 系统币。不会提前发奖。
          </p>
          <label>
            新的执行日期（明天起 30 天内）
            <input
              aria-label="新的执行日期"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            改期理由
            <textarea
              aria-label="改期理由"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
            />
          </label>
          {error && <p role="alert">{error}</p>}
        </ConfirmDialog>
      )}
      {confirm && proposal && (
        <ConfirmDialog
          title="确认执行具体任务候选"
          confirmLabel="批准并执行"
          busy={!!busy}
          onCancel={() => setConfirm(false)}
          onConfirm={() => void decide("approve")}
        >
          <p>
            {proposal.mode === "adjust"
              ? "将替换今天尚未完成的系统任务，已完成记录与奖励保留。"
              : "将发布以上今日任务。"}
            完成后才会获得奖励。
          </p>
          {proposal.tasks.map((t, i) => (
            <p key={i}>
              {t.title} · {t.minutes} 分钟 · {t.exp} EXP / {t.coins} 币
            </p>
          ))}
        </ConfirmDialog>
      )}
    </>
  );
}
