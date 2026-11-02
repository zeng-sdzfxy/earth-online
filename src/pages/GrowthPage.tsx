import { Plus } from "lucide-react";
import { MetricsPanel } from "../metrics/MetricsPanel.tsx";

import { Radar } from "../ui/components.tsx";
import type { PageProps } from "./contracts.ts";
export function GrowthPage({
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
        "成长，有迹可循。",
        "能力自评记录你的判断；练习经验记录你的行动。两者不会自动换算。",
        <button className="primary" onClick={openAssessment}>
          <Plus size={17} /> 记录新自评
        </button>,
      )}
      <div className="growth-layout">
        <section className="panel">
          <div className="panel-heading">
            <h2>核心维度</h2>
            <span className="tag">自评 · 0–100</span>
          </div>
          <Radar data={data.attributes} />
          <p className="muted centered">
            没有评分的维度显示为 —，不代表能力为零。
          </p>
        </section>
        <section className="panel attribute-list">
          {data.attributes.map((a) => (
            <div className="attribute-row" key={a.key}>
              <div>
                <strong>{a.name}</strong>
                <small>
                  {a.assessedAt
                    ? `最近自评 ${dateTime(a.assessedAt)}`
                    : "尚未记录自评"}
                </small>
              </div>
              <div className="attribute-score">
                {a.score ?? "—"}
                {a.previous !== null && a.score !== null && (
                  <small
                    className={a.score - a.previous >= 0 ? "positive" : "muted"}
                  >
                    {a.score - a.previous >= 0 ? "+" : ""}
                    {a.score - a.previous}
                  </small>
                )}
              </div>
              <span className="practice">
                {a.practice} <small>练习 EXP</small>
              </span>
            </div>
          ))}
        </section>
      </div>
      <MetricsPanel attributes={data.attributes} timezone={user.timezone} />
    </>
  );
}
