import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { Modal } from "../ui/components.tsx";
import type {
  AttributeDefinition,
  AttributeDefinitionInput,
  AttributeDefinitionState,
} from "./contracts.ts";
import "./definitions.css";
const inputOf = (d: AttributeDefinition): AttributeDefinitionInput => ({
  key: d.key,
  name: d.name,
  short: d.short,
  description: d.description,
  unit: d.unit,
  parent: d.parent,
  method: d.method,
  order: d.order,
  active: d.active,
});
export function AttributeDefinitionPanel({
  onChanged,
}: {
  onChanged: () => Promise<void>;
}) {
  const [state, setState] = useState<AttributeDefinitionState | null>(null),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [history, setHistory] = useState<AttributeDefinition[] | null>(null);
  const [editor, setEditor] = useState<{
    input: AttributeDefinitionInput;
    revision: number;
    requestKey: string;
    builtin: boolean;
  } | null>(null);
  const closeEditor = useCallback(() => {
    if (!saving) setEditor(null);
  }, [saving]);
  const closeHistory = useCallback(() => setHistory(null), []);
  async function load() {
    const next = await api<AttributeDefinitionState>("/attributes/definitions");
    setState(next);
    return next;
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  const change = (patch: Partial<AttributeDefinitionInput>) =>
    setEditor(
      (e) =>
        e && {
          ...e,
          input: { ...e.input, ...patch },
          requestKey: crypto.randomUUID(),
        },
    );
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editor || saving) return;
    setSaving(true);
    setError("");
    try {
      await api("/attributes/definitions", {
        revision: editor.revision,
        requestKey: editor.requestKey,
        definition: editor.input,
      });
      await load();
      await onChanged();
      setEditor(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="panel definition-panel">
      <summary>
        管理主属性定义{" "}
        <span className="muted">稳定标识 · 版本历史 · 私有手动维度</span>
      </summary>
      <p className="muted">
        原11项保留原规则和关联，可改显示名称/说明/排序；新主属性为私有0–100整数自评，不进入AI、任务或奖励。任意原单位指标请使用下方身体/专业子维度。
      </p>
      <div className="definition-actions">
        <button
          className="secondary"
          disabled={!state}
          onClick={() => {
            setError("");
            setEditor({
              input: {
                key: `custom_${crypto.randomUUID()}`,
                name: "",
                short: "",
                description: "",
                unit: "分",
                parent: null,
                method: "本人主观自评（0–100整数），未经标准化测量",
                order: state!.definitions.length,
                active: true,
              },
              revision: state!.revision,
              requestKey: crypto.randomUUID(),
              builtin: false,
            });
          }}
        >
          新增主属性
        </button>
        <button
          className="secondary"
          onClick={() =>
            void load()
              .then(() => setError(""))
              .catch((e) => setError(e.message))
          }
        >
          重新加载定义
        </button>
      </div>
      {error && !editor && <p role="alert">{error}</p>}
      {!state && <p>正在加载定义；失败时可重新加载。</p>}
      <div className="definition-list">
        {state?.definitions.map((d) => (
          <article className="definition-row" key={d.key}>
            <div>
              <strong>{d.name}</strong>{" "}
              <span className="tag">
                {d.builtin ? "内置协议" : "私有手动"} · v{d.version} ·{" "}
                {d.active ? "启用" : "停用"}
              </span>
              <small>
                {d.key} · {d.unit} · 顺序{d.order}
              </small>
              <p>{d.method}</p>
            </div>
            <div className="definition-actions">
              <button
                className="secondary"
                onClick={() => {
                  setError("");
                  setEditor({
                    input: inputOf(d),
                    revision: state.revision,
                    requestKey: crypto.randomUUID(),
                    builtin: d.builtin,
                  });
                }}
                aria-label={`修订主属性：${d.name}`}
              >
                修订定义
              </button>
              <button
                className="secondary"
                aria-label={`定义历史：${d.name}`}
                onClick={() =>
                  void api<AttributeDefinition[]>(
                    `/attributes/definitions/${encodeURIComponent(d.key)}/history`,
                  )
                    .then(setHistory)
                    .catch((e) => setError(e.message))
                }
              >
                定义历史
              </button>
            </div>
          </article>
        ))}
      </div>
      {editor && (
        <Modal
          title={editor.builtin ? "修订内置主属性显示" : "编辑私有主属性定义"}
          onClose={closeEditor}
        >
          <form className="definition-form" onSubmit={save}>
            <p className="muted definition-key">
              稳定标识：{editor.input.key} · 单位：分 · 无父级 · 0–100整数
            </p>
            <label>
              主属性名称
              <input
                required
                maxLength={32}
                aria-label="主属性名称"
                value={editor.input.name}
                onChange={(e) => change({ name: e.target.value })}
              />
            </label>
            <label>
              显示短名
              <input
                required
                maxLength={8}
                aria-label="显示短名"
                value={editor.input.short}
                onChange={(e) => change({ short: e.target.value })}
              />
            </label>
            <label>
              属性说明
              <textarea
                maxLength={500}
                aria-label="属性说明"
                value={editor.input.description}
                onChange={(e) => change({ description: e.target.value })}
              />
            </label>
            <label>
              自评方法
              <textarea
                required
                maxLength={240}
                disabled={editor.builtin}
                aria-label="自评方法"
                value={editor.input.method}
                onChange={(e) => change({ method: e.target.value })}
              />
            </label>
            <label>
              显示顺序
              <input
                type="number"
                min={0}
                max={999}
                step={1}
                required
                aria-label="显示顺序"
                value={editor.input.order}
                onChange={(e) => change({ order: Number(e.target.value) })}
              />
            </label>
            <label className="definition-checkbox">
              <input
                type="checkbox"
                aria-label="启用属性（停用保留历史）"
                checked={editor.input.active}
                disabled={editor.builtin}
                onChange={(e) => change({ active: e.target.checked })}
              />
              启用属性（停用保留历史）
            </label>
            <p className="muted">
              {editor.builtin
                ? "内置评分方法和启用状态固定，保持原问卷、历史和任务/账本关联。"
                : "方法变化后当前值保持未知直到新记录；旧方法留在历史，不跨方法连线。新属性及说明不会发送给AI。"}{" "}
              名称变化不代表能力变化。定义只追加版本，无删除。
            </p>
            {error && (
              <div role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    void load()
                      .then((next) => {
                        setEditor(
                          (e) =>
                            e && {
                              ...e,
                              revision: next.revision,
                              requestKey: crypto.randomUUID(),
                            },
                        );
                        setError(
                          "已加载最新定义，保留当前草稿；请核对其他页面修改后再保存。",
                        );
                      })
                      .catch((e) => setError(e.message))
                  }
                >
                  加载最新定义（保留草稿）
                </button>
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                disabled={saving}
                onClick={() => setEditor(null)}
              >
                取消
              </button>
              <button className="primary" disabled={saving}>
                {saving ? "正在保存…" : "保存主属性定义"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {history && (
        <Modal title="主属性定义历史" onClose={closeHistory}>
          <p className="muted">
            以下是配置修订时间，不是能力评估时间；旧记录不追补关联。
          </p>
          {history.map((d) => (
            <article className="definition-version" key={d.version}>
              <strong>
                v{d.version} · {d.name} · {d.active ? "启用" : "停用"}
              </strong>
              <p>{d.createdAt}</p>
              <p>
                短名：{d.short} · 顺序：{d.order} · 单位：{d.unit} · 父级：无
              </p>
              <p>{d.method}</p>
              <p>{d.description || "无补充说明"}</p>
              <small>{d.key}</small>
            </article>
          ))}
        </Modal>
      )}
    </details>
  );
}
