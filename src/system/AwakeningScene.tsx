import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Awakening } from "./contracts.ts";
import { TALENT_RULES, talentGrade, talentEffect } from "./talent.ts";
import { ATTRIBUTES } from "../shared.ts";
export default function AwakeningScene({
  talent,
  error,
  onClose,
}: {
  talent: Awakening | null;
  error: string;
  onClose: () => void;
}) {
  const [charged, setCharged] = useState(false),
    [phase, setPhase] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const grade = talent ? talentGrade(talent) : null,
    rule = grade ? TALENT_RULES[grade] : null;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = [
      setTimeout(() => setPhase(1), reduced ? 0 : 1000),
      setTimeout(() => setPhase(2), reduced ? 0 : 2400),
      setTimeout(() => setCharged(true), reduced ? 0 : 4400),
    ];
    return () => {
      timers.forEach(clearTimeout);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  const revealed = charged && !!talent;
  return (
    <div
      className={`awakening-scene ${revealed ? "is-revealed" : ""} phase-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="awakening-title"
      tabIndex={-1}
      ref={root}
      style={
        {
          "--grade-color": revealed ? (rule?.color ?? "#8bddec") : "#8bddec",
        } as CSSProperties
      }
      onKeyDown={(e) => {
        if (e.key === "Escape" && (talent || error)) onClose();
        if (e.key === "Tab") {
          const nodes = root.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          );
          if (nodes?.length) {
            e.preventDefault();
            const current = Array.from(nodes).indexOf(
              document.activeElement as HTMLButtonElement,
            );
            nodes[
              (current + (e.shiftKey ? -1 : 1) + nodes.length) % nodes.length
            ].focus();
          }
        }
      }}
    >
      <div className="awakening-nebula" />
      <div className="awakening-grid" />
      <div className="awakening-top">
        <span>EARTH ONLINE / AWAKENING CHAMBER</span>
        <span>{revealed ? "RESULT SECURED" : "HOST SYNCHRONIZATION"}</span>
      </div>
      <div className="awakening-particles" aria-hidden="true">
        {Array.from({ length: 72 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--x": `${(i * 29) % 100}%`,
                "--y": `${(i * 37) % 100}%`,
                "--delay": `${(i % 9) * -0.4}s`,
                "--duration": `${3 + (i % 4)}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="awakening-core" aria-hidden="true">
        <div className="sigil-ring ring-outer" />
        <div className="sigil-ring ring-middle" />
        <div className="sigil-ring ring-inner" />
        <div className="sigil-star" />
        <div className="awakening-beam" />
        <span className="awakening-grade">
          {revealed ? (grade === "NONE" ? "∅" : grade) : "◇"}
        </span>
      </div>
      <div className="awakening-copy" aria-live="polite">
        <div className="eyebrow">
          {revealed
            ? rule?.label
            : phase === 0
              ? "01 / 连接宿主意识"
              : phase === 1
                ? "02 / 汇聚成长潜能"
                : "03 / 命运共鸣"}
        </div>
        <h2 id="awakening-title">
          {error
            ? "连接中断，觉醒尚未完成"
            : revealed
              ? grade === "NONE"
                ? "潜能尚未点亮"
                : talent?.name
              : phase === 0
                ? "扫描完成，觉醒序列启动"
                : phase === 1
                  ? "能量正在汇聚"
                  : "你的潜能，即将揭晓"}
        </h2>
        <p>
          {error ||
            (revealed
              ? talent?.description
              : "优势线索已锁定。等待系统保存本次结果。")}
        </p>
        {revealed && talent && grade && (
          <div className="awakening-result">
            <strong>
              {talentEffect(
                grade,
                ATTRIBUTES.find((a) => a.key === talent.attribute)?.name ??
                  "关联",
              )}
            </strong>
            <span>
              {grade === "NONE"
                ? "你可以通过后天觉醒挑战获得天赋。"
                : grade === "S"
                  ? "已达到最高 S 级；继续通过日常行动积累经验。"
                  : "完成晋升挑战可提升天赋等级，最高为 S。"}{" "}
              结果已保存，重看演出不会重新抽取。
            </span>
          </div>
        )}
        <div className="awakening-controls">
          {revealed || error ? (
            <button className="primary" onClick={onClose}>
              {error ? "返回并重试" : "收下结果，继续成长"}
            </button>
          ) : (
            <button
              className="secondary"
              disabled={!talent}
              onClick={() => setCharged(true)}
            >
              {talent ? "跳过动画，查看结果" : "正在等待系统结果…"}
            </button>
          )}
        </div>
      </div>
      <div className="awakening-bottom">
        <span>无 50% · D 25% · C 14% · B 7% · A 3% · S 1%</span>
        <span>初始数值与觉醒稀有度独立</span>
      </div>
    </div>
  );
}
