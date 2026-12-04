import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import HostForm from "../awakening-preview/HostForm.tsx";
import { downloadPoster } from "../awakening-preview/poster.ts";
import { reportArtwork } from "../awakening-preview/chapter-art.ts";
import type { PreviewReport } from "../awakening-preview/progress.ts";
import type {
  LifeChapterReport,
  LifeChaptersState,
} from "./life-chapter-contracts.ts";
import "./life-chapters.css";

const ChapterClearVisual = lazy(
  () => import("../awakening-preview/ChapterClearVisual.tsx"),
);

function visualReport(report: LifeChapterReport): PreviewReport {
  return {
    ...report,
    kind: "chapter",
    actions: 1,
    days: 1,
    fragments: 0,
    equippedTitle: null,
    equippedTitles: [],
    entries: [
      {
        eventId: 0,
        taskId: report.entry.id,
        chapterId: report.id,
        title: report.entry.title,
        at: report.entry.completedAt,
        exp: report.exp,
        coins: report.coins,
        fragments: 0,
        bonuses: [],
      },
    ],
  };
}

export default function LifeChapters({
  host,
  refresh,
  onRegister,
}: {
  host: string;
  refresh: () => Promise<void>;
  onRegister: (task: string) => void;
}) {
  const [state, setState] = useState<LifeChaptersState | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [activeReport, setActiveReport] = useState<{
    report: LifeChapterReport;
    changed: boolean;
  } | null>(null);
  const [settling, setSettling] = useState("");
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [error, setError] = useState("");
  const [posterError, setPosterError] = useState("");
  const lastDraft = useRef<{ signature: string; key: string } | undefined>(
    undefined,
  );
  const reportDialog = useRef<HTMLDialogElement>(null);
  async function reload() {
    setState(await api<LifeChaptersState>("/life-chapters"));
  }
  useEffect(() => {
    let active = true;
    void api<LifeChaptersState>("/life-chapters")
      .then((value) => {
        if (active) setState(value);
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (activeReport && !reportDialog.current?.open)
      reportDialog.current?.showModal();
  }, [activeReport]);
  function showReport(report: LifeChapterReport, changed: boolean) {
    setPosterError("");
    setActiveReport({ report, changed });
  }
  const report = activeReport && visualReport(activeReport.report);
  const memories = (state?.lines ?? [])
    .flatMap((line) =>
      line.chapters.flatMap((chapter) =>
        chapter.report
          ? [
              {
                report: chapter.report,
                changed: chapter.changed,
                goal: line.title,
              },
            ]
          : [],
      ),
    )
    .sort((left, right) => right.report.at.localeCompare(left.report.at));

  return (
    <section
      className="panel life-chapters"
      aria-labelledby="life-chapters-heading"
    >
      <header className="panel-heading">
        <div>
          <h2 id="life-chapters-heading">人生章节</h2>
          <p>每一章用一项已到账的行动结算，奖励按正式规则发放。</p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={!state}
          onClick={() => setOpenForm(!openForm)}
        >
          {openForm ? "收起创建" : "创建宿主主线"}
        </button>
      </header>
      {openForm && (
        <HostForm
          existingHost={host}
          onCreate={async (_name, goal, actions) => {
            const signature = JSON.stringify([goal, actions]);
            if (lastDraft.current?.signature !== signature)
              lastDraft.current = { signature, key: crypto.randomUUID() };
            await api("/life-chapters", {
              key: lastDraft.current.key,
              goal,
              actions,
            });
            await reload();
            setOpenForm(false);
            lastDraft.current = undefined;
            await refresh().catch(() => {});
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {!!memories.length && (
        <section className="life-memories" aria-labelledby="chapter-memories">
          <h3 id="chapter-memories">章节回忆</h3>
          <div className="life-memory-grid">
            {memories.map(({ report, changed, goal }) => (
              <button
                type="button"
                key={report.id}
                className="life-memory"
                onClick={() => showReport(report, changed)}
              >
                <img src={reportArtwork(report)} alt="" loading="lazy" />
                <span>
                  <small>{goal}</small>
                  <strong>{report.title}</strong> 查看回忆
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {state && !state.lines.length && !openForm && (
        <p>创建主线后，任务会按顺序生成章节。</p>
      )}
      {state?.lines.map((line) => (
        <article className="life-line" key={line.id}>
          <h3>{line.title}</h3>
          <ol>
            {line.chapters.map((chapter) => (
              <li
                key={chapter.id}
                id={`life-chapter-${chapter.id}`}
                aria-current={chapter.status === "current" ? "step" : undefined}
              >
                <div className="life-chapter-step">
                  <div>
                    <strong>{chapter.title}</strong>
                    <p>{chapter.task}</p>
                  </div>
                  {chapter.report ? (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        showReport(chapter.report!, chapter.changed)
                      }
                    >
                      查看通关报告
                    </button>
                  ) : chapter.status === "locked" ? (
                    <small>待解锁</small>
                  ) : (
                    <small>进行中</small>
                  )}
                </div>
                {chapter.status === "current" && (
                  <form
                    className="life-settle"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (settling) return;
                      const completionId = new FormData(
                        event.currentTarget,
                      ).get("completionId");
                      setSettling(chapter.id);
                      setError("");
                      try {
                        const saved = await api<LifeChapterReport>(
                          `/life-chapters/${chapter.id}/settle`,
                          { completionId },
                        );
                        showReport(saved, false);
                        await reload();
                        await refresh().catch(() => {});
                      } catch (error) {
                        setError((error as Error).message);
                      } finally {
                        setSettling("");
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => onRegister(chapter.task)}
                    >
                      登记行动并申请奖励 →
                    </button>
                    {!!state.eligible.length && (
                      <>
                        <label>
                          选择本章已到账行动
                          <select name="completionId" required defaultValue="">
                            <option value="" disabled>
                              选择一条行动
                            </option>
                            {state.eligible.map((entry) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.day} · {entry.title} · +{entry.exp} EXP
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="primary" disabled={!!settling}>
                          领取章节结算
                        </button>
                      </>
                    )}
                  </form>
                )}
              </li>
            ))}
          </ol>
        </article>
      ))}
      {report && (
        <dialog
          ref={reportDialog}
          className="chapter-theatre life-report"
          aria-label="通关报告"
          onClose={() => setActiveReport(null)}
        >
          <Suspense fallback={<p>正在载入通关报告…</p>}>
            <ChapterClearVisual
              report={report}
              paidOnly
              changed={!!activeReport?.changed}
              busy={downloadBusy}
              error={posterError}
              onClose={() => reportDialog.current?.close()}
              onNext={() => {
                const line = state?.lines.find((line) =>
                  line.chapters.some((chapter) => chapter.id === report.id),
                );
                const next = line?.chapters.find(
                  (chapter) => chapter.status === "current",
                );
                reportDialog.current?.close();
                if (next)
                  document
                    .getElementById(`life-chapter-${next.id}`)
                    ?.scrollIntoView();
              }}
              onDownload={async () => {
                setDownloadBusy(true);
                setPosterError("");
                try {
                  await downloadPoster(report, true);
                } catch {
                  setPosterError("海报下载失败，请重试。");
                } finally {
                  setDownloadBusy(false);
                }
              }}
            />
          </Suspense>
        </dialog>
      )}
    </section>
  );
}
