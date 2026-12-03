import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronsUp,
  Diamond,
  Inbox,
  ListChecks,
  Radio,
  Send,
  Sparkles,
} from "lucide-react";
import "./system-communications.css";

type EventKind = "task" | "awakening" | "promotion";
type SampleMessage =
  | { id: string; kind: "system" | "user"; body: string }
  | { id: string; kind: "event"; event: EventKind };

const events = {
  task: {
    icon: ListChecks,
    label: "任务发布",
    title: "雨夜初临 · 新委托",
    detail: "准备可交付原型，交给第一位体验者。",
  },
  awakening: {
    icon: Sparkles,
    label: "异能觉醒",
    title: "生息回流",
    detail: "治疗系 · B 级。生命光纹汇入受损的虚拟训练体。",
  },
  promotion: {
    icon: ChevronsUp,
    label: "等级晋升",
    title: "晋升 Lv.2",
    detail: "第 2 个称号佩戴位开放。",
  },
} as const;

const threads = {
  briefing: {
    name: "主线联络",
    detail: "行动指引与系统回执",
    icon: Radio,
    messages: [
      {
        id: "ready",
        kind: "system",
        body: "欢迎回来。主线已经整理好。准备好后，可以从雨夜初临继续。",
      },
      { id: "order", kind: "event", event: "task" },
      { id: "check", kind: "user", body: "我能在哪里看觉醒和升级的记录？" },
      {
        id: "guide",
        kind: "system",
        body: "关键事件会单独归档。你可以在会话记录里翻看觉醒和晋升，也可以直接打开章节选集。",
      },
      { id: "power", kind: "event", event: "awakening" },
      { id: "level", kind: "event", event: "promotion" },
    ],
  },
  awakening: {
    name: "觉醒记录",
    detail: "异能结果与训练指引",
    icon: Sparkles,
    messages: [
      { id: "cue", kind: "system", body: "检测结束。以下是演示中的异能结果。" },
      { id: "power", kind: "event", event: "awakening" },
      {
        id: "practice",
        kind: "system",
        body: "训练舱里可以查看虚拟目标，了解异能的效果与使用限制。",
      },
    ],
  },
  promotion: {
    name: "晋升记录",
    detail: "等级变化与佩戴位",
    icon: ChevronsUp,
    messages: [
      { id: "level", kind: "event", event: "promotion" },
      {
        id: "equip",
        kind: "system",
        body: "在角色档案里选择已获得的称号，即可使用开放的佩戴位。",
      },
    ],
  },
} satisfies Record<
  string,
  {
    name: string;
    detail: string;
    icon: typeof Radio;
    messages: SampleMessage[];
  }
>;

type ThreadId = keyof typeof threads;
const threadIds: ThreadId[] = ["briefing", "awakening", "promotion"];
const fixedReply =
  "收到。这是独立样片中的固定回复。你可以打开章节选集查看演示主线。";

export default function SystemCommunications({
  onOpenChapters,
}: {
  onOpenChapters: () => void;
}) {
  const historyId = useId();
  const inputId = useId();
  const threadTitleId = useId();
  const [threadId, setThreadId] = useState<ThreadId>("briefing");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [drafts, setDrafts] = useState<Partial<Record<ThreadId, string>>>({});
  const [sentByThread, setSentByThread] = useState<
    Partial<Record<ThreadId, string[]>>
  >({});
  const transcript = useRef<HTMLDivElement>(null);
  const conversationTitle = useRef<HTMLHeadingElement>(null);
  const topic = threads[threadId];
  const sent = sentByThread[threadId] ?? [];
  const sentCount = sent.length;
  const draft = drafts[threadId] ?? "";

  useEffect(() => {
    if (transcript.current) {
      transcript.current.scrollTop = sentCount
        ? transcript.current.scrollHeight
        : 0;
    }
  }, [threadId, sentCount]);

  function selectThread(id: ThreadId) {
    setThreadId(id);
    if (historyOpen) {
      setHistoryOpen(false);
      conversationTitle.current?.focus({ preventScroll: true });
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    setSentByThread((all) => ({
      ...all,
      [threadId]: [...(all[threadId] ?? []), message],
    }));
    setDrafts((all) => ({ ...all, [threadId]: "" }));
  }

  return (
    <section
      className="page-body system-communications"
      aria-labelledby="system-comms-heading"
    >
      <header className="comms-banner">
        <div className="comms-crest" aria-hidden="true">
          <Diamond size={54} strokeWidth={0.65} />
          <AudioLines size={29} strokeWidth={1.25} />
        </div>
        <div className="comms-banner-title">
          <h1 id="system-comms-heading">系统通讯</h1>
          <p>在这里接收系统消息，回查任务、觉醒与晋升记录。</p>
        </div>
        <div className="comms-preview-state">
          <i aria-hidden="true" />
          演示在线
          <small>示例会话 · 固定回复</small>
        </div>
      </header>

      <div className="comms-workspace">
        <button
          type="button"
          className="comms-history-toggle"
          aria-controls={historyId}
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((open) => !open)}
        >
          <Inbox size={17} aria-hidden="true" />
          会话记录
          <ChevronDown size={16} aria-hidden="true" />
        </button>

        <nav
          id={historyId}
          className="comms-history"
          data-open={historyOpen}
          aria-label="会话记录"
        >
          <div className="comms-history-heading" aria-hidden="true">
            <Inbox size={17} />
            会话记录
          </div>
          {threadIds.map((id) => {
            const item = threads[id];
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={id}
                className="comms-thread"
                aria-label={item.name}
                aria-current={id === threadId ? "true" : undefined}
                onClick={() => selectThread(id)}
              >
                <span className="comms-thread-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.detail}</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            );
          })}
        </nav>

        <article className="comms-conversation" aria-labelledby={threadTitleId}>
          <div className="comms-conversation-heading">
            <div className="comms-channel-mark">
              <Radio size={19} aria-hidden="true" />
            </div>
            <h2 id={threadTitleId} tabIndex={-1} ref={conversationTitle}>
              {topic.name}
            </h2>
            <button
              type="button"
              className="comms-open-chapters"
              onClick={onOpenChapters}
            >
              <BookOpen size={15} aria-hidden="true" />
              <span>查看章节</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>

          <div
            className="comms-transcript"
            ref={transcript}
            tabIndex={0}
            aria-label="聊天记录"
          >
            <ol>
              {topic.messages.map((entry) =>
                entry.kind === "event" ? (
                  <EventMessage key={entry.id} kind={entry.event} />
                ) : (
                  <ChatMessage
                    key={entry.id}
                    side={entry.kind}
                    body={entry.body}
                  />
                ),
              )}
              {sent.map((message, index) => (
                <SentPair key={index} body={message} />
              ))}
            </ol>
          </div>
          <span className="comms-sr-only" role="status">
            {sentCount ? "第 " + sentCount + " 条系统回复。" + fixedReply : ""}
          </span>

          <form className="comms-composer" onSubmit={send}>
            <label className="comms-sr-only" htmlFor={inputId}>
              消息
            </label>
            <textarea
              id={inputId}
              name="message"
              maxLength={500}
              rows={2}
              placeholder="发消息给系统"
              value={draft}
              onChange={({ target }) =>
                setDrafts((all) => ({ ...all, [threadId]: target.value }))
              }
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
            <button
              type="submit"
              disabled={!draft.trim()}
              className="comms-send"
            >
              <Send size={17} aria-hidden="true" />
              发送
            </button>
            <p>
              演示消息仅保留在本次会话。<span>Ctrl / ⌘ + Enter 发送</span>
            </p>
          </form>
        </article>
      </div>
    </section>
  );
}

function SentPair({ body }: { body: string }) {
  return (
    <>
      <ChatMessage side="user" body={body} />
      <ChatMessage side="system" body={fixedReply} />
    </>
  );
}

function ChatMessage({
  side,
  body,
}: {
  side: "system" | "user";
  body: string;
}) {
  const system = side === "system";
  return (
    <li className="comms-message" data-side={side}>
      <div className="comms-message-mark" aria-hidden="true">
        {system ? <AudioLines size={17} /> : <span>我</span>}
      </div>
      <div className="comms-message-text">
        <small>{system ? "系统" : "你"}</small>
        <p>{body}</p>
      </div>
    </li>
  );
}

function EventMessage({ kind }: { kind: EventKind }) {
  const info = events[kind];
  const Icon = info.icon;
  return (
    <li className="comms-event" data-event={kind}>
      <span className="comms-event-mark">
        <Icon size={23} aria-hidden="true" />
      </span>
      <div>
        <small>{info.label}</small>
        <strong>{info.title}</strong>
        <p>{info.detail}</p>
      </div>
    </li>
  );
}
