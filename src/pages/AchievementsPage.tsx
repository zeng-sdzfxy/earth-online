import { Award } from "lucide-react";

import { Progress } from "../ui/components.tsx";
import type { PageProps } from "./contracts.ts";
export function AchievementsPage({
  data,
  stats,
  user,
  busy,
  sectionTitle,
  dateTime,
  mutate,
  openAssessment,
  setModal,
  period,
  setPeriod,
  navigate,
  logout,
}: PageProps) {
  return (
    <>
      {sectionTitle(
        "每个突破，都值得被铭记。",
        "成就在完成任务时自动解锁；历史荣誉保留，不附加可重复刷取的奖励。",
      )}
      <div className="achievement-grid">
        {data.achievements.map((a, i) => (
          <article
            className={`panel achievement-card ${a.unlocked ? "unlocked" : ""}`}
            key={a.key}
          >
            <span className={`medal medal-${i}`}>
              <Award size={44} />
            </span>
            <span className="eyebrow">
              {a.unlocked ? "ACHIEVEMENT UNLOCKED" : "等待你的故事"}
            </span>
            <h2>{a.name}</h2>
            <p>{a.description}</p>
            <Progress
              value={a.unlocked ? 100 : (a.progress / a.target) * 100}
            />
            <small>
              {a.unlockedAt
                ? `获得于 ${dateTime(a.unlockedAt)}`
                : `${a.progress} / ${a.target} 次有效完成`}
            </small>
          </article>
        ))}
      </div>
    </>
  );
}
