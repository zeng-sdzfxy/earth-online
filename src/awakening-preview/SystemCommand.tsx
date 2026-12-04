import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Crosshair,
  Focus,
  Layers3,
  Sparkles,
  UserRound,
} from "lucide-react";
import { TitleBadge } from "./TitleBadge.tsx";
import "./system-command.css";

export type SystemDestination =
  "chapters" | "tasks" | "archive" | "trial" | "visual" | "dialogue" | "tools";

const destinations = [
  { id: "tasks", label: "行动任务", icon: Crosshair },
  { id: "dialogue", label: "系统通讯", icon: AudioLines },
  { id: "archive", label: "个人档案", icon: UserRound },
  { id: "trial", label: "异能试炼", icon: Sparkles },
  { id: "tools", label: "全部功能", icon: Layers3 },
  { id: "visual", label: "画面直达", icon: Focus },
] as const;

export default function SystemCommand({
  chapter,
  level,
  ability,
  titles,
  onNavigate,
}: {
  chapter: { title: string; description: string } | undefined;
  level: number;
  ability: string | null;
  titles: { id: string; name: string; effect: string }[];
  onNavigate: (destination: SystemDestination) => void;
}) {
  return (
    <section className="system-command">
      <header className="system-command-hero">
        <div className="eyebrow">
          <Focus size={15} /> 地球 Online
        </div>
        <h2>系统面板</h2>
        <div className="system-command-status">
          <span>Lv.{String(level).padStart(2, "0")}</span>
          <span>{ability ?? "等待异能觉醒"}</span>
        </div>
      </header>
      <div className="system-command-body">
        <article className="system-command-chapter">
          <BookOpen size={20} />
          <div>
            <small>当前主线</small>
            <h3>{chapter?.title ?? "主线已通关"}</h3>
            <p>{chapter?.description ?? "可从选集回看通关报告。"}</p>
          </div>
          <button className="primary" onClick={() => onNavigate("chapters")}>
            打开章节选集 <ArrowRight size={16} />
          </button>
        </article>
        <nav
          className="system-command-destinations"
          aria-label="系统面板快捷入口"
        >
          {destinations.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => onNavigate(id)}>
              <Icon size={20} />
              <span>{label}</span>
              <ArrowRight size={14} />
            </button>
          ))}
        </nav>
        {titles.length > 0 && (
          <section className="system-command-titles" aria-label="已佩戴称号">
            <h3>已佩戴称号</h3>
            {titles.map((title) => (
              <div key={title.id}>
                <TitleBadge id={title.id} size={32} />
                <div>
                  <strong>{title.name}</strong>
                  <small>{title.effect}</small>
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </section>
  );
}
