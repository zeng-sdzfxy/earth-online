import { readableAssessmentReason } from "./assessment-copy.ts";
import { lazy, Suspense, useMemo, useState } from "react";
import { Award, Coins, Sparkles } from "lucide-react";
import type { Dashboard } from "../shared.ts";
import type { InitialAssessment, SystemProfile } from "./contracts.ts";
import { ActionStreak } from "../ui/ActionStreak.tsx";
import { coreTalents, hostVerdict } from "./host-panel.ts";
const Hologram = lazy(() => import("./Hologram.tsx"));

export function HostOverview({
  data,
  assessment,
  profile,
}: {
  data: Dashboard;
  assessment: InitialAssessment;
  profile: SystemProfile;
}) {
  const talents = useMemo(
    () => coreTalents(assessment.attributes),
    [assessment],
  );
  const verdict = hostVerdict(talents);
  const [selected, setSelected] = useState("learning");
  const [pulse, setPulse] = useState(0);
  const current = talents.find((t) => t.key === selected)!;
  const honors = data.features.achievements.unlocked
    ? data.achievements.filter((a) => a.unlocked)
    : [];
  const title =
    honors.filter((a) => a.kind === "count").at(-1)?.name ?? "初醒者";
  return (
    <div className="host-overview host-overview-v2">
      <section className="panel host-model">
        <div className="panel-heading">
          <h2>
            <Sparkles size={18} />
            生命本源扫描舱
          </h2>
          <span className="tag">HOST / ONLINE</span>
        </div>
        <Suspense
          fallback={<div className="human-loading">正在构建全息投影…</div>}
        >
          <Hologram
            region={current.region}
            pulseKey={pulse}
            weakHead={
              (talents.find((t) => t.key === "math")?.score ?? 100) < 60
            }
            strongChest={
              (talents.find((t) => t.key === "emotional")?.score ?? 0) >= 80
            }
            strongLimbs={talents.some(
              (t) => t.region === "limbs" && (t.score ?? 0) >= 80,
            )}
          />
        </Suspense>
        <div className="host-level">
          <span>
            LV.{data.stats.level} · {data.stats.levelExp} /{" "}
            {data.stats.nextLevelExp} EXP
          </span>
          <div
            className="progress"
            role="progressbar"
            aria-label="等级经验"
            aria-valuenow={data.stats.levelExp}
            aria-valuemin={0}
            aria-valuemax={data.stats.nextLevelExp}
          >
            <span
              style={{
                width: `${Math.min(100, (data.stats.levelExp / data.stats.nextLevelExp) * 100)}%`,
              }}
            />
          </div>
          <small>【系统提示】完成历练获取经验，进阶后逐步解锁模块。</small>
        </div>
      </section>
      <section className="panel host-attributes">
        <div className="host-identity">
          <span className="eyebrow">【叮！宿主档案已连接】</span>
          <div className="identity-line">
            <h2>{data.user.nickname}</h2>
            <span className="host-rank">Lv.{data.stats.level}</span>
          </div>
          <div className="host-honors">
            <span>
              <Award size={14} />
              个人称号 · {title}
              {honors.length ? "" : "（基础称号）"}
            </span>
            <span>
              <Coins size={14} />
              <strong>{data.stats.coins}</strong> 系统币
            </span>
          </div>
          <div className="host-talents">
            <span>觉醒天赋 · {profile.talent?.name ?? "待觉醒"}</span>
            <a href="#achievements">
              {data.features.achievements.unlocked
                ? `已获成就 ${honors.length} · 查看荣誉`
                : `成就殿堂 · Lv.${data.features.achievements.requiredLevel} 解锁`}
            </a>
          </div>
        </div>
        <ActionStreak data={data} compact />
        <div className="panel-heading">
          <h2>【基础天赋面板】</h2>
          <span className="tag">九项核心 / 初始评估</span>
        </div>
        <div className="attribute-score-grid">
          {talents.map((t) => (
            <button
              key={t.key}
              className={`${selected === t.key ? "selected" : ""} talent-${t.tone}`}
              aria-pressed={selected === t.key}
              onClick={() => {
                setSelected(t.key);
                setPulse((p) => p + 1);
              }}
            >
              <span>{t.name}</span>
              <strong>{t.score ?? "—"}</strong>
              <div className="progress">
                <span style={{ width: `${t.score ?? 0}%` }} />
              </div>
              <small>{t.comment}</small>
            </button>
          ))}
        </div>
        <div className="score-explanation">
          <strong>{current.name} · 评估依据</strong>
          <p>{readableAssessmentReason(current.reason)}</p>
        </div>
        <div className="host-verdict">
          <span>
            【综合评定】<b>{verdict.grade}</b>
          </span>
          <p>{verdict.comment}</p>
        </div>
        <p className="assessment-disclaimer">
          {readableAssessmentReason(assessment.summary)} ·
          问答初始估计，需实践与复测验证。练习经验、真实能力与觉醒天赋分别记录。
        </p>
      </section>
    </div>
  );
}
