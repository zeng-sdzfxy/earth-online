import { useRef, useState, type ReactNode } from "react";
import "./task-row.css";

export function TaskRow({
  title,
  completed,
  meta,
  exp,
  coins,
  disabled,
  onToggle,
  children,
}: {
  title: string;
  completed: boolean;
  meta?: ReactNode;
  exp: number;
  coins: number;
  disabled?: boolean;
  onToggle: () => Promise<unknown>;
  children?: ReactNode;
}) {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    if (lock.current || disabled) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await onToggle();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <article
      className={`compact-task ${completed ? "is-complete" : ""}`}
      aria-busy={pending}
    >
      <div className="compact-task-line">
        <input
          className="compact-task-check"
          type="checkbox"
          checked={completed}
          disabled={disabled || pending}
          aria-label={`${completed ? "撤销" : "完成"}：${title}`}
          onChange={() => void toggle()}
        />
        <div className="compact-task-text">
          <strong>{title}</strong>
          <span>
            {meta}
            {meta ? " · " : ""}
            {completed ? "已完成" : "未完成"}
          </span>
        </div>
        <div className="compact-task-reward">
          <span>{exp} EXP</span>
          <small>{coins} 币</small>
        </div>
        {pending && (
          <span className="compact-task-pending" role="status">
            处理中
          </span>
        )}
      </div>
      {children && (
        <details className="compact-task-details">
          <summary>
            详情<span className="sr-only">：{title}</span>
          </summary>
          <div>{children}</div>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
