import { CalendarReportPanel } from "../calendar-reports/CalendarReportPanel.tsx";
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
      {data.features["calendar-reports"] ? (
        <CalendarReportPanel timezone={user.timezone} />
      ) : (
        <section className="panel">
          <h2>日历事实报告暂未启用</h2>
          <p>当前本地服务尚未接入此功能。</p>
        </section>
      )}
      <p className="muted">
        下方即时统计采用今天、近7日或近30日滚动窗口，不代表自然周或自然月；AI报告需另行授权。
      </p>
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
      <details className="panel settings-group">
        <summary>AI成长分析（需授权）</summary>
        <GrowthReportPanel />
      </details>
      <details className="panel settings-group">
        <summary>系统工具与授权记录</summary>
        <ToolPanel />
      </details>
      <details className="panel settings-group">
        <summary>弱点分析与改进建议</summary>
        <WeaknessPanel approve={mutate} />
      </details>
    </>
  );
}
