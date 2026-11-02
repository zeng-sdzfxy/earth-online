import {
  BookOpen,
  LockKeyhole,
  Plus,
  Pencil,
  History,
  LoaderCircle,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { Modal } from "../ui/components.tsx";
import type { SkillDefinition } from "../shared.ts";
import type { PageProps } from "./contracts.ts";

type Editor = {
  node: SkillDefinition;
  originalKey: string | null;
  nodes: SkillDefinition[];
  revision: number;
};
type TreeVersion = {
  revision: number;
  createdAt: string;
  nodes: SkillDefinition[];
};
export function SkillsPage({
  data,
  busy,
  sectionTitle,
  dateTime,
  mutate,
  refresh,
}: PageProps & { refresh: () => Promise<void> }) {
  const [editor, setEditor] = useState<Editor | null>(null),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const [history, setHistory] = useState<TreeVersion[] | null>(null),
    [loadingHistory, setLoadingHistory] = useState(false);
  const request = useRef<{ json: string; key: string } | null>(null);
  const definition = ({
    key,
    name,
    description,
    prerequisites,
  }: SkillDefinition) => ({
    key,
    name,
    description,
    prerequisites: [...prerequisites],
  });
  const open = (node?: SkillDefinition) => {
    setError("");
    request.current = null;
    setEditor({
      node: node
        ? definition(node)
        : {
            key: `skill_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`,
            name: "",
            description: "",
            prerequisites: [],
          },
      originalKey: node?.key ?? null,
      nodes: data.skills.map(definition),
      revision: data.skillTreeRevision,
    });
  };
  const close = () => {
    if (!saving) {
      setEditor(null);
      setError("");
    }
  };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || saving) return;
    setSaving(true);
    setError("");
    const nodes = editor.originalKey
      ? editor.nodes.map((node) =>
          node.key === editor.originalKey ? editor.node : node,
        )
      : [...editor.nodes, editor.node];
    const payload = { nodes, revision: editor.revision },
      json = JSON.stringify(payload);
    if (request.current?.json !== json)
      request.current = { json, key: crypto.randomUUID() };
    try {
      await api("/skills/tree/configuration", {
        ...payload,
        requestKey: request.current.key,
      });
      await refresh();
      setEditor(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function showHistory() {
    setLoadingHistory(true);
    setError("");
    try {
      setHistory(await api<TreeVersion[]>("/skills/tree/history"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingHistory(false);
    }
  }
  const change = (patch: Partial<SkillDefinition>) =>
    setEditor(
      (current) =>
        current && { ...current, node: { ...current.node, ...patch } },
    );
  return (
    <>
      {sectionTitle(
        "把能力，连成路径。",
        "技能可自定义 · 熟练度由你自评。所有前置达到入门后，下一节点开放。",
        <button className="primary" onClick={() => open()} disabled={busy}>
          <Plus size={16} />
          新增技能
        </button>,
      )}
      <div className="skill-tree-toolbar">
        <span>
          配置版本 v{data.skillTreeRevision} · {data.skills.length} 个技能
        </span>
        <button
          className="secondary"
          onClick={() => void showHistory()}
          disabled={loadingHistory || busy}
        >
          <History size={16} />
          {loadingHistory ? "正在读取…" : "配置历史"}
        </button>
      </div>
      {error && !editor && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      <div className="skill-route">
        {data.skills.map((skill, i) => (
          <article
            className={`panel skill-card ${!skill.available ? "locked" : ""}`}
            key={skill.key}
          >
            <div className="skill-number">
              {skill.available ? (
                String(i + 1).padStart(2, "0")
              ) : (
                <LockKeyhole size={19} />
              )}
            </div>
            <div className="skill-body">
              <span className="eyebrow">
                自评 ·{" "}
                {skill.level
                  ? `熟练度 ${skill.level} / 5`
                  : skill.available
                    ? "可以开始探索"
                    : "等待前置技能"}
              </span>
              <h2>{skill.name}</h2>
              <p>{skill.description || "可以补充学习目标或实践方向。"}</p>
              <p className="skill-prerequisites">
                前置：
                {skill.prerequisites.length
                  ? skill.prerequisites
                      .map(
                        (key) =>
                          data.skills.find((node) => node.key === key)?.name ??
                          key,
                      )
                      .join("、")
                  : "无 · 独立起点"}
              </p>
              <div className="skill-pips">
                {[1, 2, 3, 4, 5].map((n) => (
                  <i className={skill.level >= n ? "filled" : ""} key={n} />
                ))}
              </div>
            </div>
            <div className="skill-actions">
              <label className="skill-select">
                自评等级
                <select
                  aria-label={`${skill.name}自评等级`}
                  disabled={!skill.available || busy || saving}
                  value={skill.level}
                  onChange={(e) =>
                    void mutate(
                      `/skills/${skill.key}`,
                      { level: Number(e.target.value) },
                      "技能熟练度已更新",
                    )
                  }
                >
                  {["尚未开始", "入门", "基础", "熟练", "进阶", "深入掌握"].map(
                    (label, index) => (
                      <option value={index} key={index}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <button
                className="secondary"
                aria-label={`编辑技能：${skill.name}`}
                onClick={() => open(skill)}
                disabled={busy || saving}
              >
                <Pencil size={14} />
                编辑定义
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="info-note">
        <BookOpen size={18} />
        <span>
          可添加独立分支或多个前置。编辑保留已有技能与自评等级；不额外发放经验或系统币，不代表专业认证。保存会检查循环与已掌握技能的前置条件。
        </span>
      </div>
      {editor && (
        <Modal
          title={editor.originalKey ? "编辑技能定义" : "新增技能"}
          onClose={close}
        >
          <form onSubmit={(event) => void save(event)} className="skill-editor">
            <p className="form-hint">
              基于配置 v{editor.revision}{" "}
              编辑。只修改定义，自评等级保持；已有技能不能删除或替换标识。
            </p>
            <label>
              技能名称
              <input
                value={editor.node.name}
                onChange={(e) => change({ name: e.target.value })}
                required
                maxLength={60}
                disabled={saving}
              />
            </label>
            <label>
              技能标识
              <input
                value={editor.node.key}
                aria-label="技能标识"
                aria-describedby="skill-key-hint"
                onChange={(e) => change({ key: e.target.value })}
                readOnly={!!editor.originalKey}
                required
                pattern="[a-z][a-z0-9_]{0,47}"
                maxLength={48}
                disabled={saving}
              />
              <small id="skill-key-hint">
                小写英文字母开头，可含数字和下划线。保存后保持不变。
              </small>
            </label>
            <label>
              学习说明
              <textarea
                value={editor.node.description}
                aria-label="学习说明"
                onChange={(e) => change({ description: e.target.value })}
                maxLength={500}
                rows={3}
                disabled={saving}
              />
            </label>
            <fieldset disabled={saving}>
              <legend>前置技能（最多10项）</legend>
              <p className="form-hint">
                不选表示独立起点；已掌握的技能新增前置时，前置必须已经入门。
              </p>
              <div className="skill-dependency-options">
                {editor.nodes
                  .filter((node) => node.key !== editor.node.key)
                  .map((node) => (
                    <label key={node.key}>
                      <input
                        type="checkbox"
                        checked={editor.node.prerequisites.includes(node.key)}
                        onChange={(e) =>
                          change({
                            prerequisites: e.target.checked
                              ? [...editor.node.prerequisites, node.key]
                              : editor.node.prerequisites.filter(
                                  (key) => key !== node.key,
                                ),
                          })
                        }
                      />
                      <span>
                        {node.name}
                        <small>{node.key}</small>
                      </span>
                    </label>
                  ))}
              </div>
            </fieldset>
            {error && (
              <p role="alert" className="error-message">
                {error}
              </p>
            )}
            {data.skillTreeRevision !== editor.revision && (
              <p role="status">
                配置已更新。请取消并重新打开编辑，保留的输入不会自动覆盖新版。
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={close}
                disabled={saving}
              >
                取消
              </button>
              <button className="primary" disabled={saving}>
                {saving && <LoaderCircle size={16} className="spin" />}保存技能
              </button>
            </div>
          </form>
        </Modal>
      )}
      {history && (
        <Modal title="技能配置历史" onClose={() => setHistory(null)}>
          <p className="form-hint">
            v0
            是原始模板。以下为保存的配置快照，熟练度独立保存；这里只查看，不回滚当前配置。
          </p>
          {history.length ? (
            history.map((version) => (
              <details className="skill-version" key={version.revision}>
                <summary>
                  v{version.revision} · {version.nodes.length} 个技能 ·{" "}
                  {dateTime(version.createdAt)}
                </summary>
                <ul>
                  {version.nodes.map((node) => (
                    <li key={node.key}>
                      <strong>{node.name}</strong> · {node.key}
                      <p>{node.description}</p>
                      <small>
                        前置：
                        {node.prerequisites.length
                          ? node.prerequisites
                              .map(
                                (key) =>
                                  version.nodes.find((n) => n.key === key)
                                    ?.name ?? key,
                              )
                              .join("、")
                          : "无"}
                      </small>
                    </li>
                  ))}
                </ul>
              </details>
            ))
          ) : (
            <p>还没有编辑记录。添加或编辑技能后，会在这里保留配置快照。</p>
          )}
        </Modal>
      )}
    </>
  );
}
