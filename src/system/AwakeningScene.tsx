import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Awakening } from "./contracts.ts";
import { TALENT_RULES, talentGrade, talentEffect } from "./talent.ts";
import { ATTRIBUTES } from "../shared.ts";
import AwakeningVFX from "./AwakeningVFX.tsx";
import {
  loadSoundPreference,
  saveSoundPreference,
  type AwakeningAudio,
} from "./awakening-audio.ts";
export default function AwakeningScene({
  talent,
  error,
  onClose,
  audio,
}: {
  talent: Awakening | null;
  error: string;
  onClose: () => void;
  audio: AwakeningAudio | null;
}) {
  const [charged, setCharged] = useState(false),
    [phase, setPhase] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useState(loadSoundPreference);
  const grade = talent ? talentGrade(talent) : null,
    rule = grade ? TALENT_RULES[grade] : null;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = [
      setTimeout(() => setPhase(1), reduced ? 0 : 1600),
      setTimeout(() => setPhase(2), reduced ? 0 : 3600),
      setTimeout(() => setPhase(3), reduced ? 0 : 5700),
      setTimeout(() => setCharged(true), reduced ? 0 : 7600),
    ];
    return () => {
      timers.forEach(clearTimeout);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  const revealed = charged && !!talent && !error;
  const lastCue = useRef("");
  useEffect(() => {
    const cue = error
      ? "failure"
      : revealed
        ? (grade ?? "NONE")
        : phase === 0
          ? "start"
          : phase === 1
            ? "gather"
            : phase === 2
              ? "surge"
              : "suspend";
    if (lastCue.current !== cue) {
      lastCue.current = cue;
      audio?.cue(cue);
    }
  }, [audio, phase, revealed, grade, error]);
  const updateSound = (next: typeof sound) => {
    setSound(next);
    saveSoundPreference(next);
    audio?.setMuted(next.muted);
    audio?.setVolume(next.volume);
  };
  return (
    <div
      className={`awakening-scene ritual-grade-${grade ?? "pending"} ${revealed ? "is-revealed" : ""} phase-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="awakening-title"
      tabIndex={-1}
      ref={root}
      style={
        {
          "--grade-color": rule?.color ?? "#8bddec",
        } as CSSProperties
      }
      onKeyDown={(e) => {
        if (e.key === "Escape" && (talent || error)) onClose();
        if (e.key === "Tab") {
          const nodes = root.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled)",
          );
          if (nodes?.length) {
            e.preventDefault();
            const current = Array.from(nodes).indexOf(
              document.activeElement as HTMLElement,
            );
            const next =
              current < 0
                ? e.shiftKey
                  ? nodes.length - 1
                  : 0
                : (current + (e.shiftKey ? -1 : 1) + nodes.length) %
                  nodes.length;
            nodes[next].focus();
          }
        }
      }}
    >
      <AwakeningVFX
        color={rule?.color ?? "#8bddec"}
        phase={phase}
        revealed={revealed}
      />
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
        <div className="ritual-skybeam" />
        <div className="ritual-floor" />
        <svg className="ritual-constellation" viewBox="0 0 400 400">
          <path d="M200 15L360 110L360 290L200 385L40 290L40 110Z M200 15L360 290L40 290Z M40 110L360 110L200 385Z" />
          {Array.from({ length: 12 }, (_, i) => (
            <circle
              key={i}
              cx={200 + Math.cos((i * Math.PI) / 6) * 175}
              cy={200 + Math.sin((i * Math.PI) / 6) * 175}
              r={i % 2 ? 3 : 5}
            />
          ))}
        </svg>
        <div className="ritual-runes">
          {["◇", "⟡", "✦", "△", "⌁", "⊙"].map((symbol, i) => (
            <span
              key={i}
              style={{ "--rune-angle": `${i * 60}deg` } as CSSProperties}
            >
              {symbol}
            </span>
          ))}
        </div>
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
              ? "01 / 意识入阵"
              : phase === 1
                ? "02 / 灵光汇聚"
                : phase === 2
                  ? "03 / 天赋共鸣"
                  : "04 / 命运印记"}
        </div>
        <h2 id="awakening-title">
          {error
            ? "连接中断，觉醒尚未完成"
            : revealed
              ? grade === "NONE"
                ? "潜能尚未点亮"
                : talent?.name
              : phase === 0
                ? "宿主，觉醒仪式已开启"
                : phase === 1
                  ? "万千灵光，正在向你汇聚"
                  : phase === 2
                    ? "星阵共鸣，潜能正在苏醒"
                    : "命运印记，即将凝结"}
        </h2>
        <p>
          {error ||
            (revealed
              ? talent?.description
              : "放缓呼吸。我会守着这道星阵，陪你等到光芒给出答案。")}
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
      <div className="awakening-sound">
        <button
          className="subtle-button"
          aria-pressed={!sound.muted}
          onClick={() => updateSound({ ...sound, muted: !sound.muted })}
        >
          {audio
            ? sound.muted
              ? "开启觉醒音效"
              : "静音觉醒音效"
            : "当前浏览器音效不可用"}
        </button>
        <label>
          音量
          <input
            aria-label="觉醒音量"
            type="range"
            min={0}
            max={100}
            value={Math.round(sound.volume * 100)}
            onChange={(e) =>
              updateSound({ ...sound, volume: Number(e.target.value) / 100 })
            }
          />
        </label>
      </div>
      <div className="awakening-bottom">
        <span>无 50% · D 25% · C 14% · B 7% · A 3% · S 1%</span>
        <span>初始数值与觉醒稀有度独立</span>
      </div>
    </div>
  );
}
