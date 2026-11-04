import { BugTicketsPanel } from "../bug-tickets/BugTicketsPanel.tsx";
import { MessageSquare } from "lucide-react";

import type { PageProps } from "./contracts.ts";
export function FeedbackPage({
  data,
  stats,
  user,
  busy,
  sectionTitle,
  dateTime,
  mutate,
  openAssessment,
  setModal,
  period,
  setPeriod,
  navigate,
  logout,
}: PageProps) {
  return (
    <>
      {sectionTitle(
        "一起让系统，变得更好。",
        "建议与问题保存在本服务器中，可随个人数据导出。当前没有自动发送给开发者。",
      )}
      {data.features["bug-tickets"] ? (
        <BugTicketsPanel timezone={user.timezone} />
      ) : (
        <section className="panel">
          <h2>结构化BUG工单暂未启用</h2>
          <p>当前本地服务尚未接入此功能，原简短反馈仍可使用。</p>
        </section>
      )}
      <section className="panel feedback-form">
        <h2>记录一个想法</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const element = e.currentTarget,
              form = new FormData(element);
            if (
              await mutate(
                "/feedback",
                {
                  type: form.get("type"),
                  content: form.get("content"),
                },
                "反馈已记录",
              )
            )
              element.reset();
          }}
        >
          <label>
            反馈类型
            <select name="type">
              <option value="suggestion">功能建议</option>
              <option value="bug">问题反馈</option>
            </select>
          </label>
          <label>
            具体内容
            <textarea
              name="content"
              required
              minLength={3}
              maxLength={2000}
              rows={5}
              placeholder="你希望改进什么？如果遇到问题，可以描述操作步骤。"
            />
          </label>
          <button className="primary" disabled={busy}>
            <MessageSquare size={16} /> 保存反馈
          </button>
        </form>
      </section>
      <section className="panel history-panel">
        <div className="panel-heading">
          <h2>我的反馈</h2>
        </div>
        {data.feedback.length ? (
          data.feedback.map((f) => (
            <article className="feedback-item" key={f.id}>
              <div>
                <span className="tag">
                  {f.type === "bug" ? "问题" : "建议"}
                </span>
                <span className="muted">已记录 · {dateTime(f.created_at)}</span>
              </div>
              <p>{f.content}</p>
            </article>
          ))
        ) : (
          <p className="centered muted padding">还没有反馈记录。</p>
        )}
      </section>
    </>
  );
}
