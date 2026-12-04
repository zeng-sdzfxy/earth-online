import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  LoaderCircle,
  PencilLine,
  Receipt,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import {
  expenseCategories,
  expenseCategoryLabel,
  type ExpenseCategoryKey,
} from "./categories.ts";
import type {
  ExpenseClassificationSuggestion,
  ExpenseMonth,
  ExpenseRecord,
} from "./contracts.ts";
import "./expenses.css";
import "../awakening-preview/preview-utilities.css";

interface ExpensePageProps {
  timezone: string;
}

interface Draft {
  amount: string;
  description: string;
  localDate: string;
  categoryKey: ExpenseCategoryKey | "";
}

function localToday(timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatMoney(amountFen: number) {
  const yuan = Math.floor(amountFen / 100).toLocaleString("zh-CN");
  const fen = String(amountFen % 100).padStart(2, "0");
  return `¥${yuan}.${fen}`;
}

function amountToFen(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function moveMonth(month: string, difference: number) {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value - 1 + difference, 1, 12));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function displayDay(date: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "UTC",
    dateStyle: "full",
  }).format(new Date(`${date}T12:00:00.000Z`));
}

function freshDraft(timezone: string): Draft {
  return {
    amount: "",
    description: "",
    localDate: localToday(timezone),
    categoryKey: "",
  };
}

export function ExpensePage({ timezone }: ExpensePageProps) {
  const [month, setMonth] = useState(() => localToday(timezone).slice(0, 7));
  const [category, setCategory] = useState<
    ExpenseCategoryKey | "unclassified" | null
  >(null);
  const [data, setData] = useState<ExpenseMonth | null>(null);
  const [draft, setDraft] = useState<Draft>(() => freshDraft(timezone));
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [aiTarget, setAiTarget] = useState<ExpenseRecord | null>(null);
  const [suggestion, setSuggestion] = useState<{
    id: string;
    value: ExpenseClassificationSuggestion;
  } | null>(null);
  const requestSequence = useRef(0);
  const createRequest = useRef<{
    fingerprint: string;
    requestKey: string;
  } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function loadMonth(selectedMonth: string) {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await api<ExpenseMonth>(
        `/expenses?month=${encodeURIComponent(selectedMonth)}`,
      );
      if (sequence === requestSequence.current) setData(result);
    } catch (cause) {
      if (sequence === requestSequence.current)
        setError((cause as Error).message || "消费记录读取失败");
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    void loadMonth(month);
  }, [month]);

  const groupedEntries = useMemo(() => {
    const grouped = new Map<string, ExpenseRecord[]>();
    for (const item of data?.entries ?? []) {
      if (category && (item.categoryKey ?? "unclassified") !== category)
        continue;
      const day = grouped.get(item.localDate) ?? [];
      day.push(item);
      grouped.set(item.localDate, day);
    }
    return Array.from(grouped, ([day, entries]) => ({
      day,
      entries,
      totalFen: entries.reduce((sum, item) => sum + item.amountFen, 0),
    }));
  }, [data, category]);

  function edit(item: ExpenseRecord) {
    setEditing(item);
    setSuggestion((current) => (current?.id === item.id ? null : current));
    setDraft({
      amount: `${Math.floor(item.amountFen / 100)}.${String(item.amountFen % 100).padStart(2, "0")}`,
      description: item.description,
      localDate: item.localDate,
      categoryKey: item.categoryKey ?? "",
    });
    setNotice("");
    setError("");
    window.requestAnimationFrame(() =>
      formRef.current?.scrollIntoView({ block: "center" }),
    );
  }

  function cancelEdit() {
    setEditing(null);
    setDraft(freshDraft(timezone));
    setError("");
    setNotice("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountFen = amountToFen(draft.amount);
    if (amountFen === null) {
      setError("请输入大于 0、最多两位小数的人民币金额");
      return;
    }
    const description = draft.description.trim();
    if (!description) {
      setError("请填写消费描述");
      return;
    }
    const common = { amountFen, description, localDate: draft.localDate };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (editing) {
        const changes: Record<string, unknown> = {
          expectedRevision: editing.revision,
        };
        if (amountFen !== editing.amountFen) changes.amountFen = amountFen;
        if (description !== editing.description)
          changes.description = description;
        if (draft.localDate !== editing.localDate)
          changes.localDate = draft.localDate;
        if ((draft.categoryKey || null) !== editing.categoryKey)
          changes.categoryKey = draft.categoryKey || null;
        if (Object.keys(changes).length === 1) {
          setNotice("内容没有变化");
          return;
        }
        await api<ExpenseRecord>(`/expenses/${editing.id}`, changes, "PATCH");
        setNotice("消费记录已更新");
      } else {
        const fingerprint = JSON.stringify({
          ...common,
          categoryKey: draft.categoryKey || null,
        });
        if (createRequest.current?.fingerprint !== fingerprint)
          createRequest.current = {
            fingerprint,
            requestKey: crypto.randomUUID(),
          };
        await api<ExpenseRecord>(
          "/expenses",
          {
            requestKey: createRequest.current.requestKey,
            ...common,
            ...(draft.categoryKey ? { categoryKey: draft.categoryKey } : {}),
          },
          "POST",
        );
        createRequest.current = null;
        setNotice("消费记录已保存");
      }
      const nextMonth = draft.localDate.slice(0, 7);
      setEditing(null);
      setDraft(freshDraft(timezone));
      if (nextMonth !== month) setMonth(nextMonth);
      else await loadMonth(month);
    } catch (cause) {
      setError((cause as Error).message || "消费记录未能保存");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: ExpenseRecord) {
    setBusy(true);
    setError("");
    try {
      await api(
        `/expenses/${item.id}`,
        { expectedRevision: item.revision },
        "DELETE",
      );
      setDeleteTarget(null);
      if (editing?.id === item.id) cancelEdit();
      setNotice("消费记录已删除");
      await loadMonth(month);
    } catch (cause) {
      setDeleteTarget(null);
      setError((cause as Error).message || "消费记录未能删除");
      await loadMonth(month);
    } finally {
      setBusy(false);
    }
  }

  async function requestAiClassification(item: ExpenseRecord) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<ExpenseClassificationSuggestion>(
        `/expenses/${item.id}/classify`,
        { consent: true, expectedRevision: item.revision },
        "POST",
      );
      setAiTarget(null);
      setSuggestion({ id: item.id, value: result });
      setNotice("AI 已给出类别建议；确认后才会写入记录");
    } catch (cause) {
      setAiTarget(null);
      setError((cause as Error).message || "AI 分类失败，消费记录保持不变");
    } finally {
      setBusy(false);
    }
  }

  async function acceptSuggestion(item: ExpenseRecord) {
    if (!suggestion || suggestion.id !== item.id) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/expenses/${item.id}`,
        {
          expectedRevision: suggestion.value.expectedRevision,
          categoryKey: suggestion.value.categoryKey,
        },
        "PATCH",
      );
      setSuggestion(null);
      setNotice("AI 建议类别已确认");
      await loadMonth(month);
    } catch (cause) {
      setError((cause as Error).message || "建议未能应用，请刷新后重试");
      await loadMonth(month);
    } finally {
      setBusy(false);
    }
  }

  const monthLabel = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
  }).format(new Date(`${month}-01T12:00:00.000Z`));
  const breakdown = [
    ...(data?.summary.byCategory ?? []),
    ...((data?.summary.unclassifiedFen ?? 0) > 0
      ? [
          {
            categoryKey: "unclassified" as const,
            amountFen: data!.summary.unclassifiedFen,
          },
        ]
      : []),
  ];

  return (
    <div className="expense-page preview-utility utility-expenses formal-expenses">
      <header className="expense-heading utility-heading">
        <div>
          <span className="utility-kicker">
            <Wallet size={15} /> 个人账本
          </span>
          <h1>记账</h1>
          <p className="utility-subtitle">{monthLabel}支出与明细</p>
        </div>
        <label className="expense-month-picker">
          <span>查看月份</span>
          <input
            aria-label="查看月份"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
        </label>
      </header>

      <section className="utility-expense-grid" aria-label="月度支出汇总">
        <div className="utility-budget utility-panel">
          <div className="expense-receipt-title">
            <Receipt size={18} aria-hidden="true" />
            <span>{monthLabel}支出</span>
          </div>
          <strong className="utility-total">
            {formatMoney(data?.summary.totalFen ?? 0)}
          </strong>
          <small>
            {data?.entries.length ?? 0} 笔支出
            {(data?.summary.unclassifiedCount ?? 0) > 0 &&
              ` · ${data?.summary.unclassifiedCount} 笔未分类`}
          </small>
        </div>
        <div className="utility-panel utility-categories">
          <h2>支出去向</h2>
          {breakdown.length ? (
            <>
              <div className="utility-category-bar" aria-hidden="true">
                {breakdown.map((item) => (
                  <i
                    key={item.categoryKey}
                    className={`expense-dot--${item.categoryKey}`}
                    style={{ flexGrow: item.amountFen }}
                  />
                ))}
              </div>
              <div
                className="utility-category-filters"
                role="group"
                aria-label="筛选支出类别"
              >
                {breakdown.map((item) => (
                  <button
                    type="button"
                    key={item.categoryKey}
                    aria-pressed={category === item.categoryKey}
                    onClick={() =>
                      setCategory(
                        category === item.categoryKey ? null : item.categoryKey,
                      )
                    }
                  >
                    <i
                      className={`expense-dot--${item.categoryKey}`}
                      aria-hidden="true"
                    />
                    <span>
                      {expenseCategoryLabel(
                        item.categoryKey === "unclassified"
                          ? null
                          : item.categoryKey,
                      )}
                    </span>
                    <strong>{formatMoney(item.amountFen)}</strong>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="expense-muted">本月还没有已分类支出。</p>
          )}
        </div>
      </section>

      <div className="expense-layout">
        <form className="panel expense-form" ref={formRef} onSubmit={save}>
          <div className="expense-form-heading">
            <div>
              <span className="expense-form-kicker">
                {editing ? "EDIT ENTRY" : "NEW ENTRY"}
              </span>
              <h2>{editing ? "修改这笔支出" : "记一笔支出"}</h2>
            </div>
            {editing && (
              <button
                className="expense-text-button"
                type="button"
                onClick={cancelEdit}
              >
                取消修改
              </button>
            )}
          </div>
          <label>
            金额（人民币）
            <span className="expense-money-input">
              <b>¥</b>
              <input
                required
                inputMode="decimal"
                autoComplete="off"
                aria-label="金额（人民币）"
                placeholder="0.00"
                value={draft.amount}
                onChange={(event) =>
                  setDraft({ ...draft, amount: event.target.value })
                }
              />
            </span>
          </label>
          <label>
            消费描述
            <input
              required
              maxLength={160}
              placeholder="例如：午餐、地铁、课程报名"
              value={draft.description}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
            />
          </label>
          <label>
            支出日期
            <input
              required
              type="date"
              value={draft.localDate}
              onChange={(event) =>
                setDraft({ ...draft, localDate: event.target.value })
              }
            />
          </label>
          <label>
            类别
            <select
              aria-label="类别"
              value={draft.categoryKey}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  categoryKey: event.target.value as Draft["categoryKey"],
                })
              }
            >
              <option value="">根据描述自动分类</option>
              {expenseCategories.map(({ key, label }) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="expense-form-hint">
            明确匹配时本地自动分类；不确定时保留为未分类。
          </p>
          {(error || notice) && (
            <p
              className={
                error
                  ? "expense-message expense-message--error"
                  : "expense-message"
              }
              role={error ? "alert" : "status"}
            >
              {error || notice}
            </p>
          )}
          <button
            className="primary expense-save"
            type="submit"
            disabled={busy || loading}
          >
            {busy ? <LoaderCircle className="spin" size={16} /> : null}
            {editing ? "保存修改" : "保存支出"}
          </button>
        </form>

        <section className="expense-ledger utility-panel" aria-label="支出明细">
          <div className="expense-ledger-heading">
            <div>
              <h2>支出明细</h2>
              {category && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setCategory(null)}
                >
                  查看全部
                </button>
              )}
            </div>
            <div className="expense-month-arrows" aria-label="切换月份">
              <button
                aria-label="上个月"
                onClick={() => setMonth(moveMonth(month, -1))}
              >
                ‹
              </button>
              <button
                aria-label="下个月"
                onClick={() => setMonth(moveMonth(month, 1))}
              >
                ›
              </button>
            </div>
          </div>
          {loading ? (
            <div className="expense-loading">
              <LoaderCircle className="spin" size={20} /> 正在读取记录
            </div>
          ) : groupedEntries.length ? (
            groupedEntries.map((group) => (
              <section className="expense-day" key={group.day}>
                <header>
                  <div>
                    <strong>{displayDay(group.day)}</strong>
                    <small>{group.entries.length} 笔</small>
                  </div>
                  <b>{formatMoney(group.totalFen)}</b>
                </header>
                <div className="expense-day-entries">
                  {group.entries.map((item) => {
                    const pending =
                      suggestion?.id === item.id ? suggestion.value : null;
                    return (
                      <article className="expense-entry" key={item.id}>
                        <span
                          className={`expense-dot expense-dot--${item.categoryKey ?? "unclassified"}`}
                        />
                        <div className="expense-entry-main">
                          <strong>{item.description}</strong>
                          <span
                            className={`expense-category-chip ${item.categoryKey ? `expense-category-chip--${item.categoryKey}` : "expense-category-chip--unclassified"}`}
                          >
                            {expenseCategoryLabel(item.categoryKey)}
                          </span>
                          {pending && (
                            <div
                              className="expense-ai-suggestion"
                              role="status"
                            >
                              AI 建议：
                              {expenseCategoryLabel(pending.categoryKey)}
                              <button
                                disabled={busy}
                                onClick={() => void acceptSuggestion(item)}
                              >
                                确认类别
                              </button>
                              <button
                                disabled={busy}
                                onClick={() => setSuggestion(null)}
                              >
                                忽略
                              </button>
                            </div>
                          )}
                          <div className="expense-entry-actions">
                            <button onClick={() => edit(item)}>
                              <PencilLine size={14} />
                              编辑
                            </button>
                            {item.categoryKey === null && (
                              <button onClick={() => setAiTarget(item)}>
                                <Sparkles size={14} />
                                AI 补分类
                              </button>
                            )}
                            <button
                              className="expense-delete-link"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2 size={14} />
                              删除
                            </button>
                          </div>
                        </div>
                        <strong className="expense-entry-amount">
                          {formatMoney(item.amountFen)}
                        </strong>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <div className="expense-empty panel">
              <Receipt size={28} aria-hidden="true" />
              <h3>这个月还没有支出</h3>
              <p>从左侧记下第一笔，明确的消费描述会自动归类。</p>
            </div>
          )}
        </section>
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title="删除这笔消费？"
          confirmLabel="删除记录"
          busy={busy}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void remove(deleteTarget)}
        >
          <p>
            “{deleteTarget.description}” · {formatMoney(deleteTarget.amountFen)}
          </p>
          <p>删除后会从本月汇总中扣除。</p>
        </ConfirmDialog>
      )}
      {aiTarget && (
        <div className="expense-consent-overlay">
          <section
            className="expense-consent"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="expense-consent-title"
          >
            <h2 id="expense-consent-title">用 AI 补充分类？</h2>
            <p>
              这次只发送“{aiTarget.description}
              ”和类别选项，不会发送金额、日期或其他消费记录。
            </p>
            <p>
              调用会计入当前模型用量；建议结果不会自动写入，需由你再次确认。
            </p>
            <div>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setAiTarget(null)}
              >
                暂不调用
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void requestAiClassification(aiTarget)}
              >
                {busy ? "正在分类…" : "确认发送描述"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
