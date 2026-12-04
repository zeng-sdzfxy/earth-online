import { useState, type CSSProperties } from "react";
import {
  Activity,
  Archive,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  Sparkles,
  Zap,
} from "lucide-react";
import type { PreviewReport } from "./progress.ts";
import { reportDate } from "./poster.ts";
import "./preview-reports.css";

const samples = {
  week: {
    date: "2026.11.23 — 11.29",
    unit: "日",
    maximum: 4,
    rows: [
      ["11/23", 1, 1, 14],
      ["11/24", 3, 1, 51],
      ["11/25", 2, 1, 28],
      ["11/26", 0, 0, 0],
      ["11/27", 4, 1, 75],
      ["11/28", 3, 1, 46],
      ["11/29", 2, 1, 33],
    ],
  },
  month: {
    date: "2026.11.02 — 11.29",
    unit: "周",
    maximum: 20,
    rows: [
      ["11/02", 12, 5, 184],
      ["11/09", 17, 6, 279],
      ["11/16", 14, 6, 225],
      ["11/23", 15, 6, 247],
    ],
  },
} as const;

const reportTypes = {
  chapter: { label: "章节结算", icon: BookOpen },
  story: { label: "主线通关", icon: Compass },
  week: { label: "周任务", icon: CalendarDays },
  awakening: { label: "异能觉醒", icon: Sparkles },
} as const;

export default function PreviewReports({
  reports,
  onOpenReport,
}: {
  reports: readonly PreviewReport[];
  onOpenReport: (report: PreviewReport) => void;
}) {
  const [period, setPeriod] = useState<keyof typeof samples>("week");
  const { date, unit, maximum, rows } = samples[period];
  const totals = rows.reduce(
    (sum, [, actions, days, exp]) => ({
      actions: sum.actions + actions,
      days: sum.days + days,
      exp: sum.exp + exp,
    }),
    { actions: 0, days: 0, exp: 0 },
  );
  const peak = Math.max(...rows.map((row) => row[1]));
  const ordered = [...reports].sort((left, right) =>
    right.at.localeCompare(left.at),
  );

  return (
    <section
      className="page-body growth-reports"
      aria-labelledby="growth-heading"
    >
      <header className="growth-heading">
        <div>
          <h1 id="growth-heading">成长报告</h1>
          <p>查看行动趋势，回看每次通关的战绩与奖励。</p>
        </div>
        <div className="growth-vista" aria-hidden="true" />
      </header>

      <section className="growth-ledger" aria-labelledby="growth-trend">
        <div className="growth-ledger-head">
          <div>
            <div className="growth-date">
              <CalendarDays size={15} aria-hidden="true" />
              {date}
            </div>
            <h2 id="growth-trend">行动趋势</h2>
            <p>示例统计 · 使用合成记录</p>
          </div>
          <div className="growth-period" role="group" aria-label="统计区间">
            <button
              type="button"
              aria-pressed={period === "week"}
              onClick={() => setPeriod("week")}
            >
              周
            </button>
            <button
              type="button"
              aria-pressed={period === "month"}
              onClick={() => setPeriod("month")}
            >
              月
            </button>
          </div>
        </div>

        <dl className="growth-metrics" aria-label="示例统计">
          <div>
            <dt>
              <Activity size={15} aria-hidden="true" />
              完成行动
            </dt>
            <dd>
              {totals.actions}
              <small>项</small>
            </dd>
          </div>
          <div>
            <dt>
              <CalendarDays size={15} aria-hidden="true" />
              行动天数
            </dt>
            <dd>
              {totals.days}
              <small>天</small>
            </dd>
          </div>
          <div>
            <dt>
              <Zap size={15} aria-hidden="true" />
              获得经验
            </dt>
            <dd>
              {totals.exp}
              <small>EXP</small>
            </dd>
          </div>
        </dl>

        <div
          className="growth-chart"
          aria-hidden="true"
          style={{ "--growth-columns": rows.length } as CSSProperties}
        >
          <span className="growth-chart-unit">每{unit}行动数</span>
          <div className="growth-chart-axis">
            {[4, 3, 2, 1, 0].map((tick) => (
              <span key={tick}>{(tick * maximum) / 4}</span>
            ))}
          </div>
          <div className="growth-chart-body">
            {rows.map(([label, actions]) => (
              <div key={label} className="growth-chart-track">
                <div
                  className="growth-chart-bar"
                  data-peak={actions === peak}
                  data-zero={actions === 0}
                  style={
                    {
                      "--growth-height": (actions / maximum) * 100 + "%",
                    } as CSSProperties
                  }
                >
                  <span>{actions}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="growth-chart-labels">
            {rows.map(([label]) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>

        <details className="growth-data-table">
          <summary>
            查看数据明细 <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <table>
            <caption>所选统计区间示例明细</caption>
            <thead>
              <tr>
                <th scope="col">{period === "week" ? "日期" : "周起始"}</th>
                <th scope="col">行动</th>
                <th scope="col">天数</th>
                <th scope="col">EXP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, actions, days, exp]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{actions}</td>
                  <td>{days}</td>
                  <td>{exp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section className="growth-archive" aria-labelledby="growth-archive">
        <div className="growth-archive-head">
          <Archive size={23} aria-hidden="true" />
          <div>
            <h2 id="growth-archive">通关档案</h2>
            <p>此处显示当前样片生成的报告。</p>
          </div>
        </div>
        {ordered.length === 0 ? (
          <div className="growth-empty">
            <BookOpen size={24} aria-hidden="true" />
            <div>
              <strong>暂无报告</strong>
              <p>完成章节、周任务或成功觉醒后，可在这里回看。</p>
            </div>
          </div>
        ) : (
          <ul>
            {ordered.map((report) => {
              const type = reportTypes[report.kind];
              const Icon = type.icon;
              return (
                <li key={report.id}>
                  <button
                    type="button"
                    className="growth-report-link"
                    data-kind={report.kind}
                    aria-label={"查看报告：" + report.title}
                    onClick={() => onOpenReport(report)}
                  >
                    <span className="growth-report-emblem">
                      <Icon size={21} aria-hidden="true" />
                    </span>
                    <span className="growth-report-copy">
                      <small>{type.label}</small>
                      <strong>{report.title}</strong>
                      <time dateTime={report.at}>{reportDate(report.at)}</time>
                    </span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}
