import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  LockKeyhole,
} from "lucide-react";
import chapterDawn from "./assets/chapter-dawn.webp";
import firstSignal from "./assets/first-signal.webp";
import rainCity from "./assets/rain-city.webp";
import {
  PREVIEW_CHAPTERS,
  type PreviewReport,
  type PreviewState,
} from "./progress.ts";
import "./chapter-wall.css";

const covers = [rainCity, firstSignal];
const statusLabels = {
  current: "进行中",
  cleared: "已通关",
  locked: "待解锁",
} as const;
const sampleStates = [
  { state: "cleared", image: chapterDawn },
  { state: "current", image: rainCity },
  { state: "locked", image: firstSignal },
] as const;

function chapterStatus(index: number, current: number) {
  if (index < current) return "cleared";
  return index === current ? "current" : "locked";
}

interface ChapterWallProps {
  state: PreviewState;
  onComplete: (id: string) => void;
  onReadReport: (report: PreviewReport) => void;
  showcase?: boolean;
}

export default function ChapterWall({
  state,
  onComplete,
  onReadReport,
  showcase,
}: ChapterWallProps) {
  const storyReports = state.reports.filter(
    (report) => report.kind === "story",
  );

  return (
    <section className="page-body chapter-wall">
      <header className="chapter-wall-header">
        <div>
          <div className="eyebrow">
            <BookOpen size={17} aria-hidden="true" /> 人生主线
          </div>
          <h1>章节选集</h1>
        </div>
        <div className="chapter-wall-progress">
          <span>
            已通关{" "}
            <strong>
              {state.chapterIndex} / {PREVIEW_CHAPTERS.length}
            </strong>
          </span>
          <div className="chapter-wall-progress-segments" aria-hidden="true">
            {PREVIEW_CHAPTERS.map(({ id }, index) => (
              <i
                key={id}
                data-state={chapterStatus(index, state.chapterIndex)}
              />
            ))}
          </div>
        </div>
      </header>

      <div className="chapter-cover-stack">
        {PREVIEW_CHAPTERS.map((chapter, index) => {
          const status = chapterStatus(index, state.chapterIndex);
          const report = state.reports.find(
            (saved) => saved.id === `chapter:${chapter.id}`,
          );
          return (
            <article
              className="chapter-cover-card"
              data-state={status}
              aria-current={status === "current" ? "step" : undefined}
              key={chapter.id}
            >
              <img
                className="chapter-cover-image"
                src={
                  status === "cleared" && index === 0
                    ? chapterDawn
                    : covers[index]
                }
                alt=""
              />
              <div className="chapter-cover-body">
                <div className="chapter-cover-meta">
                  <span className="chapter-cover-number">
                    第 {String(index + 1).padStart(2, "0")} 章
                  </span>
                  <span className="chapter-cover-state">
                    {status === "cleared" && (
                      <Check size={13} aria-hidden="true" />
                    )}
                    {status === "locked" && (
                      <LockKeyhole size={12} aria-hidden="true" />
                    )}
                    {status === "current" && <i aria-hidden="true" />}
                    {statusLabels[status]}
                  </span>
                </div>
                <h2>{chapter.title}</h2>
                <p>{chapter.description}</p>
                {status === "current" && (
                  <button
                    className="chapter-cover-action"
                    type="button"
                    onClick={() => onComplete(chapter.id)}
                  >
                    完成当前章 <Check size={17} aria-hidden="true" />
                  </button>
                )}
                {status === "cleared" && report && (
                  <button
                    className="chapter-cover-action"
                    type="button"
                    onClick={() => onReadReport(report)}
                  >
                    查看原报告 <ChevronRight size={16} aria-hidden="true" />
                  </button>
                )}
                {status === "locked" && (
                  <small className="chapter-cover-requirement">
                    完成上一章后解锁
                  </small>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {storyReports.map((report) => (
        <button
          className="chapter-wall-story"
          key={report.id}
          type="button"
          onClick={() => onReadReport(report)}
        >
          查看主线总报告 <ArrowRight size={16} aria-hidden="true" />
        </button>
      ))}

      <details className="chapter-wall-showcase" open={showcase || undefined}>
        <summary>查看三种封面状态</summary>
        <div className="chapter-wall-showcase-grid">
          {sampleStates.map(({ state: status, image }) => (
            <figure
              key={status}
              className="chapter-wall-sample"
              data-state={status}
            >
              <img src={image} alt="" loading="lazy" />
              <figcaption>{statusLabels[status]}</figcaption>
            </figure>
          ))}
        </div>
      </details>
    </section>
  );
}
