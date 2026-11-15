import { useRef, useState } from "react";
import { api, ApiError } from "../api.ts";
import { ATTRIBUTES } from "../shared.ts";
export interface GrowthValue {
  points: Record<string, number>;
  proposalId?: string;
}
export function GrowthAllocation({
  value,
  primary,
  total,
  title,
  description = "",
  minutes = 30,
  prefix = "成长方向",
  disabled = false,
  fixedDirections = false,
  suggest = true,
  onChange,
}: {
  value?: GrowthValue;
  primary: string;
  total: number;
  title: string;
  description?: string;
  minutes?: number;
  prefix?: string;
  disabled?: boolean;
  fixedDirections?: boolean;
  suggest?: boolean;
  onChange: (value: GrowthValue) => void;
}) {
  const points = value?.points ?? { [primary]: total },
    keys = Object.keys(points),
    sum = Object.values(points).reduce((a, b) => a + b, 0);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reason, setReason] = useState("");
  const request = useRef<{ signature: string; key: string } | null>(null),
    locked = useRef(false);
  const context = {
      kind: "allocation",
      title,
      description,
      minutes,
      total,
      attributes: keys,
    },
    signature = JSON.stringify(context),
    latest = useRef(signature);
  latest.current = signature;
  async function ask() {
    if (locked.current) return;
    if (title.trim().length < 2 || !keys.length) {
      setError("先填写至少2字的行动名称并选择成长方向。");
      return;
    }
    locked.current = true;
    setBusy(true);
    setError("");
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() };
    try {
      const r = await api<{ id: string; status: string }>("/actions/generate", {
        ...context,
        requestKey: request.current.key,
      });
      if (r.status !== "pending") {
        request.current = null;
        throw new Error("分配评估未完成，请再次提交；未采用默认分配。");
      }
      const state = await api<{
        proposals: {
          id: string;
          snapshot: {
            result: { points: Record<string, number>; reason: string };
          };
        }[];
      }>("/actions");
      const p = state.proposals.find((p) => p.id === r.id);
      if (!p) throw new Error("建议未加载，请重试");
      if (latest.current !== signature)
        throw new Error("任务内容或总分已变化，旧建议未应用，请重新评估。");
      onChange({ points: p.snapshot.result.points, proposalId: r.id });
      setReason(p.snapshot.result.reason);
      request.current = null;
    } catch (e) {
      if (e instanceof ApiError && [400, 409, 502, 503].includes(e.status))
        request.current = null;
      setError((e as Error).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <fieldset className="growth-allocation">
      <legend>{prefix}（可多选）</legend>
      <div className="personal-days">
        {ATTRIBUTES.map((a) => (
          <label key={a.key}>
            <input
              aria-label={`${prefix}选择：${a.name}`}
              type="checkbox"
              checked={keys.includes(a.key)}
              disabled={disabled || busy || fixedDirections}
              onChange={() => {
                const next = { ...points };
                if (Object.hasOwn(next, a.key)) delete next[a.key];
                else next[a.key] = 0;
                onChange({ points: next });
                setReason("");
              }}
            />
            {a.name}
          </label>
        ))}
      </div>
      <div className="growth-point-grid">
        {keys.map((k) => (
          <label key={k}>
            {ATTRIBUTES.find((a) => a.key === k)?.name}练习点
            <input
              aria-label={`${prefix}分配：${ATTRIBUTES.find((a) => a.key === k)?.name}`}
              type="number"
              min={0}
              max={total}
              step={1}
              value={points[k]}
              disabled={disabled || busy}
              onChange={(e) =>
                onChange({
                  points: { ...points, [k]: Number(e.target.value) },
                  proposalId: value?.proposalId,
                })
              }
            />
          </label>
        ))}
      </div>
      <p className={sum !== total || !keys.length ? "personal-error" : ""}>
        本次总练习点 {total}，当前分配合计 {sum}
        。允许0分；各项须为非负整数且总和相等。EXP和金币不会因多选增加。
      </p>
      {suggest && (
        <button
          type="button"
          className="secondary"
          disabled={disabled || busy || !keys.length}
          onClick={() => void ask()}
        >
          {busy ? "正在分析分配…" : "请AI建议练习点分配"}
        </button>
      )}
      {reason && <p>AI分配依据：{reason}</p>}
      {error && (
        <p role="alert" className="personal-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
export function TaskGrowthEditor({
  taskId,
  title,
  initial,
  frozen,
  minutes = 30,
  disabled,
  onSaved,
}: {
  taskId: string;
  title: string;
  initial?: {
    points: Record<string, number>;
    total: number;
    source: string;
    version: number;
    basis?: unknown;
  };
  frozen?: boolean;
  minutes?: number;
  disabled?: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<GrowthValue | undefined>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  if (!initial) return null;
  const basis = initial.basis as
    | {
        proposalId?: string;
        reason?: string;
        recommendedPoints?: Record<string, number>;
        model?: { model?: string };
      }
    | null
    | undefined;
  return (
    <details
      className="task-growth-editor"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement)
          e.preventDefault();
      }}
    >
      <summary>
        查看/调整成长方向<span className="sr-only">：{title}</span>
      </summary>
      <p>
        {frozen
          ? "已有完成或撤销历史，分配已冻结。"
          : "保存分配仅影响此未完成任务；日程未来实例在安排中编辑。"}
        分配方式：
        {initial.source === "ai"
          ? "AI建议"
          : initial.source === "legacy_single"
            ? "原单方向规则"
            : initial.source === "manual_with_ai_reference"
              ? "参考AI后手动调整"
              : "本人手动分配"}
      </p>
      {basis?.recommendedPoints && (
        <details>
          <summary>AI原建议与分配依据</summary>
          <p>
            {Object.entries(basis.recommendedPoints)
              .map(
                ([k, v]) =>
                  `${ATTRIBUTES.find((a) => a.key === k)?.name ?? k} ${v}`,
              )
              .join("、")}
          </p>
          <p>{basis.reason}</p>
          {basis.model?.model && <p>模型：{basis.model.model}</p>}
        </details>
      )}
      <GrowthAllocation
        value={
          draft ?? {
            points: initial.points,
            ...(basis?.proposalId ? { proposalId: basis.proposalId } : {}),
          }
        }
        primary={Object.keys(initial.points)[0]}
        total={initial.total}
        title={title}
        minutes={minutes}
        prefix={`任务${title}方向`}
        disabled={disabled || busy || frozen}
        onChange={setDraft}
      />
      {!frozen && (
        <button
          type="button"
          className="secondary"
          disabled={disabled || busy || !draft}
          onClick={async () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              await api(`/tasks/${taskId}/growth`, {
                ...draft,
                expectedVersion: initial.version,
              });
              setDraft(undefined);
              await onSaved();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          保存此任务的分配
        </button>
      )}
      {error && (
        <p role="alert" className="personal-error">
          {error}
        </p>
      )}
    </details>
  );
}
