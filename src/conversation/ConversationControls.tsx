import { useEffect, useState, useRef } from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import "./conversation.css";
const names: Record<string, string> = {
  companion: "温和陪伴",
  rational: "简洁理性",
  coach: "严格督促",
  legacy: "旧记录（未标注）",
};
type Preferences = {
  generation: number;
  personality: string;
  revision: number;
};
type Message = {
  id: string;
  content: string;
  role: string;
  personality: string;
  personality_version: number;
  source: string;
  created_at: string;
};
type DeleteIntent = { revision: number; requestKey: string } & (
  { all: true } | { archiveIds: string[] }
);
export function ConversationControls({
  disabled,
  onChange,
}: {
  disabled: boolean;
  onChange: () => Promise<void>;
}) {
  const [data, setData] = useState<{
      preferences: Preferences;
      archiveNext: number | null;
      archives: { id: string; generation: number; created_at: string }[];
    } | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [armed, setArmed] = useState(false),
    [history, setHistory] = useState<Message[]>([]),
    [next, setNext] = useState<number | null>(null),
    [generation, setGeneration] = useState<number | null>(null);
  const [managing, setManaging] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [deletion, setDeletion] = useState<DeleteIntent | null>(null),
    [notice, setNotice] = useState("");
  const operation = useRef(false);
  const archiveKey = useRef<string | null>(null);
  const refresh = async () => setData(await api("/conversations"));
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, []);
  async function change(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, body);
      await refresh();
      await onChange();
      setArmed(false);
      archiveKey.current = null;
      setHistory([]);
      setGeneration(null);
    } catch (e) {
      setError((e as Error).message);
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  async function read(g: number, before?: number) {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ items: Message[]; nextCursor: number | null }>(
        `/conversations/history?generation=${g}${before ? `&before=${before}` : ""}`,
      );
      setHistory((old) => (before ? [...r.items, ...old] : r.items));
      setNext(r.nextCursor);
      setGeneration(g);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function askDelete(scope: { all: true } | { archiveIds: string[] }) {
    if (!data || busy || disabled) return;
    setError("");
    setNotice("");
    setDeletion({
      ...scope,
      revision: data.preferences.revision,
      requestKey: crypto.randomUUID(),
    });
  }
  async function deleteArchives() {
    if (!deletion || busy || disabled || operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    let deleted = false;
    try {
      const result = await api<{ deletedArchives: number }>(
        "/conversations/delete",
        deletion,
      );
      deleted = true;
      const deletingSelected =
        "all" in deletion ||
        data?.archives.some(
          (a) =>
            a.generation === generation && deletion.archiveIds.includes(a.id),
        );
      if (deletingSelected) {
        setHistory([]);
        setGeneration(null);
        setNext(null);
      }
      setSelected([]);
      setDeletion(null);
      setNotice(`【系统提示】已删除 ${result.deletedArchives} 条归档对话。`);
      await refresh();
      await onChange();
    } catch (e) {
      setError(
        `${deleted ? "归档已删除，但刷新失败：" : "删除失败："}${(e as Error).message}`,
      );
      await refresh().catch(() => {});
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="conversation-controls">
      <p className="muted small-text">
        语气只改变表达；归档退出后续聊天上下文，历史可单独删除。长期记忆独立保留，删除历史不会自动撤回已发给模型的内容。
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {deletion && (
        <ConfirmDialog
          title={
            "all" in deletion
              ? "确认清空全部归档？"
              : deletion.archiveIds.length === 1
                ? "确认删除该条归档对话？删除后无法恢复"
                : `确认删除 ${deletion.archiveIds.length} 条归档对话？`
          }
          busy={busy}
          disabled={disabled}
          onConfirm={() => void deleteArchives()}
          onCancel={() => setDeletion(null)}
          confirmLabel="确认永久删除"
        >
          <p>
            {"all" in deletion
              ? "将删除所有已归档对话，包括尚未加载的历史页。"
              : "将永久删除所选归档内的全部消息。"}
            删除后无法恢复，当前活动对话保留。
          </p>
          <p>
            长期记忆独立保留；关联原消息会显示为来源已删除。历史备份和已经发送到模型的内容不会因此被删除。
          </p>
        </ConfirmDialog>
      )}
      {data && (
        <>
          <label>
            系统语气
            <select
              aria-label="系统语气"
              disabled={disabled || busy}
              value={data.preferences.personality}
              onChange={(e) =>
                void change("/conversations/personality", {
                  revision: data.preferences.revision,
                  personality: e.target.value,
                })
              }
            >
              {Object.entries(names)
                .filter(([k]) => k !== "legacy")
                .map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
          <button
            className="secondary"
            disabled={disabled || busy}
            onClick={() => setArmed(!armed)}
          >
            归档并开始新对话
          </button>
          {armed && (
            <div role="group" aria-label="确认归档">
              <p>
                归档当前对话，退出后续 AI
                上下文；历史和长期记忆保留。已发送的内容无法从模型端撤回。
              </p>
              <button
                disabled={busy || disabled}
                className="primary"
                onClick={() => {
                  archiveKey.current ??= crypto.randomUUID();
                  void change("/conversations/archive", {
                    revision: data.preferences.revision,
                    requestKey: archiveKey.current,
                  });
                }}
              >
                确认归档
              </button>
              <button className="secondary" onClick={() => setArmed(false)}>
                取消归档
              </button>
            </div>
          )}
          <details>
            <summary>查看全部对话历史</summary>
            <div className="archive-management">
              <button
                className="secondary"
                disabled={busy || disabled}
                onClick={() => {
                  setManaging(!managing);
                  setSelected([]);
                }}
              >
                {managing ? "退出批量管理" : "批量管理"}
              </button>
              {managing && (
                <button
                  className="danger-button"
                  disabled={busy || disabled || !selected.length}
                  onClick={() => askDelete({ archiveIds: selected })}
                >
                  删除所选（{selected.length}）
                </button>
              )}
              <button
                className="text-button"
                disabled={busy || disabled || !data.archives.length}
                onClick={() => askDelete({ all: true })}
              >
                清空全部归档
              </button>
            </div>
            <div className="conversation-history-options">
              <button
                className="secondary"
                disabled={busy || disabled}
                onClick={() => void read(data.preferences.generation)}
              >
                当前对话
              </button>
              {data.archives.map((a) => (
                <div className="archive-option" key={a.id}>
                  {managing && (
                    <label>
                      <input
                        type="checkbox"
                        aria-label={`选择归档 ${a.generation + 1}`}
                        checked={selected.includes(a.id)}
                        disabled={busy || disabled}
                        onChange={(e) =>
                          setSelected((old) =>
                            e.target.checked
                              ? [...old, a.id]
                              : old.filter((id) => id !== a.id),
                          )
                        }
                      />
                    </label>
                  )}
                  <button
                    key={a.id}
                    className="secondary"
                    disabled={busy || disabled}
                    onClick={() => void read(a.generation)}
                  >
                    归档 {a.generation + 1} ·{" "}
                    {new Date(a.created_at).toLocaleDateString()}
                  </button>
                  <button
                    className="text-button archive-delete"
                    aria-label={`删除归档 ${a.generation + 1}`}
                    disabled={busy || disabled}
                    onClick={() => askDelete({ archiveIds: [a.id] })}
                  >
                    删除
                  </button>
                </div>
              ))}
            </div>
            {data.archiveNext !== null && (
              <button
                className="secondary"
                disabled={busy || disabled}
                onClick={() => {
                  setBusy(true);
                  void api<typeof data>(
                    `/conversations?beforeGeneration=${data.archiveNext}`,
                  )
                    .then(
                      (r) =>
                        r &&
                        setData({
                          ...r,
                          archives: [...data.archives, ...r.archives],
                        }),
                    )
                    .catch((e) => setError(e.message))
                    .finally(() => setBusy(false));
                }}
              >
                加载更早归档
              </button>
            )}
            {generation !== null && (
              <>
                <p>对话 {generation + 1} · 历史只供查看，不重新发送给 AI。</p>
                {history.length === 0 && <p>这段对话暂无记录。</p>}
                {next !== null && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => void read(generation, next)}
                  >
                    加载更早消息
                  </button>
                )}
                {history.map((m) => (
                  <article className="conversation-history-item" key={m.id}>
                    <small>
                      {m.role === "user"
                        ? "宿主"
                        : m.source === "pet-ai"
                          ? "历史助手 · AI生成"
                          : m.source === "ai"
                            ? "AI生成"
                            : m.source === "system"
                              ? "系统通知"
                              : "旧记录"}{" "}
                      · {names[m.personality] ?? m.personality}{" "}
                      {m.personality_version ? `v${m.personality_version}` : ""}{" "}
                      · {new Date(m.created_at).toLocaleString()}
                    </small>
                    <p>{m.content}</p>
                  </article>
                ))}
              </>
            )}
          </details>
        </>
      )}
    </div>
  );
}
