import { ArrowDown, ArrowRight, ArrowUp, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { customChapterTitles } from "../system/life-chapter-contracts.ts";
import "./host-form.css";

type DraftTask = { id: number; text: string };
const minTasks = 2;
const maxTasks = 5;
const maxTaskText = 450;

export default function HostForm({
  onCreate,
  existingHost,
}: {
  onCreate: (
    name: string,
    goal: string,
    actions: string[],
  ) => void | Promise<void>;
  existingHost?: string;
}) {
  const [tasks, setTasks] = useState<DraftTask[]>([
    { id: 1, text: "" },
    { id: 2, text: "" },
  ]);
  const nextId = useRef(minTasks + 1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const actions = tasks.map(({ text }) => text.trim());
  const titles = customChapterTitles(actions);

  function moveTask(index: number, offset: number) {
    const next = [...tasks];
    const [task] = next.splice(index, 1);
    next.splice(index + offset, 0, task);
    setTasks(next);
  }

  return (
    <form
      className="modal-pad host-form"
      onChange={() => setError("")}
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const data = new FormData(event.currentTarget);
        const name = existingHost ?? String(data.get("name")).trim();
        const goal = String(data.get("goal")).trim();
        if (!name || !goal || actions.some((task) => !task)) {
          setError("请填写宿主名称、主线目标和每一项任务。");
        } else if (new Set(actions).size !== actions.length) {
          setError("每项任务要不同，请修改重复的任务。");
        } else if (actions.join("\n").length > maxTaskText) {
          setError("任务内容太长，请缩短到合计 450 字以内。");
        } else {
          setBusy(true);
          try {
            await onCreate(name, goal, actions);
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "无法创建主线，请重试。",
            );
          } finally {
            setBusy(false);
          }
        }
      }}
    >
      <header>
        <h2>创建宿主主线</h2>
        <p>写下目标和 2 至 5 项行动。每项行动对应一章。</p>
      </header>
      <div className={existingHost ? "host-fields-single" : "host-fields"}>
        {!existingHost && (
          <label>
            宿主名称
            <input name="name" required maxLength={24} />
          </label>
        )}
        <label>
          主线目标
          <input name="goal" required maxLength={80} />
        </label>
      </div>
      <div className="host-route">
        <section aria-labelledby="host-tasks-title">
          <h3 id="host-tasks-title">章节任务</h3>
          <ol className="host-tasks">
            {tasks.map((task, index) => (
              <li key={task.id}>
                <label>
                  第 {index + 1} 项任务
                  <input
                    required
                    minLength={existingHost ? 2 : undefined}
                    maxLength={existingHost ? 160 : maxTaskText}
                    value={task.text}
                    onChange={(event) => {
                      const text = event.currentTarget.value;
                      setTasks(
                        tasks.map((row) =>
                          row.id === task.id ? { ...row, text } : row,
                        ),
                      );
                    }}
                  />
                </label>
                <div className="host-task-actions">
                  <button
                    type="button"
                    className="quiet"
                    disabled={index === 0}
                    aria-label={`上移第 ${index + 1} 项任务`}
                    onClick={() => moveTask(index, -1)}
                  >
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    disabled={index === tasks.length - 1}
                    aria-label={`下移第 ${index + 1} 项任务`}
                    onClick={() => moveTask(index, 1)}
                  >
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                  {tasks.length > minTasks && (
                    <button
                      type="button"
                      className="quiet"
                      aria-label={`移除第 ${index + 1} 项任务`}
                      onClick={() => {
                        setTasks(tasks.filter((row) => row.id !== task.id));
                        setError("");
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="quiet host-add"
            disabled={tasks.length === maxTasks}
            onClick={() =>
              setTasks([...tasks, { id: nextId.current++, text: "" }])
            }
          >
            <Plus size={16} aria-hidden="true" /> 添加任务
          </button>
        </section>
        <section className="host-route-preview">
          <h3 id="host-preview-title">章节预览</h3>
          <ol aria-labelledby="host-preview-title">
            {tasks.map((task, index) => (
              <li key={task.id}>
                <span>第 {index + 1} 章</span>
                <strong>{titles[index] || "填写对应的任务"}</strong>
              </li>
            ))}
          </ol>
        </section>
      </div>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        生成主线 <ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
