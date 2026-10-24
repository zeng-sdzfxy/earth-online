import { Compass, Globe2, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { type Dashboard } from "../shared.ts";

export function Brand() {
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
export function Planet({ small = false }: { small?: boolean }) {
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
export function Progress({ value, label }: { value: number; label?: string }) {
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
export function Empty({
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
export function Modal({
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
export function Radar({ data }: { data: Dashboard["attributes"] }) {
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
