import { TaskRow } from "../ui/TaskRow.tsx";
import { lazy, Suspense, useEffect, useState } from "react";
import rainCity from "../awakening-preview/assets/rain-city.webp";
import { ProfileAvatar, useProfile } from "./session.tsx";
import type { Dashboard } from "../shared.ts";
import type { SystemProfile } from "../system/contracts.ts";
import { readableAssessmentReason } from "../system/assessment-copy.ts";
import { api } from "../api.ts";
import {
  customArtKey,
  type LifeChaptersState,
} from "../system/life-chapter-contracts.ts";
import { storyArtwork } from "../awakening-preview/chapter-art.ts";
const HomeCinematic = lazy(
  () => import("../awakening-preview/HomeCinematic.tsx"),
);
export default function CharacterHome({
  data,
  profile,
  busy,
  onTask,
}: {
  data: Dashboard;
  profile: SystemProfile | null;
  busy: boolean;
  onTask: (id: string, done: boolean) => Promise<unknown>;
}) {
  const { profile: personal } = useProfile();
  const [story, setStory] = useState<LifeChaptersState | null>(null);
  useEffect(() => {
    let active = true;
    void api<LifeChaptersState>("/life-chapters")
      .then((value) => {
        if (active) setStory(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [data.user.id]);
  const line = story?.lines.find((item) =>
    item.chapters.some((chapter) => chapter.status === "current"),
  );
  const current = line?.chapters.find(
    (chapter) => chapter.status === "current",
  );
  const honors = data.achievements.filter((a) => a.unlocked),
    goal = data.goals.find((g) => g.status === "active");
  const keys = [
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
  return (
    <div className="character-home">
      <section className="character-banner">
        <Suspense fallback={null}>
          <HomeCinematic
            art={
              line && current
                ? storyArtwork(customArtKey(line.title, current.task))
                : rainCity
            }
            variant={current ? "dawn" : "city"}
          />
        </Suspense>
        <ProfileAvatar nickname={data.user.nickname} className="large" />
        <div className="character-identity">
          <span className="profile-kicker">天命 · 个人成长档案</span>
          <h1>{personal?.nickname ?? data.user.nickname}</h1>
          <div className="character-badges">
            <span>
              {honors.filter((a) => a.kind === "count").at(-1)?.name ??
                "初醒者"}
            </span>
            <span>{profile?.talent?.name ?? "尚未觉醒"}</span>
          </div>
          <a href="#profile">查看个人主页 →</a>
          {current && (
            <p className="current-life-chapter">
              <strong>{current.title}</strong> · {current.task}{" "}
              <a href="#goals">查看当前章节 →</a>
            </p>
          )}
        </div>
        <div className="character-level">
          <strong>LV.{data.stats.level}</strong>
          <div
            className="progress"
            role="progressbar"
            aria-label="等级经验"
            aria-valuemin={0}
            aria-valuemax={data.stats.nextLevelExp}
            aria-valuenow={data.stats.levelExp}
          >
            <span
              style={{
                width: `${Math.min(100, (data.stats.levelExp / data.stats.nextLevelExp) * 100)}%`,
              }}
            />
          </div>
          <span>
            {data.stats.levelExp} / {data.stats.nextLevelExp} EXP
          </span>
        </div>
      </section>
      <div className="character-columns">
        <div className="character-main">
          <section className="panel character-abilities">
            <header>
              <div>
                <span className="profile-kicker">能力总览</span>
                <h2>九维成长</h2>
              </div>
              <a href="#growth">完整档案 →</a>
            </header>
            <div className="character-ability-grid">
              {keys
                .flatMap((key) => data.attributes.filter((a) => a.key === key))
                .map((a) => (
                  <details className="character-ability" key={a.key}>
                    <summary>
                      <span>{a.name}</span>
                      <strong>{a.score ?? "—"}</strong>
                      <small>{a.score === null ? "未评估" : "当前能力"}</small>
                    </summary>
                    <div>
                      <p>
                        初始参考：
                        {profile?.initialAbilities?.[a.key]?.score ??
                          "未评估"}{" "}
                        · 练习：{a.practice} EXP
                      </p>
                      <p>
                        {readableAssessmentReason(
                          profile?.initialAbilities?.[a.key]?.reason ??
                            "暂无初始评估依据",
                        )}
                      </p>
                      {data.attributes
                        .filter(
                          (sub) =>
                            (a.key === "learning" && sub.key === "language") ||
                            (a.key === "emotional" && sub.key === "mindset"),
                        )
                        .map((sub) => (
                          <p key={sub.key}>
                            {sub.name}：{sub.score ?? "未评估"}（独立记录）
                          </p>
                        ))}
                      <a href="#growth">查看历史与评分方法</a>
                    </div>
                  </details>
                ))}
            </div>
            <p className="character-footnote">
              能力参考、练习经验、等级 EXP 分别记录。点击能力查看依据。
            </p>
          </section>
          <section className="panel character-actions">
            <header>
              <div>
                <span className="profile-kicker">下一步行动</span>
                <h2>把成长，落在今天</h2>
              </div>
              <a href="#tasks">完整任务列表 →</a>
            </header>
            {data.tasks.slice(0, 3).map((t) => (
              <TaskRow
                key={t.id}
                title={t.title}
                completed={t.completed}
                meta={[
                  t.origin === "weekly" ? "本周内" : t.scheduled_date,
                  t.minutes ? `约${t.minutes}分钟` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                exp={t.exp}
                coins={t.coins}
                disabled={
                  busy ||
                  (!t.completed &&
                    !!t.scheduled_date &&
                    t.scheduled_date !== data.today &&
                    t.origin !== "weekly")
                }
                onToggle={() => onTask(t.id, t.completed)}
              >
                <a href="#tasks">查看任务与成长方向 →</a>
              </TaskRow>
            ))}
            {!data.tasks.length && (
              <p>当前没有任务，前往任务系统查看本周安排。</p>
            )}
          </section>
        </div>
        <aside className="character-focus">
          <section className="panel current-mainline">
            <span className="profile-kicker">当前主线</span>
            <h2>{goal?.title ?? "确定你的成长方向"}</h2>
            <p>
              {goal?.description || "从初始调查开始，和系统一起梳理下一步。"}
            </p>
            <a className="primary" href={goal ? "#goals" : "#system"}>
              {goal ? "查看主线进度" : "开始初始调查"} →
            </a>
          </section>
          <section className="panel character-honors">
            <header>
              <h2>成长印记</h2>
              <a href="#achievements">全部 →</a>
            </header>
            {honors.length ? (
              <div>
                {honors.slice(-3).map((a) => (
                  <span key={a.key}>✧ {a.name}</span>
                ))}
              </div>
            ) : (
              <p>完成一次行动，积累第一枚成长印记。</p>
            )}
            <a href="#profile">个人荣誉档案 →</a>
          </section>
        </aside>
      </div>
    </div>
  );
}
