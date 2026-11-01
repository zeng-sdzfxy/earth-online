import { ConversationControls } from "../conversation/ConversationControls.tsx";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, MessageSquare } from "lucide-react";
import { responseLines } from "./stream.ts";
import type { SystemState } from "./contracts.ts";

export default function SystemDialogue({
  messages,
  onRefresh,
  disabled = false,
}: {
  messages: SystemState["messages"];
  onRefresh: () => Promise<void>;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false),
    [reply, setReply] = useState(""),
    [localUser, setLocalUser] = useState(""),
    [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null),
    queue = useRef<string[]>([]),
    timer = useRef<ReturnType<typeof setInterval> | null>(null),
    list = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    live = useRef(true);
  const flush = () => {
    const part = queue.current
      .splice(0, Math.max(1, Math.ceil(queue.current.length / 10)))
      .join("");
    if (part && live.current) setReply((old) => old + part);
  };
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      controller.current?.abort();
      if (timer.current) clearInterval(timer.current);
    };
  }, []);
  useEffect(() => {
    if (follow.current && list.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [messages, reply, localUser, pending]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (controller.current || disabled) return;
    const form = e.currentTarget,
      text = String(new FormData(form).get("text") ?? "").trim();
    if (!text) return;
    const abort = new AbortController();
    controller.current = abort;
    queue.current = [];
    follow.current = true;
    setPending(true);
    setReply("");
    setLocalUser(text);
    setError("");
    form.reset();
    timer.current = setInterval(flush, 24);
    let complete = false;
    try {
      const response = await fetch("/api/system/command/stream", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: abort.signal,
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error ?? "暂时无法连接系统，请重试。");
      }
      for await (const line of responseLines(response)) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === "delta") {
          if (matchMedia("(prefers-reduced-motion: reduce)").matches)
            setReply((old) => old + event.text);
          else queue.current.push(...Array.from(event.text as string));
        } else if (event.type === "error") throw new Error(event.error);
        else if (event.type === "done") complete = true;
      }
      if (!complete)
        throw new Error("回复连接中断，已显示内容可能不完整，请重试。");
      while (queue.current.length && !abort.signal.aborted)
        await new Promise((resolve) => setTimeout(resolve, 24));
      abort.signal.throwIfAborted();
      if (live.current) {
        await onRefresh();
        setLocalUser("");
        setReply("");
      }
    } catch (err) {
      if (live.current) {
        setReply((old) => old + queue.current.splice(0).join(""));
        setError(
          abort.signal.aborted
            ? "已停止接收；当前显示可能不完整。"
            : (err as Error).message,
        );
      }
    } finally {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      controller.current = null;
      if (live.current) setPending(false);
    }
  }
  return (
    <section className="panel system-dialogue">
      <div className="panel-heading">
        <h2>
          <MessageSquare size={18} /> 与系统对话
        </h2>
        <span className="muted small-text">你的成长伙伴</span>
      </div>
      <p className="muted small-text">
        对话不会自动成为事实。AI 可提出待确认候选，
        <a href="#settings">管理长期记忆</a>。
      </p>
      <ConversationControls
        disabled={pending}
        onChange={async () => {
          setReply("");
          setLocalUser("");
          await onRefresh();
        }}
      />
      <div
        className="system-message-list"
        ref={list}
        onScroll={() => {
          const n = list.current!;
          follow.current = n.scrollHeight - n.scrollTop - n.clientHeight < 60;
        }}
      >
        {messages.slice(-8).map((m) => (
          <div
            className={`system-message ${m.role === "user" ? "from-host" : ""}`}
            key={m.id}
          >
            <span>
              {m.role === "user"
                ? "宿主"
                : m.source === "pet-ai"
                  ? "历史助手 · AI生成"
                  : m.source === "ai"
                    ? `AI生成 · ${{ companion: "温和陪伴", rational: "简洁理性", coach: "严格督促" }[m.personality ?? "companion"] ?? "旧语气"} v${m.personality_version ?? 1}`
                    : m.source === "system"
                      ? "系统通知"
                      : "系统 · 旧记录"}
            </span>
            <p>{m.content}</p>
          </div>
        ))}
        {localUser && (
          <div className="system-message from-host">
            <span>宿主</span>
            <p>{localUser}</p>
          </div>
        )}
        {(pending || reply) && (
          <div className="system-message streaming-message">
            <span>系统</span>
            <p>
              {reply || "正在思考，连接回应…"}
              {pending && <i className="typing-cursor" aria-hidden="true" />}
            </p>
          </div>
        )}
      </div>
      <span className="sr-only" role="status">
        {pending ? "系统正在回复" : error ? "回复中断" : "回复已就绪"}
      </span>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <form onSubmit={submit}>
        <input
          name="text"
          aria-label="发送给系统的消息"
          required
          maxLength={2000}
          disabled={pending || disabled}
          placeholder="告诉系统你的情况，或请求发布今日任务…"
        />
        <button
          className="primary"
          disabled={pending || disabled}
          aria-label="向系统发送消息"
        >
          <ArrowRight size={17} />
        </button>
      </form>
      {pending && (
        <button
          className="text-button"
          onClick={() => controller.current?.abort()}
        >
          停止回复
        </button>
      )}
    </section>
  );
}
