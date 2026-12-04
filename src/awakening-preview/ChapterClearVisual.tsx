import {
  ArrowDownToLine,
  ArrowRight,
  CalendarDays,
  Check,
  CircleCheck,
  Coins,
  Gem,
  ListChecks,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { reportIllustration } from "./chapter-art.ts";
import { reportDate } from "./poster.ts";
import type { PreviewReport } from "./progress.ts";
import "./chapter-clear-visual.css";

const reportLabels: Record<PreviewReport["kind"], string> = {
  chapter: "章节通关",
  story: "主线通关",
  week: "周任务结算",
  awakening: "觉醒完成",
};

type ChapterClearVisualProps = {
  report: PreviewReport;
  changed: boolean;
  paidOnly?: boolean;
  busy: boolean;
  error: string;
  onNext: () => void;
  onDownload: () => void | Promise<void>;
  onClose: () => void;
};

export default function ChapterClearVisual({
  report,
  changed,
  paidOnly,
  busy,
  error,
  onNext,
  onDownload,
  onClose,
}: ChapterClearVisualProps) {
  const art = reportIllustration(report);
  const stats = [
    { label: "完成行动", value: report.actions, icon: ListChecks },
    { label: "行动天数", value: report.days, icon: CalendarDays },
  ];
  const rewards = [
    { label: "成长经验", value: report.exp, icon: Zap },
    { label: "系统币", value: report.coins, icon: Coins },
    { label: "信号碎片", value: report.fragments, icon: Gem },
  ];

  return (
    <div className="chapter-clear">
      <header className="chapter-clear-art">
        <img src={art.src} className="report-image" alt={art.alt} />
        <span className="chapter-clear-matte" aria-hidden="true" />
        <div className="chapter-clear-heading">
          <p className="chapter-clear-stamp">
            <CircleCheck size={17} aria-hidden="true" />
            {reportLabels[report.kind]}
          </p>
          <h2>{report.title}</h2>
          <div className="chapter-clear-metadata">
            <time dateTime={report.at}>{reportDate(report.at)}</time>
            {report.equippedTitles.length > 0 && (
              <span>{report.equippedTitles.join("、")}</span>
            )}
          </div>
        </div>
      </header>
      <section className="chapter-clear-score" aria-label="通关战绩">
        {report.entries.length > 0 && (
          <div className="chapter-clear-summary">
            <h3 id="clear-entries-title">
              <span aria-hidden="true" />
              本次完成的行动
            </h3>
            <ul
              className="chapter-clear-entries"
              aria-labelledby="clear-entries-title"
            >
              {report.entries.map((entry) => (
                <li key={entry.eventId}>
                  <Check size={15} aria-hidden="true" />
                  <span>{entry.title}</span>
                  <small>+{entry.exp} EXP</small>
                </li>
              ))}
            </ul>
            {changed && (
              <p className="chapter-clear-notice">
                <TriangleAlert size={16} aria-hidden="true" />
                部分行动后来已撤销，海报保留通关时的战绩。
              </p>
            )}
          </div>
        )}
        <div className="chapter-clear-footer">
          {report.nextTitle && (
            <p className="chapter-clear-next">
              <span>下一章</span>
              <strong>{report.nextTitle}</strong>
            </p>
          )}
          <div className="chapter-clear-actions">
            {report.nextTitle && (
              <button
                type="button"
                className="chapter-clear-primary"
                onClick={onNext}
              >
                进入下一章 <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="chapter-clear-download"
              disabled={busy}
              onClick={onDownload}
            >
              <ArrowDownToLine size={15} aria-hidden="true" /> 下载通关海报
            </button>
            <button
              type="button"
              className="chapter-clear-later"
              onClick={onClose}
            >
              稍后继续
            </button>
          </div>
          {error && (
            <p className="chapter-clear-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="chapter-clear-summary chapter-clear-totals">
          <h3>
            <span aria-hidden="true" />
            战绩与奖励
          </h3>
          <dl className="chapter-clear-stats">
            {stats.map(({ label, value, icon: Icon }) => (
              <div key={label}>
                <dt>
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <dl className="chapter-clear-rewards">
            {(paidOnly ? rewards.slice(0, 2) : rewards).map(
              ({ label, value, icon: Icon }) => (
                <div key={label}>
                  <dt>
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </dt>
                  <dd>+{value}</dd>
                </div>
              ),
            )}
          </dl>
        </div>
      </section>
    </div>
  );
}
