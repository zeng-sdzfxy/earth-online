import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  Target,
  TrendingUp,
} from "lucide-react";
import { type Dashboard } from "../shared.ts";

export function Report({
  data,
  period,
  onCreate,
}: {
  data: Dashboard;
  period: number;
  onCreate: () => void;
}) {
  const days = data.activity.slice(-period),
    count = days.reduce((sum, d) => sum + d.count, 0),
    exp = days.reduce((sum, d) => sum + d.exp, 0),
    active = days.filter((d) => d.count > 0).length;
  const best = [...data.attributes].sort((a, b) => b.practice - a.practice)[0];
  const assessed = data.attributes.filter((a) => a.score !== null);
  return (
    <>
      <div className="report-summary">
        <div>
          <span className="eyebrow">
            {days[0].date} — {data.today}
          </span>
          <h2>{count ? "行动留下了痕迹。" : "给这段时间，一个新的开始。"}</h2>
          <p>
            {count
              ? `这段时间，你在 ${active} 天里完成了 ${count} 次任务。每一次投入，都在为未来积累。`
              : "还没有完成记录。选一件足够小的事情，从今天开始。"}
          </p>
        </div>
        <BookOpen size={48} />
      </div>
      <div className="report-stats">
        <div>
          <span>完成任务</span>
          <strong>
            {count}
            <small> 次</small>
          </strong>
        </div>
        <div>
          <span>净增长经验</span>
          <strong>
            {exp}
            <small> EXP</small>
          </strong>
        </div>
        <div>
          <span>行动天数</span>
          <strong>
            {active}
            <small> / {period} 天</small>
          </strong>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>行动分布</h2>
          <span className="muted small-text">每日完成任务数</span>
        </div>
        <div className="bar-chart">
          {days.map((d) => (
            <div className="bar-column" key={d.date}>
              <span>{d.count || ""}</span>
              <div className="bar-track">
                <div
                  style={{
                    height: `${Math.max(2, (d.count / Math.max(1, ...days.map((day) => day.count))) * 100)}%`,
                  }}
                />
              </div>
              <small>{d.date.slice(5)}</small>
            </div>
          ))}
        </div>
      </section>
      <div className="report-notes">
        <article className="panel">
          <span className="stat-icon mint">
            <TrendingUp />
          </span>
          <h3>你的积累</h3>
          <p>
            {best.practice
              ? `截至目前，${best.name}累计练习经验最多：${best.practice} EXP。可以通过作品或测验验证这些投入的实际效果。`
              : "完成任务后，这里会展示你积累最多的成长方向。"}
          </p>
        </article>
        <article className="panel">
          <span className="stat-icon blue">
            <Target />
          </span>
          <h3>下一小步</h3>
          <p>
            {count
              ? "回看完成的任务：哪一项最接近主线目标？下一周期可以优先安排同类行动。"
              : "先设定一个 15 分钟内能完成的任务。小到可以开始，比大到难以行动更有帮助。"}
          </p>
          <button className="text-button" onClick={onCreate}>
            安排一个行动 <ArrowRight size={14} />
          </button>
        </article>
      </div>
      <div className="info-note">
        <CircleHelp size={17} />
        <span>
          当前有 {assessed.length}{" "}
          项能力自评。能力变化请在成长档案查看相邻自评记录；本报告不把练习次数换算成能力增长。
        </span>
      </div>
    </>
  );
}
