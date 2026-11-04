import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import {
  bugStatusLabels,
  type BugFields,
  type BugStatus,
  type BugAttachmentInput,
  type BugTicket,
  type BugTicketList,
} from "./contracts.ts";
import "./bug-tickets.css";
const empty = (): BugFields => ({
  title: "",
  steps: "",
  expected: "",
  actual: "",
  appVersion: "",
  environment: "",
  redactedLog: "",
});
const labels: Record<keyof BugFields, string> = {
  title: "问题标题",
  steps: "复现步骤",
  expected: "预期结果",
  actual: "实际结果",
  appVersion: "本人填报版本",
  environment: "本人填报环境",
  redactedLog: "手动脱敏日志（可选）",
};
const max: Record<keyof BugFields, number> = {
  title: 160,
  steps: 4000,
  expected: 2000,
  actual: 2000,
  appVersion: 120,
  environment: 500,
  redactedLog: 4000,
};
function Fields({
  value,
  onChange,
  disabled,
}: {
  value: BugFields;
  onChange: (v: BugFields) => void;
  disabled: boolean;
}) {
  return (
    <div className="bug-ticket-fields">
      {(Object.keys(labels) as (keyof BugFields)[]).map((key) => (
        <label key={key}>
          {labels[key]}
          {key === "title" || key === "appVersion" || key === "environment" ? (
            <input
              aria-label={labels[key]}
              value={value[key]}
              required
              maxLength={max[key]}
              minLength={key === "title" ? 3 : 1}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            />
          ) : (
            <textarea
              aria-label={labels[key]}
              value={value[key]}
              required={key !== "redactedLog"}
              maxLength={max[key]}
              minLength={key === "steps" ? 3 : key === "redactedLog" ? 0 : 1}
              rows={key === "steps" ? 4 : 3}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            />
          )}
        </label>
      ))}
    </div>
  );
}
type LocalFile = BugAttachmentInput & { byteLength: number };
export function BugTicketsPanel({ timezone }: { timezone: string }) {
  const [meta, setMeta] = useState<BugTicketList | null>(null),
    [draft, setDraft] = useState<BugFields>(empty),
    [files, setFiles] = useState<LocalFile[]>([]),
    [consent, setConsent] = useState(false),
    [mediaConsent, setMediaConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false),
    [error, setError] = useState("");
  const [active, setActive] = useState<BugTicket | null>(null),
    [edit, setEdit] = useState<{
      fields: BugFields;
      note: string;
      revision: number;
    } | null>(null),
    [editConsent, setEditConsent] = useState(false),
    [editMedia, setEditMedia] = useState(false);
  const [status, setStatus] = useState<BugStatus>("investigating"),
    [reason, setReason] = useState(""),
    [pending, setPending] = useState<{
      id: string;
      revision: number;
      status: BugStatus;
      note: string;
    } | null>(null);
  const retry = useRef<{ json: string; key: string } | null>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const createRetry = useRef<{ json: string; key: string } | null>(null);
  const stamp = (s: string) =>
    new Date(s).toLocaleString("zh-CN", { timeZone: timezone, hour12: false });
  const load = useCallback(async () => {
    const m = await api<BugTicketList>("/bug-tickets");
    setMeta(m);
    setDraft((d) => ({ ...d, appVersion: d.appVersion || m.suggestedVersion }));
    return m;
  }, []);
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [load]);
  async function run(operation: unknown) {
    const json = JSON.stringify(operation),
      ref =
        (operation as { kind: string }).kind === "create" ? createRetry : retry;
    if (ref.current?.json !== json)
      ref.current = { json, key: crypto.randomUUID() };
    return api<{ id: string; revision: number }>("/bug-tickets", {
      operation,
      requestKey: ref.current.key,
    });
  }
  async function upload(selected: FileList | null) {
    if (!selected) return;
    setReading(true);
    setError("");
    try {
      const incoming = [...selected];
      if (files.length + incoming.length > 3) throw Error("每单最多3个附件");
      if (
        incoming.some((f) => !f.size || f.size > 262144) ||
        files.reduce((n, f) => n + f.byteLength, 0) +
          incoming.reduce((n, f) => n + f.size, 0) >
          524288
      )
        throw Error("每个附件须为非空且最多256KiB，每单合计最多512KiB");
      const next: LocalFile[] = [];
      for (const f of incoming) {
        const mediaType = /\.png$/i.test(f.name)
          ? "image/png"
          : /\.(txt|log)$/i.test(f.name)
            ? "text/plain"
            : null;
        if (!mediaType) throw Error("仅支持PNG截图或UTF-8 txt/log附件");
        const bytes = new Uint8Array(await f.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        next.push({
          name: f.name,
          mediaType,
          base64: btoa(binary),
          byteLength: f.size,
        });
      }
      setFiles((v) => [...v, ...next]);
      setMediaConsent(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取附件失败，请重试");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    if (busy || reading) return;
    setBusy(true);
    setError("");
    try {
      const r = await run({
        kind: "create",
        fields: draft,
        attachments: files.map(({ name, mediaType, base64 }) => ({
          name,
          mediaType,
          base64,
        })),
        consent,
        mediaConsent,
      });
      const ticket = await api<BugTicket>("/bug-tickets/" + r.id);
      setActive(ticket);
      await load();
      setDraft({
        ...empty(),
        appVersion: meta?.suggestedVersion ?? draft.appVersion,
      });
      setFiles([]);
      setConsent(false);
      setMediaConsent(false);
      setEdit(null);
      setReason("");
      createRetry.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存未完成，请重试原请求");
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    if (busy || edit) return;
    setBusy(true);
    setError("");
    try {
      setActive(await api<BugTicket>("/bug-tickets/" + id));
      setReason("");
      setStatus("investigating");
      retry.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取工单失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await load();
      if (active) {
        const ticket = await api<BugTicket>("/bug-tickets/" + active.id);
        setActive(ticket);
        setEdit((v) => (v ? { ...v, revision: ticket.revision } : null));
        setEditConsent(false);
        setEditMedia(false);
      }
      retry.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function revise(e: FormEvent) {
    e.preventDefault();
    if (!edit || !active || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await run({
        kind: "revise",
        id: active.id,
        revision: edit.revision,
        fields: edit.fields,
        note: edit.note,
        consent: editConsent,
        mediaConsent: editMedia,
      });
      setActive(await api<BugTicket>("/bug-tickets/" + r.id));
      await load();
      setEdit(null);
      setEditConsent(false);
      setEditMedia(false);
      retry.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "修订失败，草稿保留");
    } finally {
      setBusy(false);
    }
  }
  async function changeStatus() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await run({ kind: "status", ...pending });
      setActive(await api<BugTicket>("/bug-tickets/" + r.id));
      await load();
      setPending(null);
      setReason("");
      retry.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "状态记录失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  const needsMedia = files.length > 0 || !!draft.redactedLog.trim();
  return (
    <section
      className="panel bug-tickets-panel"
      aria-labelledby="bug-tickets-heading"
    >
      <div className="panel-heading">
        <div>
          <div className="eyebrow">BUG / REPRODUCE & KEEP A RECORD</div>
          <h2 id="bug-tickets-heading">BUG工单与本人处理记录</h2>
        </div>
        <button
          className="secondary"
          disabled={busy || reading}
          onClick={() => void refresh()}
        >
          加载最新工单（保留修订草稿）
        </button>
      </div>
      <p>
        仅保存在本服务器，未发送开发者。处理状态由本人记录，不代表开发者已接收、修复或验收。不自动抓取日志、截图或私人成长档案。
      </p>
      {error && (
        <div className="bug-ticket-error" role="alert">
          {error}
          <p>
            未保存的选择与草稿保留。版本变化时先加载最新工单，核对保留草稿后重新确认；请求结果不确定时可重试原请求。
          </p>
        </div>
      )}
      {!meta && !error && <p role="status">正在读取工单目录…</p>}
      <details className="bug-ticket-create" open={!active}>
        <summary>新建一份BUG工单</summary>
        <form onSubmit={create}>
          <fieldset disabled={busy || reading || !meta}>
            <Fields
              value={draft}
              disabled={busy || reading}
              onChange={(v) => {
                setDraft(v);
                setConsent(false);
                setMediaConsent(false);
              }}
            />
            <label>
              选择自愿附件
              <input
                ref={fileInput}
                type="file"
                accept="image/png,.png,text/plain,.txt,.log"
                multiple
                onChange={(e) => void upload(e.target.files)}
              />
            </label>
            <p className="muted">
              最多3个PNG或UTF-8
              txt/log，每个256KiB、合计512KiB。附件原字节和图片元数据会被保留，请先在本地去除隐私；本系统无法保证识别图片或全部非标准密钥。
            </p>
            {files.map((f, i) => (
              <div className="bug-ticket-file" key={i}>
                <p>
                  {f.name} · {f.byteLength}字节 · 尚未上传
                </p>
                {f.mediaType === "image/png" && (
                  <details>
                    <summary>查看本次截图（未上传）</summary>
                    <img
                      src={`data:image/png;base64,${f.base64}`}
                      alt={f.name}
                    />
                  </details>
                )}
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setFiles((v) => v.filter((_, n) => n !== i));
                    setMediaConsent(false);
                  }}
                >
                  移除本次选择：{f.name}
                </button>
              </div>
            ))}
            <label className="bug-ticket-check">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>我确认仅在本服务器保存这份工单正文</span>
            </label>
            {needsMedia && (
              <label className="bug-ticket-check">
                <input
                  type="checkbox"
                  checked={mediaConsent}
                  onChange={(e) => setMediaConsent(e.target.checked)}
                />
                <span>
                  我已检查日志、附件内容与元数据并脱敏，同意仅本服务器保存
                </span>
              </label>
            )}
            <p>
              不提交密码、token、密钥或个人完整档案。常见凭证检测会拒绝保存，不是自动全面脱敏。原附件创建后冻结，后续修订不删除旧正文或附件。
            </p>
            <button
              className="primary"
              disabled={
                busy || reading || !consent || (needsMedia && !mediaConsent)
              }
            >
              保存本地BUG工单
            </button>
          </fieldset>
        </form>
      </details>
      <div className="bug-ticket-list">
        <h3>我的结构化工单（{meta?.tickets.length ?? 0} / 50）</h3>
        {!meta?.tickets.length && (
          <p>还没有结构化工单。原简短反馈在下方独立保留。</p>
        )}
        {meta?.tickets.map((t) => (
          <button
            key={t.id}
            className="secondary"
            disabled={busy || reading || !!edit}
            onClick={() => void open(t.id)}
          >
            {t.title} · {bugStatusLabels[t.status]} · v{t.revision} ·{" "}
            {t.id.slice(0, 8)}
          </button>
        ))}
      </div>
      {active && (
        <article className="bug-ticket-detail">
          <header>
            <span className="tag">
              本人记录 · {bugStatusLabels[active.status]} · v{active.revision}
            </span>
            <h3>{active.fields.title}</h3>
            <p>
              工单 {active.id} · 创建 {stamp(active.createdAt)} · 未发送开发者
            </p>
          </header>
          <div className="bug-ticket-reproduction">
            <section>
              <h4>复现步骤</h4>
              <p>{active.fields.steps}</p>
            </section>
            <section>
              <h4>预期结果</h4>
              <p>{active.fields.expected}</p>
            </section>
            <section>
              <h4>实际结果</h4>
              <p>{active.fields.actual}</p>
            </section>
          </div>
          <p>
            本人填报版本：{active.fields.appVersion}；本人填报环境：
            {active.fields.environment}。这些是本人描述，不是已验证的发布版本。
          </p>
          {active.fields.redactedLog && (
            <details>
              <summary>查看本次保存的手动日志</summary>
              <pre>{active.fields.redactedLog}</pre>
            </details>
          )}
          <details>
            <summary>
              原附件（{active.attachments.length}个，创建时冻结）
            </summary>
            {active.attachments.map((f) => (
              <div className="bug-ticket-file" key={f.id}>
                <a
                  className="secondary"
                  download
                  href={`/api/bug-tickets/${active.id}/attachments/${f.id}`}
                >
                  下载附件：{f.name}
                </a>
                <p>
                  {f.mediaType} · {f.byteLength}字节
                </p>
                <small>校验值 {f.sha256}</small>
              </div>
            ))}
          </details>
          {!edit ? (
            <button
              className="secondary"
              disabled={busy || active.revision >= 20}
              onClick={() => {
                setEdit({
                  fields: { ...active.fields },
                  note: "",
                  revision: active.revision,
                });
                setEditConsent(false);
                setEditMedia(false);
                setError("");
              }}
            >
              修正复现内容
            </button>
          ) : (
            <form className="bug-ticket-editor" onSubmit={revise}>
              <h4>修订草稿 · 基于v{edit.revision}</h4>
              <Fields
                value={edit.fields}
                disabled={busy}
                onChange={(v) => {
                  setEdit({ ...edit, fields: v });
                  setEditConsent(false);
                  setEditMedia(false);
                }}
              />
              <label>
                修订原因
                <textarea
                  required
                  maxLength={1000}
                  disabled={busy}
                  value={edit.note}
                  onChange={(e) => setEdit({ ...edit, note: e.target.value })}
                />
              </label>
              <label className="bug-ticket-check">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={editConsent}
                  onChange={(e) => setEditConsent(e.target.checked)}
                />
                <span>我确认保存这次正文修订，旧版仍保留</span>
              </label>
              {edit.fields.redactedLog && (
                <label className="bug-ticket-check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={editMedia}
                    onChange={(e) => setEditMedia(e.target.checked)}
                  />
                  <span>我已检查本次日志并脱敏，同意仅本服务器保存</span>
                </label>
              )}
              <div className="bug-ticket-actions">
                <button
                  className="primary"
                  disabled={
                    busy ||
                    !editConsent ||
                    (!!edit.fields.redactedLog && !editMedia)
                  }
                >
                  保存正文修订
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => setEdit(null)}
                >
                  取消本次修订
                </button>
              </div>
            </form>
          )}
          <form
            className="bug-ticket-status"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy)
                setPending({
                  id: active.id,
                  revision: active.revision,
                  status,
                  note: reason,
                });
            }}
          >
            <h4>记录本人的处理状态</h4>
            <label>
              本人处理状态
              <select
                aria-label="本人处理状态"
                disabled={busy || !!edit}
                value={status}
                onChange={(e) => setStatus(e.target.value as BugStatus)}
              >
                {Object.entries(bugStatusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              处理原因
              <textarea
                required
                maxLength={1000}
                value={reason}
                disabled={busy || !!edit}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button
              className="secondary"
              disabled={
                busy ||
                !!edit ||
                !reason.trim() ||
                status === active.status ||
                (active.revision >= 20 && status !== "closed")
              }
            >
              记录本人状态
            </button>
          </form>
          <details className="bug-ticket-history">
            <summary>版本与处理时间线（{active.versions.length}条）</summary>
            {active.versions.map((v) => (
              <div className="bug-ticket-version" key={v.revision}>
                <h4>
                  v{v.revision} · {bugStatusLabels[v.status]} ·{" "}
                  {stamp(v.createdAt)}
                </h4>
                <p>{v.note}</p>
                <p>
                  记录时schema {v.schemaVersion} ·{" "}
                  {v.consent
                    ? `正文已确认；本次日志/附件确认：${v.consent.media ? "是" : "无新增媒体确认"}`
                    : "状态操作，无新增正文/媒体授权"}
                </p>
                <details>
                  <summary>查看v{v.revision}原正文</summary>
                  <pre>{JSON.stringify(v.fields, null, 2)}</pre>
                </details>
              </div>
            ))}
          </details>
          <p className="muted">
            最多50份工单、每单20次常规版本；达到版本上限仍可最后关闭一次，不能继续重开。附件总量8MiB。所有状态仅为本人记录，旧版/原附件不因修订而删除。
          </p>
        </article>
      )}
      {pending && (
        <ConfirmDialog
          title="记录本人的处理状态"
          confirmLabel="确认记录状态"
          busy={busy}
          onCancel={() => {
            setPending(null);
            setError("");
          }}
          onConfirm={() => void changeStatus()}
        >
          <p>
            将本人的状态标记为“{bugStatusLabels[pending.status]}”，基于v
            {pending.revision}，原版本保留。
          </p>
          <p>{pending.note}</p>
          <p>这不表示开发者接收、修复或验收，也不会外发工单。</p>
          {error && <p role="alert">{error}。取消弹框后可加载最新工单核对。</p>}
        </ConfirmDialog>
      )}
    </section>
  );
}
