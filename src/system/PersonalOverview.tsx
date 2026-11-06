import { readableAssessmentReason } from "./assessment-copy.ts";
import type { Dashboard } from "../shared.ts";
import type { SystemProfile } from "./contracts.ts";
import { ArrowRight, Coins, Sparkles, Crown, Award } from "lucide-react";
export function PersonalOverview({
  data,
  profile,
  section = "all",
}: {
  data: Dashboard;
  profile: SystemProfile | null;
  section?: "all" | "identity" | "abilities";
}) {
  const coreKeys = [
    "learning",
    "professional",
    "math",
    "execution",
    "fitness",
    "social",
    "emotional",
    "decision",
    "finance",
  ];
  const coreAttributes = coreKeys.flatMap((key) =>
    data.attributes.filter((a) => a.key === key),
  );
  const honors = data.achievements.filter((a) => a.unlocked);
  const title =
    honors.filter((a) => a.kind === "count").at(-1)?.name ?? "初醒者";
  const progress = Math.min(
    100,
    (data.stats.levelExp / data.stats.nextLevelExp) * 100,
  );
  return (
    <>
      {section !== "abilities" && (
        <section className="commander-profile" aria-label="个人档案">
          <header className="commander-identity">
            <div className="commander-avatar" aria-hidden="true">
              {data.user.nickname.slice(0, 1)}
            </div>
            <div className="commander-name">
              <div className="eyebrow">指挥中心 · 个人档案</div>
              <h1>{data.user.nickname}</h1>
              <span className="commander-title">
                <Crown size={14} />
                {title}
              </span>
            </div>
            <div className="summary-level">
              <span>成长等级</span>
              <strong>LV.{data.stats.level}</strong>
              <div
                className="progress"
                role="progressbar"
                aria-label="等级经验"
                aria-valuenow={data.stats.levelExp}
                aria-valuemin={0}
                aria-valuemax={data.stats.nextLevelExp}
              >
                <span style={{ width: `${progress}%` }} />
              </div>
              <small>
                {data.stats.levelExp} / {data.stats.nextLevelExp} EXP
              </small>
            </div>
          </header>
          <section
            className="personal-honors commander-metrics"
            aria-label="个人荣誉与天赋"
          >
            <div className="commander-metric summary-balance">
              <span className="metric-label">
                <Coins size={18} />
                系统币余额
              </span>
              <strong>{data.stats.coins}</strong>
              <a href="#rewards">
                奖励商店 <ArrowRight size={13} />
              </a>
            </div>
            <div className="commander-metric">
              <span className="metric-label">
                <Crown size={18} />
                个人称号
              </span>
              <strong>{title}</strong>
              <a href="#achievements">
                称号与荣誉 <ArrowRight size={13} />
              </a>
            </div>
            <div className="commander-metric">
              <span className="metric-label">
                <Sparkles size={18} />
                觉醒天赋
              </span>
              <strong>{profile?.talent?.name ?? "尚未觉醒"}</strong>
              <a href="#system">
                查看成长引导 <ArrowRight size={13} />
              </a>
            </div>
            <div className="commander-metric">
              <span className="metric-label">
                <Award size={18} />
                已获成就 <b>{honors.length}</b>
              </span>
              <strong className="commander-achievements">
                {honors.length
                  ? honors.map((a) => <span key={a.key}>{a.name}</span>)
                  : "尚未获得"}
              </strong>
              <a href="#achievements">
                全部成就 <ArrowRight size={13} />
              </a>
            </div>
          </section>
          <div className="commander-route">
            <div>
              <span>当前主线</span>
              <strong>
                {data.goals.find((g) => g.status === "active")?.title ??
                  "从真实的自己开始，确定一个成长方向。"}
              </strong>
            </div>
            <a
              className="secondary"
              href={profile?.routeStatus === "approved" ? "#goals" : "#system"}
            >
              {profile?.routeStatus === "approved"
                ? "查看人生主线"
                : "填写初始调查"}
              <ArrowRight size={15} />
            </a>
          </div>
        </section>
      )}
      {section !== "identity" && (
        <section className="panel basic-attributes" aria-label="个人基础数值">
          <div className="panel-heading">
            <div>
              <h2>我的基础能力</h2>
              <p>九项核心能力 · 初始评估、当前能力和练习经验分别保留。</p>
            </div>
            <a className="text-button" href="#growth">
              查看完整档案 →
            </a>
          </div>
          <div className="basic-attribute-grid">
            {coreAttributes.map((a) => {
              const subitems = data.attributes.filter(
                (item) =>
                  (a.key === "learning" && item.key === "language") ||
                  (a.key === "emotional" && item.key === "mindset"),
              );
              const initial =
                a.builtin === false
                  ? undefined
                  : profile?.assessment?.attributes[a.key];
              return (
                <article
                  className={`basic-attribute ${a.active === false ? "inactive" : ""}`}
                  key={a.key}
                  data-attribute={a.key}
                >
                  <h3>
                    {a.name}
                    {a.active === false ? "（停用）" : ""}
                  </h3>
                  <div className="current-score">
                    <span>当前能力</span>
                    <strong>{a.score ?? "未评估"}</strong>
                    <small>{a.score !== null ? (a.unit ?? "分") : ""}</small>
                  </div>
                  <div className="attribute-baseline">
                    <span>
                      初始评估<strong>{initial?.score ?? "未评估"}</strong>
                    </span>
                    <span>
                      练习经验<strong>{a.practice} EXP</strong>
                    </span>
                  </div>
                  <details>
                    <summary>
                      {subitems.length
                        ? `评分依据与${subitems[0].name}`
                        : "评分来源与依据"}
                    </summary>
                    <p>
                      {readableAssessmentReason(
                        initial?.reason ?? "尚无初始调查评估记录。",
                      )}
                    </p>
                    <p>
                      当前记录：{a.method ?? "当前定义方法"}
                      {a.assessedAt
                        ? ` · ${new Date(a.assessedAt).toLocaleString("zh-CN", { timeZone: data.user.timezone })}`
                        : " · 尚未记录"}
                      。{a.description ?? ""}
                    </p>
                    {subitems.map((item) => (
                      <div
                        className="attribute-subitem"
                        key={item.key}
                        data-subattribute={item.key}
                      >
                        <h4>{item.name}</h4>
                        <p>
                          当前能力：{item.score ?? "未评估"}
                          {item.score !== null ? ` ${item.unit ?? "分"}` : ""} ·
                          初始评估：
                          {profile?.assessment?.attributes[item.key]?.score ??
                            "未评估"}{" "}
                          · 练习经验：{item.practice} EXP
                        </p>
                        <p>
                          {readableAssessmentReason(
                            profile?.assessment?.attributes[item.key]?.reason ??
                              "尚无初始调查评估记录。",
                          )}
                        </p>
                        <p>
                          记录方法：{item.method ?? "当前定义方法"}
                          ；子项独立记录，不与主项平均或累加。
                        </p>
                      </div>
                    ))}
                    <p>练习经验不自动换算为真实能力分；不同方法不直接比较。</p>
                  </details>
                </article>
              );
            })}
          </div>
          <p className="basic-disclaimer">
            没有评分不代表能力为零。问答评估与本人自评都是估计，初始调查不会因完成任务而改写。
          </p>
        </section>
      )}
    </>
  );
}
