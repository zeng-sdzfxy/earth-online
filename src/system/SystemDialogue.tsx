import { ConversationControls } from "../conversation/ConversationControls.tsx";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  AudioLines,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Diamond,
  Inbox,
  Plus,
  Radio,
  Send,
} from "lucide-react";
import { api } from "../api.ts";
import { responseLines } from "./stream.ts";
import type { SystemState } from "./contracts.ts";
import "../awakening-preview/system-communications.css";
import "./formal-communications.css";

type Messages = SystemState["messages"];
type Conversations = {
  preferences: { revision: number; generation: number };
  archives: { id: string; generation: number; created_at: string }[];
  archiveNext: number | null;
};
type History = { items: Messages; nextCursor: number | null };
const conversationDate = new Intl.DateTimeFormat("zh-CN", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function Message({
  body,
  user = false,
  streaming = false,
}: {
  body: string;
  user?: boolean;
  streaming?: boolean;
}) {
  return (
    <li className="comms-message" data-side={user ? "user" : "system"}>
      <span className="comms-message-mark" aria-hidden="true">
        {user ? "你" : <Radio size={16} />}
      </span>
      <div className="comms-message-text">
        <small>{user ? "我" : "系统"}</small>
        <p>
          {body}
          {streaming && <i className="typing-cursor" aria-hidden="true" />}
        </p>
      </div>
    </li>
  );
}

export default function SystemDialogue({
  messages,
  onRefresh,
  disabled = false,
  online,
}: {
  messages: SystemState["messages"];
  onRefresh: () => Promise<void>;
  disabled?: boolean;
  online: boolean;
}) {
  const [pending, setPending] = useState(false),
    [reply, setReply] = useState(""),
    [localUser, setLocalUser] = useState(""),
    [error, setError] = useState("");
  const [conversations, setConversations] = useState<Conversations | null>(
    null,
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [threadsOpen, setThreadsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const historyId = useId();
  const titleId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const operation = useRef(false);
  const archiveRequest = useRef<{
    revision: number;
    requestKey: string;
  } | null>(null);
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
    void api<Conversations>("/conversations")
      .then((value) => {
        if (live.current) setConversations(value);
      })
      .catch((error: Error) => {
        if (live.current) setError(error.message);
      });
    return () => {
      live.current = false;
      controller.current?.abort();
      if (timer.current) clearInterval(timer.current);
    };
  }, []);
  useEffect(() => {
    if (follow.current && list.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [messages, reply, localUser, pending, selected, history]);
  async function changeThread(run: () => Promise<void>) {
    if (operation.current || pending || disabled) return;
    operation.current = true;
    setChanging(true);
    setError("");
    try {
      await run();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      operation.current = false;
      setChanging(false);
    }
  }
  function resume() {
    setSelected(null);
    setHistory(null);
    setThreadsOpen(false);
    follow.current = true;
  }
  async function openArchive(generation: number, before?: number) {
    await changeThread(async () => {
      const next = await api<History>(
        `/conversations/history?generation=${generation}${before ? `&before=${before}` : ""}`,
      );
      follow.current = !before;
      setHistory((old) =>
        before && old
          ? { ...next, items: [...next.items, ...old.items] }
          : next,
      );
      setSelected(generation);
      setThreadsOpen(false);
      if (!before) heading.current?.focus({ preventScroll: true });
    });
  }
  async function newConversation() {
    if (!conversations) return;
    await changeThread(async () => {
      const { revision } = conversations.preferences;
      if (messages.length) {
        if (archiveRequest.current?.revision !== revision)
          archiveRequest.current = {
            revision,
            requestKey: crypto.randomUUID(),
          };
        try {
          await api("/conversations/archive", archiveRequest.current);
        } catch (error) {
          const fresh = await api<Conversations>("/conversations").catch(
            () => null,
          );
          if (fresh) {
            setConversations(fresh);
            if (fresh.preferences.revision !== revision) await onRefresh();
          }
          throw error;
        }
        archiveRequest.current = null;
        setConversations(await api<Conversations>("/conversations"));
        await onRefresh();
      }
      setLocalUser("");
      setReply("");
      if (input.current) input.current.value = "";
      resume();
      requestAnimationFrame(() =>
        input.current?.focus({ preventScroll: true }),
      );
    });
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      controller.current ||
      operation.current ||
      disabled ||
      selected !== null
    )
      return;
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
  const active = selected === null;
  const visible = active && !history ? messages : (history?.items ?? []);
  const unavailable = pending || changing || disabled;
  return (
    <section
      className="system-communications formal-comms"
      aria-label="系统通讯"
    >
      <header className="comms-banner">
        <div className="comms-crest" aria-hidden="true">
          <Diamond size={54} strokeWidth={0.65} />
          <AudioLines size={29} />
        </div>
        <div className="comms-banner-title">
          <h1>系统通讯</h1>
        </div>
        <div className="comms-preview-state">
          <i aria-hidden="true" />
          {online ? "系统在线" : "暂未连接"}
        </div>
      </header>
      <div className="comms-workspace">
        <button
          type="button"
          className="comms-history-toggle"
          aria-controls={historyId}
          aria-expanded={threadsOpen}
          onClick={() => setThreadsOpen(!threadsOpen)}
        >
          <Inbox size={17} /> 会话记录 <ChevronDown size={16} />
        </button>
        <nav
          className="comms-history"
          id={historyId}
          data-open={threadsOpen}
          aria-label="会话记录"
        >
          <button
            type="button"
            className="comms-open-chapters"
            disabled={!conversations || unavailable}
            onClick={() => void newConversation()}
          >
            <Plus size={17} /> 新建对话
          </button>
          <button
            type="button"
            className="comms-thread"
            aria-current={active ? "true" : undefined}
            disabled={unavailable}
            onClick={resume}
          >
            <span className="comms-thread-icon">
              <Radio size={17} />
            </span>
            <span>
              <strong>当前对话</strong>
            </span>
            <ChevronRight size={15} />
          </button>
          {conversations?.archives.map((entry) => (
            <button
              type="button"
              key={entry.id}
              className="comms-thread"
              aria-current={selected === entry.generation ? "true" : undefined}
              disabled={unavailable}
              onClick={() => void openArchive(entry.generation)}
            >
              <span className="comms-thread-icon">
                <Inbox size={16} />
              </span>
              <span>
                <strong>历史对话 {entry.generation + 1}</strong>
                <small>
                  {conversationDate.format(new Date(entry.created_at))}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
          {conversations?.archiveNext != null && (
            <button
              type="button"
              className="comms-open-chapters"
              disabled={unavailable}
              onClick={() =>
                void changeThread(async () => {
                  const next = await api<Conversations>(
                    `/conversations?beforeGeneration=${conversations.archiveNext}`,
                  );
                  setConversations({
                    ...next,
                    archives: [...conversations.archives, ...next.archives],
                  });
                })
              }
            >
              更多会话
            </button>
          )}
        </nav>
        <article className="comms-conversation" aria-labelledby={titleId}>
          <div className="comms-conversation-heading">
            <span className="comms-channel-mark">
              <Radio size={18} />
            </span>
            <h2 id={titleId} ref={heading} tabIndex={-1}>
              {active ? "当前对话" : `历史对话 ${selected + 1}`}
            </h2>
            <a className="comms-open-chapters" href="#goals">
              <BookOpen size={15} /> 查看章节
            </a>
            <button
              type="button"
              className="comms-open-chapters comms-mobile-new"
              disabled={!conversations || unavailable}
              onClick={() => void newConversation()}
            >
              <Plus size={15} /> 新建对话
            </button>
          </div>
          <div
            className="comms-transcript"
            role="region"
            aria-label="聊天记录"
            tabIndex={0}
            ref={list}
            onScroll={() => {
              const node = list.current;
              if (node)
                follow.current =
                  node.scrollHeight - node.scrollTop - node.clientHeight < 60;
            }}
          >
            <ol>
              {history?.nextCursor != null && selected !== null && (
                <li>
                  <button
                    type="button"
                    className="comms-open-chapters"
                    disabled={unavailable}
                    onClick={() =>
                      void openArchive(
                        selected,
                        history.nextCursor ?? undefined,
                      )
                    }
                  >
                    更早的消息
                  </button>
                </li>
              )}
              {!visible.length && !localUser && (
                <li className="comms-empty">
                  {active ? "发条消息，开始这次对话。" : "这次对话没有消息。"}
                </li>
              )}
              {visible.map((message) => (
                <Message
                  key={message.id}
                  user={message.role === "user"}
                  body={message.content}
                />
              ))}
              {active && localUser && <Message body={localUser} user />}
              {active && (pending || reply) && (
                <Message body={reply || "正在回复…"} streaming={pending} />
              )}
            </ol>
          </div>
          {active ? (
            <form className="comms-composer" onSubmit={submit}>
              <textarea
                ref={input}
                name="text"
                aria-label="发送给系统的消息"
                required
                maxLength={2000}
                rows={2}
                disabled={unavailable}
                placeholder="发消息给系统"
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    (event.ctrlKey || event.metaKey) &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              {pending ? (
                <button
                  type="button"
                  className="comms-open-chapters"
                  onClick={() => controller.current?.abort()}
                >
                  停止回复
                </button>
              ) : (
                <button
                  className="comms-send"
                  disabled={unavailable}
                  aria-label="向系统发送消息"
                >
                  <Send size={16} /> 发送
                </button>
              )}
            </form>
          ) : (
            <div className="comms-composer">
              <button
                type="button"
                className="comms-open-chapters"
                onClick={resume}
              >
                返回当前对话
              </button>
            </div>
          )}
        </article>
      </div>
      <span className="sr-only" role="status">
        {pending ? "系统正在回复" : "回复已就绪"}
      </span>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <details
        className="comms-settings"
        onToggle={(event) => setSettingsOpen(event.currentTarget.open)}
      >
        <summary>对话设置</summary>
        {settingsOpen && (
          <ConversationControls
            key={conversations?.preferences.revision}
            disabled={unavailable}
            onChange={async () => {
              setConversations(await api<Conversations>("/conversations"));
              resume();
              await onRefresh();
            }}
          />
        )}
      </details>
    </section>
  );
}
