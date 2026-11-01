import { Award } from "lucide-react";
import { Progress } from "../ui/components.tsx";
import { ActionStreak } from "../ui/ActionStreak.tsx";
import type { PageProps } from "./contracts.ts";

export function AchievementsPage({ data, sectionTitle, dateTime }: PageProps) {
  return (
    <>
      {sectionTitle(
        "每个突破，都值得被铭记。",
        "当前行动进度实时计算；已获荣誉永久保留，不额外发放经验或系统币。",
      )}
      <ActionStreak data={data} />
      {(["streak", "count"] as const).map((kind) => (
        <section
          className="achievement-section"
          key={kind}
          aria-label={kind === "streak" ? "连续行动荣誉" : "累计完成荣誉"}
        >
          <h2>{kind === "streak" ? "连续行动荣誉" : "累计完成荣誉"}</h2>
          <p>
            {kind === "streak"
              ? "任意一段连续行动达到条件即可解锁；断签或撤销后，荣誉仍然保留。"
              : "按当前有效任务完成次数累计，同一天可累计多次。"}
          </p>
          <div className="achievement-grid">
            {data.achievements
              .filter((a) => a.kind === kind)
              .map((a, i) => (
                <article
                  className={`panel achievement-card ${a.unlocked ? "unlocked" : ""}`}
                  key={a.key}
                >
                  <span className={`medal medal-${i}`}>
                    <Award size={44} />
                  </span>
                  <span className="eyebrow">
                    {a.unlocked ? "永久荣誉 · 已解锁" : "尚未解锁"}
                  </span>
                  <h2>{a.name}</h2>
                  <p>{a.description}</p>
                  <Progress
                    label={`${a.name}当前进度`}
                    value={(a.progress / a.target) * 100}
                  />
                  <small>
                    当前进度 {a.progress} / {a.target}{" "}
                    {kind === "streak" ? "天" : "次有效完成"}
                  </small>
                  <small>
                    {a.unlockedAt
                      ? `获得于 ${dateTime(a.unlockedAt)} · 永久保留`
                      : "达成条件后自动获得荣誉"}
                  </small>
                </article>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}
