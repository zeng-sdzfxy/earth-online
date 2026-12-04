import { Check, ChevronRight, Clock3, Crosshair, Radio } from "lucide-react";
import { useState } from "react";
import relayArt from "./assets/commission-relay.webp";
import { RewardDetails, RewardPills } from "./PreviewRewards.tsx";
import {
  availablePreviewTasks,
  previewClue,
  previewTaskReward,
  type PreviewState,
  type PreviewTask,
} from "./progress.ts";
import "./commission-desk.css";

const tabs = [
  { id: "all", label: "全部" },
  { id: "weekly", label: "本周" },
  { id: "side", label: "支线" },
  { id: "completed", label: "已完成" },
] as const;

type DeskTab = (typeof tabs)[number]["id"];

const emptyText: Record<DeskTab, string> = {
  all: "当前没有可接取的委托。",
  weekly: "本周没有委托。",
  side: "当前没有已接取的支线。",
  completed: "完成的委托会留在这里。",
};

interface CommissionDeskProps {
  state: PreviewState;
  focusTask: PreviewTask | undefined;
  onToggle: (task: PreviewTask) => void;
  onClue: () => void;
  initialTab?: DeskTab;
}

function sourceLabel(task: PreviewTask, clueId: string) {
  if (task.id === clueId) return "幕后支线";
  return task.weekly ? "本周委托" : "主线委托";
}

export default function CommissionDesk({
  state,
  focusTask,
  onToggle,
  onClue,
  initialTab = "all",
}: CommissionDeskProps) {
  const [tab, setTab] = useState(initialTab);
  const tasks = availablePreviewTasks(state);
  const clueId = previewClue(state).id;
  const grouped = {
    all: tasks,
    weekly: tasks.filter((task) => task.weekly),
    side: tasks.filter((task) => task.id === clueId),
    completed: tasks.filter((task) => Boolean(state.completions[task.id])),
  };
  const visible = grouped[tab];
  const priority =
    visible.find(
      (task) => task.id === focusTask?.id && !state.completions[task.id],
    ) ?? visible.find((task) => !state.completions[task.id]);
  const rest = visible.filter((task) => task.id !== priority?.id);
  const priorityReward = priority && previewTaskReward(state, priority);
  const clueVisible =
    state.clue === "pending" && (tab === "side" || tab === "all");

  return (
    <section className="page-body commission-desk">
      <header className="commission-header">
        <div>
          <div className="eyebrow">
            <Crosshair size={17} aria-hidden="true" /> 行动委托
          </div>
          <h1>任务委托台</h1>
        </div>
        <dl className="commission-counts">
          <div>
            <dt>待完成</dt>
            <dd>{tasks.length - grouped.completed.length}</dd>
          </div>
          <div>
            <dt>已完成</dt>
            <dd>{grouped.completed.length}</dd>
          </div>
        </dl>
      </header>

      <div className="commission-filters" role="group" aria-label="筛选委托">
        {tabs.map(({ id, label }) => (
          <button
            type="button"
            key={id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {label} <span>{grouped[id].length}</span>
          </button>
        ))}
      </div>

      {priority && priorityReward && (
        <article className="commission-priority">
          <img className="commission-priority-art" src={relayArt} alt="" />
          <div className="commission-priority-content">
            <div className="commission-meta">
              <span className="commission-priority-status">
                <Crosshair size={14} aria-hidden="true" /> 优先委托
              </span>
              <span>{sourceLabel(priority, clueId)}</span>
              <span>
                <Clock3 size={13} aria-hidden="true" /> {priority.minutes} 分钟
              </span>
            </div>
            <h2>{priority.title}</h2>
            <p>{priority.description}</p>
            <div className="commission-priority-reward">
              <RewardPills reward={priorityReward} />
              <RewardDetails reward={priorityReward} />
            </div>
            <button
              type="button"
              className="commission-primary"
              aria-label="切换任务状态"
              aria-pressed={false}
              onClick={() => onToggle(priority)}
            >
              标记完成 <Check size={19} aria-hidden="true" />
            </button>
          </div>
        </article>
      )}

      {clueVisible && (
        <button type="button" className="commission-clue" onClick={onClue}>
          <Radio size={20} aria-hidden="true" />
          <span>发现一条新线索</span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      )}

      {rest.length > 0 && (
        <div className="commission-queue">
          {rest.map((task) => {
            const done = Boolean(state.completions[task.id]);
            return (
              <article
                className="commission-row"
                data-done={done}
                key={task.id}
              >
                <button
                  className="commission-row-check"
                  type="button"
                  aria-label="切换任务状态"
                  aria-pressed={done}
                  onClick={() => onToggle(task)}
                >
                  {done && <Check size={19} aria-hidden="true" />}
                </button>
                <div className="commission-row-copy">
                  <span>
                    {sourceLabel(task, clueId)} · {task.minutes} 分钟
                    {done ? " · 已完成" : ""}
                  </span>
                  <h3>{task.title}</h3>
                  <p>{task.description}</p>
                </div>
                <RewardDetails reward={previewTaskReward(state, task)} />
              </article>
            );
          })}
        </div>
      )}
      {visible.length === 0 && (
        <p className="commission-empty">{emptyText[tab]}</p>
      )}
    </section>
  );
}
