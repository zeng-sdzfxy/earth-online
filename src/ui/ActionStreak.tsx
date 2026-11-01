import type { Dashboard } from "../shared.ts";
import { Progress } from "./components.tsx";

export function ActionStreak({
  data,
  compact = false,
}: {
  data: Dashboard;
  compact?: boolean;
}) {
  const { streak, longestStreak, todayCompleted, lastActionDate } = data.stats;
  const status =
    todayCompleted > 0
      ? "今天已行动，继续积累。"
      : streak > 0
        ? "今天尚未行动，完成一个任务即可续上。"
        : lastActionDate
          ? "连续已中断，今天完成一个任务重新开始。"
          : "还没有行动日，从完成第一个任务开始。";
  return (
    <section
      className={`action-streak ${compact ? "compact" : "panel"}`}
      aria-label="连续行动"
    >
      <div className="streak-heading">
        <h2>连续行动</h2>
        <span>
          {data.today} · {data.user.timezone}
        </span>
      </div>
      <div className="streak-numbers">
        <span>
          当前连续 <strong>{streak}</strong> 天
        </span>
        <span>
          历史最长 <strong>{longestStreak}</strong> 天
        </span>
      </div>
      <p className="streak-status">{status}</p>
      <div className="streak-targets">
        {[7, 30].map((target) => (
          <div key={target}>
            <span>
              {target} 天目标 · 当前 {Math.min(streak, target)} / {target} 天
            </span>
            <Progress
              label={`连续 ${target} 天当前进度`}
              value={Math.min(100, (streak / target) * 100)}
            />
          </div>
        ))}
      </div>
      {!compact && (
        <details>
          <summary>行动日与永久荣誉如何计算？</summary>
          <p>
            每天至少完成一个任务计为行动日，同日完成多个任务只计一天。今天尚未行动时，当前连续保留截至昨天的天数；昨天也未行动则归零。跨月、跨年照常衔接。
          </p>
          <p>
            按账号时区确定今天，历史沿用完成时记录的当地日期，包含已归档任务。撤销后按剩余有效记录重算当前与历史最长；未来日期不计入。已经获得的荣誉永久保留，与当前进度分开，不额外发放经验或系统币。
          </p>
          <p>
            已有有效历史在服务启动时识别，荣誉日期为识别时间；已撤销且无荣誉记录的旧连续过程无法追溯。
          </p>
        </details>
      )}
      <a href={compact ? "#achievements" : "#tasks"}>
        {compact ? "查看成就与永久荣誉" : "前往任务日志"} →
      </a>
    </section>
  );
}
