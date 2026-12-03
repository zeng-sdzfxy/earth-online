import { lazy, Suspense, type CSSProperties } from "react";
import { AudioLines, Crosshair, RotateCcw, ScanLine, Zap } from "lucide-react";
import type { TalentAbility } from "./catalog.ts";
import chamberArt from "./assets/trial-chamber.webp";
import "./trial-visual.css";

const AwakeningCinematic = lazy(() => import("./AwakeningCinematic.tsx"));

interface TrialVisualProps {
  ability: TalentAbility;
  done: boolean;
  onCast: () => void;
  onReset: () => void;
}

export default function TrialVisual({
  ability,
  done,
  onCast,
  onReset,
}: TrialVisualProps) {
  return (
    <div
      className="trial-visual"
      data-done={done}
      style={{ "--trial-accent": ability.color } as CSSProperties}
    >
      <img className="trial-chamber-art" src={chamberArt} alt="" />
      <header className="trial-visual-header">
        <div className="trial-visual-location">
          <Crosshair size={19} aria-hidden="true" />
          试炼场
          <span aria-hidden="true">/</span>
          {ability.family}
        </div>
        <h2>{ability.name}</h2>
      </header>

      <div className="trial-visual-body">
        <div className="trial-visual-scene" role="group" aria-label="试炼目标">
          <div className="trial-scene-frame" aria-hidden="true" />
          {done && (
            <div className="trial-visual-effect">
              <Suspense fallback={null}>
                <AwakeningCinematic
                  mode={ability.trial.mode}
                  grade="C"
                  color={ability.color}
                  phase="reveal"
                />
              </Suspense>
            </div>
          )}
          <div className="trial-lock" aria-hidden="true">
            <div className="trial-lock-ring" />
            {done ? (
              <span className="trial-lock-glyph">{ability.icon}</span>
            ) : (
              <Crosshair size={44} strokeWidth={0.9} />
            )}
          </div>
          <div className="trial-scene-meta">
            <ScanLine size={17} aria-hidden="true" />
            <span>模拟目标</span>
            <strong>{ability.trial.target}</strong>
          </div>
        </div>

        <aside className="trial-visual-details" aria-label="异能参数">
          <p>{ability.description}</p>
          <dl>
            <div>
              <dt>试招动作</dt>
              <dd>{ability.trial.action}</dd>
            </div>
            <div>
              <dt>施展限制</dt>
              <dd>{ability.limit}</dd>
            </div>
          </dl>
        </aside>
      </div>

      <footer className="trial-visual-console">
        <div className="trial-console-readout" role="status">
          <AudioLines size={20} aria-hidden="true" />
          <div>
            <strong>{done ? "试招完成" : "模拟舱已就绪"}</strong>
            {done && <span>{ability.trial.result}</span>}
          </div>
        </div>
        <div className="trial-console-actions">
          <button className="primary" onClick={onCast} disabled={done}>
            <Zap size={17} aria-hidden="true" /> 施展异能
          </button>
          {done && (
            <button className="quiet" onClick={onReset}>
              <RotateCcw size={16} aria-hidden="true" /> 再试一次
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
