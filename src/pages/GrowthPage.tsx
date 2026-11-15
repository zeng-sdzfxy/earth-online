import { AttributeDefinitionPanel } from "../attributes/AttributeDefinitionPanel.tsx";
import { AttributeHistoryPanel } from "../attribute-history/AttributeHistoryPanel.tsx";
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
  refresh,
}: PageProps & { refresh: () => Promise<void> }) {
  return (
    <>
      {sectionTitle(
        "成长，有迹可循。",
        "能力记录保留本人自评与AI评估来源；练习经验记录行动，两者不会自动换算。",
        <button className="primary" onClick={openAssessment}>
          <Plus size={17} /> 记录新自评
        </button>,
      )}
      <details className="panel settings-group">
        <summary>管理能力维度与评分定义</summary>
        <AttributeDefinitionPanel onChanged={refresh} />
      </details>
      <div className="growth-layout">
        <section className="panel">
          <div className="panel-heading">
            <h2>核心维度</h2>
            <span className="tag">能力记录 · 0–100</span>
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
                <strong>
                  {a.name}
                  {a.active === false ? "（停用）" : ""}
                </strong>
                <small>
                  {a.assessedAt
                    ? `最近记录 ${dateTime(a.assessedAt)}`
                    : "当前方法尚无能力记录"}
                </small>
              </div>
              <div className="attribute-score">{a.score ?? "—"}</div>
              <span className="practice">
                {a.practice} <small>练习 EXP</small>
              </span>
            </div>
          ))}
        </section>
      </div>
      <AttributeHistoryPanel
        attributes={data.attributes}
        timezone={user.timezone}
      />
      <MetricsPanel attributes={data.attributes} timezone={user.timezone} />
    </>
  );
}
