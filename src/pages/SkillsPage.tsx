import { BookOpen, LockKeyhole } from "lucide-react";

import type { PageProps } from "./contracts.ts";
export function SkillsPage({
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
        "把能力，连成路径。",
        "程序员路线 · 熟练度由你自评。前置技能达到入门后，下一节点开放。",
      )}
      <div className="skill-route">
        {data.skills.map((skill, i) => (
          <article
            className={`panel skill-card ${!skill.available ? "locked" : ""}`}
            key={skill.key}
          >
            <div className="skill-number">
              {skill.available ? (
                String(i + 1).padStart(2, "0")
              ) : (
                <LockKeyhole size={19} />
              )}
            </div>
            <div className="skill-body">
              <span className="eyebrow">
                {skill.level
                  ? `熟练度 ${skill.level} / 5`
                  : skill.available
                    ? "可以开始探索"
                    : "等待前置技能"}
              </span>
              <h2>{skill.name}</h2>
              <p>{skill.description}</p>
              <div className="skill-pips">
                {[1, 2, 3, 4, 5].map((n) => (
                  <i className={skill.level >= n ? "filled" : ""} key={n} />
                ))}
              </div>
            </div>
            <label className="skill-select">
              自评等级
              <select
                disabled={!skill.available || busy}
                value={skill.level}
                onChange={(e) =>
                  void mutate(
                    `/skills/${skill.key}`,
                    { level: Number(e.target.value) },
                    "技能熟练度已更新",
                  )
                }
              >
                {["尚未开始", "入门", "基础", "熟练", "进阶", "深入掌握"].map(
                  (label, index) => (
                    <option value={index} key={index}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </label>
          </article>
        ))}
      </div>
      <div className="info-note">
        <BookOpen size={18} />{" "}
        当前提供一条基础路线。等级代表个人学习记录，不作为专业认证。
      </div>
    </>
  );
}
