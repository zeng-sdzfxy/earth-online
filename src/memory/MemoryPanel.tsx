import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import type { MemoryItem, MemoryPurpose } from "./contracts.ts";
import "./memory.css";

const purposes: { key: MemoryPurpose; label: string }[] = [
  { key: "dialogue", label: "系统对话" },
  { key: "assessment", label: "能力评估" },
  { key: "tasks", label: "任务与路线建议" },
  { key: "weakness", label: "弱点扫描" },
];
const statuses = {
  pending: "待确认",
  confirmed: "已确认",
  disabled: "已停用",
  expired: "已到期",
};
const kinds = {
  manual: "手动记录",
  user_statement: "用户自述",
  inference: "待核实推断",
};
type MemoryList = { items: MemoryItem[]; suggestion: string };

export function MemoryPanel() {
  const [data, setData] = useState<MemoryList | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const refresh = async () => {
    setData(await api<MemoryList>("/memories"));
  };
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  async function mutate(path: string, body: unknown) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(path, body);
      await refresh();
      setNotice("已保存。授权变化从后续请求生效。");
      return true;
    } catch (e) {
      setError((e as Error).message);
      await refresh().catch(() => {});
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      fields = new FormData(form);
    if (
      await mutate("/memories", {
        content: fields.get("content"),
        kind: "manual",
        sensitive: fields.get("sensitive") === "on",
      })
    )
      form.reset();
  }
  return (
    <section className="panel memory-panel" aria-labelledby="memory-heading">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">MEMORY / YOUR CONTROL</div>
          <h2 id="memory-heading">长期记忆</h2>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void refresh().catch((e) => setError(e.message))}
        >
          刷新记忆
        </button>
      </div>
      <p className="muted">
        对话历史不等于长期记忆。AI
        只会提出候选；你确认用途后才会使用。推断始终保留推断标记。
      </p>
      <p className="small-text muted">
        确认内容会发送给所有者配置的模型，敏感内容请谨慎授权。默认有效期90天，确认时也可选择永久。停用、纠正、删除或到期后停止使用；已发送的请求无法撤回，旧回复可能仍显示。原聊天、已保存评估/计划和旧备份不会自动抹除。
      </p>
      <form onSubmit={add} className="memory-add">
        <label>
          新增记忆
          <textarea
            name="content"
            required
            maxLength={1000}
            rows={2}
            placeholder="例如：我希望晚上十点后不安排学习任务"
          />
        </label>
        <label className="memory-check">
          <input type="checkbox" name="sensitive" />
          包含敏感信息
        </label>
        <button className="primary" disabled={busy}>
          添加待确认记忆
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {data?.suggestion === "pending" && (
        <p className="muted">AI 正在提取候选，稍后点击刷新查看。</p>
      )}
      {data?.suggestion === "failed" && (
        <p className="muted">
          最近一次候选提取未完成，对话已保留；你仍可手动添加。
        </p>
      )}
      {data?.suggestion === "limited" && (
        <p className="muted">
          今日自动候选提取已达3次上限（UTC日），你仍可手动添加。
        </p>
      )}
      {!data && !error && <p>正在读取记忆…</p>}
      {data && (
        <p className="memory-count">
          {data.items.filter((i) => i.status === "confirmed").length} 条已确认 ·{" "}
          {data.items.filter((i) => i.status === "pending").length} 条待确认 ·{" "}
          {data.items.length}/100 条
        </p>
      )}
      {data?.items.length === 0 && (
        <p className="muted">
          暂无长期记忆。添加一条，或与系统对话后查看 AI 候选。
        </p>
      )}
      <div className="memory-list">
        {data?.items.map((item) => (
          <MemoryCard
            key={`${item.id}:${item.revision}`}
            item={item}
            busy={busy}
            mutate={mutate}
          />
        ))}
      </div>
    </section>
  );
}

function MemoryCard({
  item,
  busy,
  mutate,
}: {
  item: MemoryItem;
  busy: boolean;
  mutate: (path: string, body: unknown) => Promise<boolean>;
}) {
  const [text, setText] = useState(item.content),
    [selected, setSelected] = useState<MemoryPurpose[]>(item.purposes),
    [expiry, setExpiry] = useState("current"),
    [custom, setCustom] = useState(""),
    [sensitive, setSensitive] = useState(item.sensitive),
    [deleting, setDeleting] = useState(false),
    [source, setSource] = useState(""),
    [sourceError, setSourceError] = useState("");
  const changed = text !== item.content || sensitive !== item.sensitive;
  const update = (body: Record<string, unknown>) =>
    mutate(`/memories/${item.id}`, { revision: item.revision, ...body });
  function confirm(event: FormEvent) {
    event.preventDefault();
    let expiresAt: string | null = item.expires_at;
    if (expiry === "forever") expiresAt = null;
    else if (expiry === "custom") expiresAt = new Date(custom).toISOString();
    else if (expiry !== "current")
      expiresAt = new Date(
        Date.now() + Number(expiry) * 86400000,
      ).toISOString();
    void update({ action: "confirm", purposes: selected, expiresAt });
  }
  async function viewSource() {
    try {
      const row = await api<{ content: string; created_at: string }>(
        `/memories/${item.id}/source`,
      );
      setSource(row.content);
      setSourceError("");
    } catch (e) {
      setSourceError((e as Error).message);
    }
  }
  return (
    <article className="memory-card" aria-label={`记忆：${item.content}`}>
      <div className="memory-tags">
        <span className={`tag memory-status-${item.status}`}>
          {statuses[item.status]}
        </span>
        <span className="tag">{kinds[item.kind]}</span>
        {item.sensitive && <span className="tag">敏感</span>}
      </div>
      <p className="memory-content">{item.content}</p>
      <p className="muted small-text">
        创建于 {new Date(item.created_at).toLocaleString()} · 有效至{" "}
        {item.expires_at ? new Date(item.expires_at).toLocaleString() : "永久"}
        {item.confirmed_at
          ? ` · 确认于 ${new Date(item.confirmed_at).toLocaleString()}`
          : ""}
      </p>
      <details>
        <summary>查看来源与管理</summary>
        {item.source_message_id ? (
          <>
            <button className="text-button" onClick={() => void viewSource()}>
              查看原始宿主消息
            </button>
            {source && <blockquote>{source}</blockquote>}
            {sourceError && <p role="alert">{sourceError}</p>}
          </>
        ) : (
          <p className="muted small-text">
            {item.kind === "manual"
              ? "来源：手动输入；推断不会因确认变成客观测量。"
              : "原始对话已删除或不可用，记忆内容和授权仍保留。"}
          </p>
        )}
        <form onSubmit={confirm}>
          <label>
            纠正内容
            <textarea
              aria-label="纠正内容"
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
              maxLength={1000}
              rows={3}
            />
          </label>
          <label className="memory-check">
            <input
              type="checkbox"
              checked={sensitive}
              onChange={(e) => setSensitive(e.target.checked)}
            />
            敏感信息
          </label>
          <button
            type="button"
            className="secondary"
            disabled={busy || !changed || !text.trim()}
            onClick={() =>
              void update({ action: "correct", content: text, sensitive })
            }
          >
            保存纠正并重新待确认
          </button>
          <fieldset>
            <legend>允许使用的用途</legend>
            {purposes.map((p) => (
              <label className="memory-check" key={p.key}>
                <input
                  type="checkbox"
                  checked={selected.includes(p.key)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, p.key]
                        : selected.filter((k) => k !== p.key),
                    )
                  }
                />
                {p.label}
              </label>
            ))}
          </fieldset>
          <label>
            有效期
            <select
              aria-label="有效期"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
            >
              <option value="current">保持当前有效期</option>
              <option value="30">从现在起30天</option>
              <option value="90">从现在起90天</option>
              <option value="forever">永久</option>
              <option value="custom">自定义时间</option>
            </select>
          </label>
          {expiry === "custom" && (
            <label>
              到期时间（本机时间）
              <input
                type="datetime-local"
                required
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            </label>
          )}
          <p className="small-text muted">
            保存纠正会撤回原授权，需要再次确认。确认推断表示允许参考该推断，不代表已证明为事实。
          </p>
          <div className="memory-actions">
            <button
              className="primary"
              disabled={busy || changed || selected.length === 0}
            >
              确认内容与用途
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy || item.status === "disabled"}
              onClick={() => void update({ action: "disable" })}
            >
              停用记忆
            </button>
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => setDeleting(!deleting)}
            >
              删除记忆
            </button>
          </div>
        </form>
        {deleting && (
          <div className="memory-delete">
            <p>
              将永久移除这条记忆正文。原聊天、已保存评估/计划和旧备份仍保留。
            </p>
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void mutate(`/memories/${item.id}/delete`, {
                  revision: item.revision,
                })
              }
            >
              确认永久删除
            </button>
            <button className="text-button" onClick={() => setDeleting(false)}>
              取消
            </button>
          </div>
        )}
      </details>
    </article>
  );
}
