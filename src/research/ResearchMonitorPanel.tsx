import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import type { MonitorRun, MonitorState } from "./monitor-contracts.ts";
const statusLabels = {
  running: "检查中",
  success: "已完成",
  failed: "失败",
  cancelled: "已取消",
};
export function ResearchMonitorPanel({
  onChanged,
}: {
  onChanged: () => Promise<unknown>;
}) {
  const [state, setState] = useState<MonitorState | null>(null),
    [enabled, setEnabled] = useState(false),
    [draftRevision, setDraftRevision] = useState(0),
    [sources, setSources] = useState<string[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [saving, setSaving] = useState(false),
    [running, setRunning] = useState(false);
  const last = useRef(""),
    onChange = useRef(onChanged),
    saveLock = useRef(false),
    runLock = useRef(false),
    configRequest = useRef<{ json: string; key: string } | null>(null),
    runRequest = useRef<{ revision: number; key: string } | null>(null);
  onChange.current = onChanged;
  async function load(reset = false) {
    const next = await api<MonitorState>("/research/monitor");
    setState(next);
    if (reset) {
      setDraftRevision(next.revision);
      setEnabled(next.enabled);
      setSources(next.sources);
    }
    const newest =
      next.runs.find((r) => r.status === "success" && r.newCount > 0)?.id ?? "";
    if (last.current && last.current !== newest) await onChange.current();
    last.current = newest || "none";
    window.dispatchEvent(new Event("research-notifications-changed"));
    return next;
  }
  useEffect(() => {
    let mounted = true;
    api<MonitorState>("/research/monitor")
      .then((s) => {
        if (mounted) {
          setState(s);
          setDraftRevision(s.revision);
          setEnabled(s.enabled);
          setSources(s.sources);
          last.current =
            s.runs.find((r) => r.status === "success" && r.newCount > 0)?.id ??
            "none";
        }
      })
      .catch((e) => {
        if (mounted) setError("定期研究设置加载失败：" + e.message);
      });
    const timer = setInterval(() => {
      if (mounted) void load().catch(() => {});
    }, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);
  async function configure() {
    if (!state || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    const payload = { revision: draftRevision, enabled, sources },
      json = JSON.stringify(payload);
    if (configRequest.current?.json !== json)
      configRequest.current = { json, key: crypto.randomUUID() };
    try {
      await api("/research/monitor/settings", {
        ...payload,
        requestKey: configRequest.current.key,
      });
      await load(true);
      configRequest.current = null;
      setNotice(
        enabled
          ? "定期研究已启用；本月尚未成功检查时，将在服务运行中补检一次。"
          : "定期研究已暂停；在途旧设置结果不会入档。",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "研究设置保存失败，选择仍保留");
    } finally {
      setSaving(false);
      saveLock.current = false;
    }
  }
  async function check() {
    if (!state || runLock.current) return;
    runLock.current = true;
    setRunning(true);
    setError("");
    setNotice("");
    if (runRequest.current?.revision !== state.revision)
      runRequest.current = {
        revision: state.revision,
        key: crypto.randomUUID(),
      };
    try {
      const result = await api<MonitorRun>("/research/monitor/run", {
        revision: state.revision,
        requestKey: runRequest.current.key,
      });
      runRequest.current = null;
      await load();
      await onChange.current();
      setNotice(
        result.status === "success"
          ? result.newCount
            ? `检查完成，收录 ${result.newCount} 条此前未记录的发布资料；请阅读并评估。`
            : "检查完成，没有此前未记录的稳定发布；不新增通知。"
          : result.status === "running"
            ? "该请求仍在检查中，可稍后重新加载。"
            : result.error,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "公开研究检查失败，请稍后重试");
    } finally {
      setRunning(false);
      runLock.current = false;
    }
  }
  async function acknowledge(id: string) {
    setError("");
    try {
      await api("/research/monitor/notifications/" + id + "/read", {});
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "已读状态保存失败");
    }
  }
  return (
    <section className="panel research-monitor">
      <div className="research-actions">
        <div>
          <span className="eyebrow">PUBLIC RELEASE WATCH</span>
          <h2>定期公开资料研究</h2>
        </div>
        <span className="tag">
          {state
            ? state.enabled
              ? "自动检查已启用"
              : "自动检查已暂停"
            : "加载中"}
        </span>
        <button
          onClick={() => void load(true).catch((e) => setError(e.message))}
        >
          重新加载研究设置
        </button>
      </div>
      <p>
        只检查三个官方项目的最新稳定发布，不读取私人资料，不调用模型。发布说明是上游自述，不代表本系统已更新或已安装。
      </p>
      {error && (
        <p role="alert" className="research-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="research-notice">
          {notice}
        </p>
      )}
      {state && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void configure();
            }}
          >
            <fieldset disabled={saving} className="monitor-settings">
              <label className="monitor-toggle">
                <input
                  aria-label="启用每月公开研究"
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                启用每月公开研究
              </label>
              <p className="muted">
                时区：{state.timezone} · {state.schedule}
                。手动成功检查计入本月；更换来源后可手动检查。自动失败最多每月3次，间隔6小时。
              </p>
              <div className="monitor-sources">
                {state.catalog.map((s) => (
                  <label className="monitor-source" key={s.key}>
                    <input
                      type="checkbox"
                      aria-label={"研究来源：" + s.name}
                      checked={sources.includes(s.key)}
                      onChange={(e) =>
                        setSources(
                          e.target.checked
                            ? [...sources, s.key]
                            : sources.filter((k) => k !== s.key),
                        )
                      }
                    />
                    <span>
                      <strong>{s.name}</strong>
                      <small>{s.repo}</small>
                      <small>{s.scope}</small>
                    </span>
                  </label>
                ))}
              </div>
              <p className="muted">
                请求只携带公开项目路径，不携带账号、任务、聊天、记忆或模型密钥。未保存的来源选择不会用于检查。
              </p>
              <div className="research-actions">
                <button className="primary" disabled={!sources.length}>
                  {saving ? "保存中…" : "保存研究设置"}
                </button>
              </div>
            </fieldset>
          </form>
          <div className="research-actions">
            <button disabled={running} onClick={() => void check()}>
              {running ? "正在检查公开资料…" : "立即检查公开资料"}
            </button>
            <small>暂停时也可手动检查；不下载资产、不安装、不自动采纳。</small>
          </div>
          <details
            className="monitor-notices"
            open={state.notifications.some((n) => !n.readAt)}
          >
            <summary>
              研究通知 · {state.notifications.filter((n) => !n.readAt).length}{" "}
              条未读（最近20条）
            </summary>
            {!state.notifications.length ? (
              <p className="muted">
                还没有研究通知。只有新发布资料或自动检查失败才通知；无变化保持安静。
              </p>
            ) : (
              state.notifications.map((n) => (
                <article key={n.id}>
                  <div>
                    <span className="tag">
                      {n.kind === "failure" ? "检查失败" : "新资料"}
                    </span>
                    <time>
                      {new Date(n.createdAt).toLocaleString("zh-CN", {
                        timeZone: state.timezone,
                      })}
                    </time>
                    <p>{n.message}</p>
                  </div>
                  {n.readAt ? (
                    <span className="muted">已读</span>
                  ) : (
                    <button onClick={() => void acknowledge(n.id)}>
                      标为已读
                    </button>
                  )}
                </article>
              ))
            )}
          </details>
          <details className="monitor-runs">
            <summary>检查记录（最近20次）</summary>
            {!state.runs.length ? (
              <p className="muted">
                还没有检查记录。自动检查默认暂停，可选择来源后手动检查。
              </p>
            ) : (
              state.runs.map((r) => (
                <article key={r.id}>
                  <div className="research-actions">
                    <span className="tag">{statusLabels[r.status]}</span>
                    <strong>
                      {r.trigger === "manual" ? "手动检查" : "月度检查"}
                    </strong>
                    <time>
                      {new Date(r.startedAt).toLocaleString("zh-CN", {
                        timeZone: state.timezone,
                      })}
                    </time>
                    <span>
                      {r.status === "success"
                        ? `新增 ${r.newCount} 条资料`
                        : r.status === "running"
                          ? "超时后可重试，迟到结果不入档"
                          : ""}
                    </span>
                  </div>
                  {r.error && <p>{r.error}</p>}
                </article>
              ))
            )}
          </details>
        </>
      )}
    </section>
  );
}
