import { useEffect, useState, useRef } from "react";
import { api } from "../api.ts";
import type { WeaknessScan } from "../weakness/contracts.ts";
import "../ai/usage.css";
type Request = {
  id: string;
  tool: string;
  args: any;
  reason: string;
  status: string;
  revision: number;
  expiresAt: string;
  createdAt: string;
  result: any;
  context: any;
};
const labels: Record<string, string> = {
  pending: "待批准 · 尚未执行",
  running: "执行中",
  succeeded: "已执行",
  rejected: "已拒绝",
  revoked: "已撤回",
  failed: "执行失败",
  expired: "已过期",
};
export function ToolPanel() {
  const [catalog, setCatalog] = useState<any[]>([]),
    [items, setItems] = useState<Request[]>([]),
    [current, setCurrent] = useState<Request | null>(null),
    [events, setEvents] = useState<any[]>([]),
    [tool, setTool] = useState("growth_summary"),
    [days, setDays] = useState(7),
    [intent, setIntent] = useState("请帮我核对近期行动情况"),
    [consent, setConsent] = useState(false),
    [scans, setScans] = useState<any[]>([]),
    [scan, setScan] = useState<WeaknessScan | null>(null),
    [finding, setFinding] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const key = useRef<string | null>(null);
  const refresh = async () => {
    const r = await api<{ catalog: any[]; items: Request[] }>("/ai/tools");
    setCatalog(r.catalog);
    setItems(r.items);
    setScans((await api<{ items: any[] }>("/weaknesses")).items);
  };
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  async function open(id: string) {
    const r = await api<{ request: Request; events: any[] }>("/ai/tools/" + id);
    setCurrent(r.request);
    setEvents(r.events);
  }
  async function plan() {
    setBusy(true);
    setError("");
    key.current ??= crypto.randomUUID();
    const args =
      tool === "growth_summary"
        ? { days }
        : {
            scanId: scan?.id,
            findingId: finding,
            revision:
              scan?.feedback.find((f) => f.findingId === finding)?.revision ??
              0,
          };
    try {
      const r = await api<Request>("/ai/tools/plan", {
        requestKey: key.current,
        intent,
        call: { tool, args },
      });
      setCurrent(r);
      key.current = null;
      await refresh();
      await open(r.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function approve() {
    if (!current) return;
    const original = current;
    setBusy(true);
    setError("");
    setCurrent({
      ...current,
      status: "running",
      revision: current.revision + 1,
    });
    try {
      await api("/ai/tools/" + original.id + "/approve", {
        revision: original.revision,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      await refresh().catch(() => {});
      await open(original.id).catch(() => {});
      setBusy(false);
    }
  }
  async function decide(action: "reject" | "revoke") {
    if (!current) return;
    setError("");
    try {
      const fresh = await api<{ request: Request }>("/ai/tools/" + current.id);
      await api("/ai/tools/" + current.id + "/decide", {
        revision: fresh.request.revision,
        action,
      });
      await refresh();
      await open(current.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const reset = () => {
    key.current = null;
    setConsent(false);
  };
  return (
    <section
      className="panel usage-panel tool-panel"
      aria-labelledby="tool-heading"
    >
      <div className="panel-heading">
        <div>
          <div className="eyebrow">TOOLS / YOUR APPROVAL</div>
          <h2 id="tool-heading">AI 工具授权</h2>
        </div>
        <button
          className="secondary"
          onClick={() =>
            void refresh()
              .then(() => (current ? open(current.id) : undefined))
              .catch((e) => setError(e.message))
          }
        >
          刷新工具记录
        </button>
      </div>
      <p>
        AI
        只能申请这里列出的内置工具。每次批准只执行一次，10分钟后过期；拒绝或撤回会阻止未完成调用，不会回滚已经完成的结果。
      </p>
      <details>
        <summary>可用工具与固定权限</summary>
        {catalog.map((t) => (
          <article key={t.key}>
            <h3>
              {t.name} · {t.risk}
            </h3>
            <p>{t.purpose}</p>
            <p>{t.approval}</p>
            <p>禁止：{t.blocked.join("、")}</p>
          </article>
        ))}
        <p>禁止任意 SQL、系统命令、安装程序、自动发奖或扩展记忆用途。</p>
      </details>
      <label>
        申请的工具{" "}
        <select
          aria-label="申请的工具"
          value={tool}
          disabled={busy}
          onChange={(e) => {
            setTool(e.target.value);
            reset();
          }}
        >
          <option value="growth_summary">成长窗口查询（只读）</option>
          <option value="weakness_candidate">弱点候选建议（不发布）</option>
        </select>
      </label>
      {tool === "growth_summary" ? (
        <label>
          查询范围{" "}
          <select
            aria-label="工具查询范围"
            value={days}
            disabled={busy}
            onChange={(e) => {
              setDays(Number(e.target.value));
              reset();
            }}
          >
            <option value={1}>当地今天</option>
            <option value={7}>近7天</option>
            <option value={30}>近30天</option>
          </select>
        </label>
      ) : (
        <>
          <label>
            已有弱点扫描{" "}
            <select
              aria-label="工具扫描来源"
              disabled={busy}
              value={scan?.id ?? ""}
              onChange={(e) => {
                reset();
                const id = e.target.value;
                setScan(null);
                setFinding("");
                if (id)
                  void api<WeaknessScan>("/weaknesses/" + id)
                    .then((s) => {
                      setScan(s);
                      setFinding(s.result.findings[0]?.id ?? "");
                    })
                    .catch((e) => setError(e.message));
              }}
            >
              <option value="">选择本人已有扫描</option>
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.createdAt} · {s.days}天
                </option>
              ))}
            </select>
          </label>
          {scan && (
            <label>
              观察{" "}
              <select
                aria-label="工具观察"
                value={finding}
                onChange={(e) => {
                  setFinding(e.target.value);
                  reset();
                }}
              >
                {scan.result.findings.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p>
            生成候选会沿用所选扫描的授权证据与当前任务约束；长期记忆仍限原来的弱点用途。候选不自动发布。
          </p>
        </>
      )}
      <label>
        本次需求
        <textarea
          aria-label="工具本次需求"
          value={intent}
          maxLength={1000}
          disabled={busy}
          onChange={(e) => {
            setIntent(e.target.value);
            reset();
          }}
        />
      </label>
      <p>
        <label>
          <input
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => setConsent(e.target.checked)}
          />
          我同意将本次填写的需求、工具名称及参数发送给模型拟定申请；批准前不向模型发送成长明细。
        </label>
      </p>
      <button
        className="primary"
        disabled={
          busy ||
          !consent ||
          !intent.trim() ||
          (tool === "weakness_candidate" && (!scan || !finding))
        }
        onClick={() => void plan()}
      >
        拟定工具申请 · 尚不执行
      </button>
      {error && <p role="alert">{error}</p>}
      {current && (
        <article className="tool-request">
          <h3>
            {current.tool === "growth_summary"
              ? "成长窗口查询"
              : "弱点候选建议"}{" "}
            · {labels[current.status] ?? current.status}
          </h3>
          <p>申请理由：{current.reason}</p>
          <p>
            范围：
            {current.tool === "growth_summary"
              ? `含今天的近${current.args.days}个当地日期 · ${current.context.state.today}`
              : `扫描 ${current.args.scanId} / ${current.args.findingId}`}
          </p>
          <p>
            到期：{new Date(current.expiresAt).toLocaleString()} ·
            本次执行一次，不授予长期权限。
          </p>
          {current.tool === "growth_summary" ? (
            <p>批准后读取执行时所选窗口的统计，不发送聊天或记忆。</p>
          ) : (
            <p>批准后只生成具体候选；发布今日任务仍需在弱点扫描中再次批准。</p>
          )}
          {current.status === "pending" && (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void approve()}
              >
                批准本次工具执行
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void decide("reject")}
              >
                拒绝工具申请
              </button>
            </>
          )}
          {["pending", "running"].includes(current.status) && (
            <button className="secondary" onClick={() => void decide("revoke")}>
              撤回工具授权
            </button>
          )}
          {current.status === "succeeded" &&
            current.tool === "growth_summary" && (
              <div className="tool-result">
                <h3>只读查询结果 · 系统统计</h3>
                <p>
                  {current.result.snapshot.start} —{" "}
                  {current.result.snapshot.end} · 截止{" "}
                  {current.result.snapshot.cutoff}
                </p>
                <p>
                  有效完成 {current.result.snapshot.facts.validCompletions} 次 ·
                  净EXP {current.result.snapshot.facts.netExp} · 净系统币{" "}
                  {current.result.snapshot.facts.netCoins}
                </p>
              </div>
            )}
          {current.status === "succeeded" &&
            current.tool === "weakness_candidate" && (
              <div className="tool-result">
                <h3>具体候选 · 执行时未发布</h3>
                {current.result.tasks.map((t: any, i: number) => (
                  <p key={i}>
                    {t.title} · {t.minutes}分钟 · {t.rationale}
                  </p>
                ))}
                <p>
                  此处保留工具执行时的候选快照，后续状态请在下方弱点扫描历史查看。审阅候选后仍需再次批准；拒绝候选不会调整任务。
                </p>
              </div>
            )}
          <details>
            <summary>本次调用审计</summary>
            {events.map((e, i) => (
              <p key={i}>
                {{
                  proposed: "已拟定申请",
                  approved: "本人已批准执行",
                  succeeded: "执行成功",
                  rejected: "已拒绝申请",
                  revoked: "已撤回授权",
                  failed: "执行失败",
                }[e.event as string] ?? e.event}{" "}
                · {new Date(e.created_at).toLocaleString()}
              </p>
            ))}
          </details>
        </article>
      )}
      <details>
        <summary>工具申请历史（最近100次）</summary>
        {items.map((i) => (
          <p key={i.id}>
            <button
              className="secondary"
              onClick={() => void open(i.id).catch((e) => setError(e.message))}
            >
              {i.tool === "growth_summary" ? "成长查询" : "弱点候选"} ·{" "}
              {labels[i.status] ?? i.status} ·{" "}
              {new Date(i.createdAt).toLocaleString()}
            </button>
          </p>
        ))}
      </details>
    </section>
  );
}
