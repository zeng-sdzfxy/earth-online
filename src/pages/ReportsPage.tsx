import { ToolPanel } from "../tool-auth/ToolPanel.tsx";
import { GrowthReportPanel } from "../growth-report/GrowthReportPanel.tsx";
import { Report } from "./Report.tsx";
import { WeaknessPanel } from "../weakness/WeaknessPanel.tsx";
import type { PageProps } from "./contracts.ts";
export function ReportsPage({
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
        "停下来，看看走过的路。",
        "统计基于真实记录；下方弱点扫描是另行授权的 AI 建议。",
      )}
      <div className="tabs">
        {[
          [1, "日报"],
          [7, "周报"],
          [30, "月报"],
        ].map(([days, label]) => (
          <button
            key={days}
            className={period === days ? "active" : ""}
            onClick={() => setPeriod(Number(days))}
          >
            {label}
          </button>
        ))}
      </div>
      <Report data={data} period={period} onCreate={() => navigate("system")} />
      <GrowthReportPanel />
      <ToolPanel />
      <WeaknessPanel approve={mutate} />
    </>
  );
}
