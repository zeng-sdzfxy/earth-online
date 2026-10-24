import { Report } from "./Report.tsx";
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
        "根据真实记录生成的统计复盘，不使用 AI 推断。",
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
    </>
  );
}
