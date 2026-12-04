import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  TALENT_CATALOG,
  TALENT_FAMILIES,
  type TalentAbility,
} from "../awakening-preview/catalog.ts";

const TrialVisual = lazy(() => import("../awakening-preview/TrialVisual.tsx"));

export default function AbilityCodex() {
  const [family, setFamily] = useState(TALENT_FAMILIES[0].id);
  const [ability, setAbility] = useState<TalentAbility | null>(null);
  const [done, setDone] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ability && !dialog.current?.open) dialog.current?.showModal();
  }, [ability]);
  return (
    <details className="panel profile-overview formal-codex">
      <summary>异能图鉴与试炼场 · 12 系 / 48 项</summary>
      <p>选择异能进入模拟试炼。个人觉醒与晋升记录可在系统成长查看。</p>
      <div aria-label="异能系别" role="group" className="codex-family">
        {TALENT_FAMILIES.map((item) => (
          <button
            type="button"
            className="secondary"
            key={item.id}
            aria-pressed={family === item.id}
            onClick={() => setFamily(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="codex-family">
        {TALENT_CATALOG.filter((item) => item.familyId === family).map(
          (item) => (
            <button
              type="button"
              className="secondary"
              key={item.id}
              onClick={() => {
                setDone(false);
                setAbility(item);
              }}
            >
              {item.name}
            </button>
          ),
        )}
      </div>
      {ability && (
        <dialog
          ref={dialog}
          className="trial formal-trial"
          aria-label="试炼场"
          onClose={() => setAbility(null)}
        >
          <button
            type="button"
            className="secondary"
            onClick={() => dialog.current?.close()}
          >
            关闭试炼场
          </button>
          <Suspense fallback={<p>正在载入试炼场…</p>}>
            <TrialVisual
              ability={ability}
              done={done}
              onCast={() => setDone(true)}
              onReset={() => setDone(false)}
            />
          </Suspense>
        </dialog>
      )}
    </details>
  );
}
