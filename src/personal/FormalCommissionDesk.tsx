import { Check, Clock3, Coins, Crosshair, Zap } from "lucide-react";
import { useState, type ReactNode } from "react";
import relayArt from "../awakening-preview/assets/commission-relay.webp";
import type { Task } from "../shared.ts";
import "../awakening-preview/commission-desk.css";
import "./formal-desk.css";

const filters = [
  { key: "all", label: "全部" },
  { key: "weekly", label: "本周" },
  { key: "side", label: "支线" },
  { key: "completed", label: "已完成" },
] as const;

function kind(task: Task) {
  if (task.origin === "weekly") return "本周委托";
  if (task.origin === "personal") return "个人安排";
  if (task.origin === "action") return "自主行动";
  if (task.type === "main") return "主线委托";
  return task.type === "side" ? "支线委托" : "日常委托";
}

function Reward({ task }: { task: Task }) {
  return (
    <div className="formal-desk-reward">
      <span>
        <Zap size={14} aria-hidden="true" /> {task.exp} EXP
      </span>
      <span>
        <Coins size={14} aria-hidden="true" /> {task.coins} 币
      </span>
    </div>
  );
}

export default function FormalCommissionDesk({
  tasks,
  active,
  busy,
  onToggle,
  controls,
  children,
}: {
  tasks: Task[];
  active: boolean;
  busy: boolean;
  onToggle: (task: Task) => Promise<unknown>;
  controls: ReactNode;
  children: ReactNode;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]["key"]>("all");
  const grouped = {
    all: tasks,
    weekly: tasks.filter((task) => task.origin === "weekly"),
    side: tasks.filter(
      (task) =>
        task.type === "side" &&
        task.origin !== "weekly" &&
        task.origin !== "action",
    ),
    completed: tasks.filter((task) => task.completed),
  };
  const shown = grouped[filter];
  const priority = shown.find((task) => !task.completed);
  return (
    <section className="commission-desk formal-desk">
      <header className="commission-header">
        <div>
          <div className="eyebrow">
            <Crosshair size={16} aria-hidden="true" /> 行动委托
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
      {controls}
      {active && (
        <>
          <div
            className="commission-filters"
            role="group"
            aria-label="筛选委托"
          >
            {filters.map(({ key, label }) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label} <span>{grouped[key].length}</span>
              </button>
            ))}
          </div>
          {priority && (
            <article className="commission-priority">
              <img className="commission-priority-art" src={relayArt} alt="" />
              <div className="commission-priority-content">
                <div className="commission-meta">
                  <span className="commission-priority-status">
                    <Crosshair size={14} aria-hidden="true" /> 优先委托
                  </span>
                  <span>{kind(priority)}</span>
                  {!!priority.minutes && (
                    <span>
                      <Clock3 size={14} aria-hidden="true" /> {priority.minutes}{" "}
                      分钟
                    </span>
                  )}
                </div>
                <h2>{priority.title}</h2>
                {priority.origin !== "personal" && priority.rationale && (
                  <p>{priority.rationale}</p>
                )}
                <div className="commission-priority-reward">
                  <Reward task={priority} />
                </div>
                <button
                  type="button"
                  className="commission-primary"
                  disabled={busy}
                  onClick={() => void onToggle(priority)}
                >
                  标记完成 <Check size={18} aria-hidden="true" />
                </button>
              </div>
            </article>
          )}
          <div className="commission-queue">
            {shown
              .filter((task) => task.id !== priority?.id)
              .map((task) => (
                <article
                  className="commission-row"
                  data-done={task.completed}
                  key={task.id}
                >
                  <button
                    type="button"
                    className="commission-row-check"
                    disabled={busy}
                    aria-label={`${task.completed ? "撤销" : "完成"}：${task.title}`}
                    aria-pressed={task.completed}
                    onClick={() => void onToggle(task)}
                  >
                    {task.completed && <Check size={17} aria-hidden="true" />}
                  </button>
                  <div className="commission-row-copy">
                    <span>
                      {kind(task)}
                      {task.minutes ? ` · ${task.minutes} 分钟` : ""}
                      {task.completed ? " · 已完成" : ""}
                    </span>
                    <h3>{task.title}</h3>
                    {task.origin !== "personal" && task.rationale && (
                      <details className="formal-desk-detail">
                        <summary>查看详情</summary>
                        <p>{task.rationale}</p>
                      </details>
                    )}
                  </div>
                  <Reward task={task} />
                </article>
              ))}
          </div>
          {!shown.length && (
            <p className="commission-empty">
              {filter === "completed"
                ? "还没有完成记录。"
                : "这里暂时没有委托。"}
            </p>
          )}
        </>
      )}
      <div className="formal-desk-panels">{children}</div>
    </section>
  );
}
