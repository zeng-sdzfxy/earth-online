import type { Dashboard } from "../shared.ts";
import type { SystemProfile } from "./contracts.ts";
import { ArrowRight, Coins, Sparkles } from "lucide-react";
export function PersonalOverview({
  data,
  profile,
}: {
  data: Dashboard;
  profile: SystemProfile | null;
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
      <section className="personal-welcome">
        <div>
          <div className="eyebrow">我的成长空间</div>
          <h1>{data.user.nickname}，今天也向前一点。</h1>
          <p>先看自己的状态，再挑一件想做的事。</p>
        </div>
        <a className="primary" href="#tasks">
          查看任务 <ArrowRight size={17} />
        </a>
      </section>
      {!profile?.assessment && (
        <section className="panel onboarding-callout">
          <Sparkles />
          <div>
            <h2>从真实的自己开始</h2>
            <p>
              基础能力尚未完成初始调查。按实际情况填写，生成的估计仍需要实践与复测验证。
            </p>
          </div>
          <a className="primary" href="#system">
            填写初始调查
          </a>
        </section>
      )}
      <section className="personal-summary" aria-label="个人成长概况">
        <div className="summary-direction">
          <div className="eyebrow">我的成长方向</div>
          <h2>
            {data.goals.find((g) => g.status === "active")?.title ??
              "给自己的成长，找一个方向。"}
          </h2>
          <p>
            {profile?.talent?.name
              ? `觉醒天赋 · ${profile.talent.name}`
              : "天赋待觉醒 · 按照自己的节奏开始"}
          </p>
          <a href={profile?.routeStatus === "approved" ? "#goals" : "#system"}>
            {profile?.routeStatus === "approved"
              ? "查看人生主线"
              : "继续初始化与觉醒"}{" "}
            →
          </a>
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
        <div className="summary-balance">
          <Coins size={22} />
          <strong>{data.stats.coins}</strong>
          <span>可用系统币</span>
          <a href="#rewards">去奖励商店 →</a>
        </div>
      </section>
      <section className="panel personal-honors" aria-label="个人荣誉与天赋">
        <div>
          <span>个人称号</span>
          <strong>{title}</strong>
        </div>
        <div>
          <span>觉醒天赋</span>
          <strong>{profile?.talent?.name ?? "尚未觉醒"}</strong>
        </div>
        <div>
          <span>已获成就</span>
          <strong>
            {honors.length ? honors.map((a) => a.name).join("、") : "尚未获得"}
          </strong>
          <a href="#achievements">查看成就 →</a>
        </div>
      </section>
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
                  <p>{initial?.reason ?? "尚无初始调查评估记录。"}</p>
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
                        {profile?.assessment?.attributes[item.key]?.reason ??
                          "尚无初始调查评估记录。"}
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
    </>
  );
}
