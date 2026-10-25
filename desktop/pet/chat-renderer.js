import { usageText } from "./chat-view.js";
const $ = (id) => document.getElementById(id);
let state,
  busy = false,
  selected = 0,
  historyCursor = null,
  archiveCursor = null,
  archives = [],
  lastRequest = null,
  visibleRequest = null;
let remoteGenerating = false;
const names = {
  companion: "温和陪伴",
  rational: "简洁理性",
  coach: "严格督促",
};
function error(message = "") {
  $("error").textContent = message;
  $("error").hidden = !message;
}
function controls() {
  const connected = !!state?.connected,
    current = connected && selected === state.preferences.generation;
  for (const id of ["tone", "archive", "generation", "disconnect"])
    $(id).disabled = !connected || busy;
  for (const id of ["text", "context"]) $(id).disabled = !current || busy;
  $("send").disabled =
    !current || busy || remoteGenerating || !state.aiReady || !!lastRequest;
  $("connect").disabled = connected || busy;
  $("connect").textContent = connected ? "对话已连接" : "连接对话";
  $("stop").hidden = !busy && !remoteGenerating;
  $("retry").hidden = busy || !lastRequest || !current;
}
async function loadHistory(before) {
  const data = await window.petChat.act("history", {
    generation: selected,
    ...(before ? { before } : {}),
  });
  if (!before) $("history").replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const message of data.items) {
    const article = document.createElement("article");
    article.className = message.role === "user" ? "user" : "assistant";
    const label = document.createElement("small");
    label.textContent =
      message.role === "user"
        ? "你"
        : `白龙 · AI生成 · ${names[message.personality] ?? "历史语气"}`;
    const p = document.createElement("p");
    p.textContent = message.content;
    article.append(label, p);
    fragment.append(article);
  }
  if (before) $("history").prepend(fragment);
  else $("history").append(fragment);
  if (!$("history").children.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "这段白龙对话还没有消息。";
    $("history").append(p);
  }
  historyCursor = data.nextCursor;
  $("older").hidden = !historyCursor;
  if (!before) $("history").scrollTop = $("history").scrollHeight;
}
async function loadArchives(before) {
  const data = await window.petChat.act(
    "archives",
    before === undefined ? {} : { before },
  );
  archives = before === undefined ? data.items : [...archives, ...data.items];
  archiveCursor = data.nextCursor;
  $("generation").replaceChildren();
  const options = [
    { generation: state.preferences.generation, current: true },
    ...archives.filter((a) => a.generation !== state.preferences.generation),
  ];
  for (const item of options) {
    const option = document.createElement("option");
    option.value = String(item.generation);
    option.textContent = item.current
      ? "当前对话"
      : `已归档 · ${item.generation + 1}`;
    $("generation").append(option);
  }
  $("generation").value = String(selected);
  $("older-archives").hidden = archiveCursor === null;
}
async function refresh(force = false) {
  const previous = state;
  state = await window.petChat.act("state");
  remoteGenerating = !!state.generating;
  $("connection").textContent = state.connected
    ? state.aiReady
      ? "已连接 · 可以开始聊天"
      : "已连接 · AI暂不可用"
    : state.error || "请用原账号连接白龙对话。";
  if (state.connected) {
    $("tone").value = state.preferences.personality;
    $("usage").textContent = usageText(state.usage);
    if (
      force ||
      !previous?.connected ||
      previous.preferences.revision !== state.preferences.revision
    ) {
      lastRequest = null;
      $("live").hidden = true;
      selected = state.preferences.generation;
      $("archive-confirm").hidden = true;
      await loadArchives();
      await loadHistory();
    }
  }
  controls();
}
async function run(body) {
  if (busy || remoteGenerating) return;
  busy = true;
  lastRequest = { ...body, retry: false };
  visibleRequest = body.requestKey;
  $("reply").textContent = "";
  $("live").hidden = false;
  $("live").querySelector("small").textContent = "AI生成 · 正在回答（未完成）";
  error();
  $("context").checked = false;
  controls();
  try {
    const result = await window.petChat.act("send", body);
    $("reply").textContent = result.reply;
    $("live").querySelector("small").textContent = "AI生成 · 完整回答";
    $("text").value = "";
    lastRequest = null;
    await refresh(true);
    $("live").hidden = true;
  } catch (err) {
    error(
      `回复未完成或未确认：${err.message}\n已显示片段不作为完整回答；已发送内容和可能产生的费用无法撤回。重试本条会再次请求AI。`,
    );
    $("live").querySelector("small").textContent =
      "AI生成 · 未完成，未保存为完整回复";
    await refresh().catch(() => {});
    if (state?.connected) await loadHistory().catch(() => {});
  } finally {
    busy = false;
    visibleRequest = null;
    controls();
  }
}
function guarded(fn) {
  return async () => {
    try {
      error();
      await fn();
    } catch (err) {
      error(err.message);
      controls();
    }
  };
}
window.petChat.onEvent((event) => {
  if (event.type === "generation") {
    remoteGenerating = event.active;
    controls();
    if (!event.active && !busy)
      void refresh(true).catch((err) => error(err.message));
  }
  if (event.type === "delta" && event.requestKey === visibleRequest) {
    $("reply").textContent += event.text;
    $("live").hidden = false;
  }
  if (event.type === "connection")
    void refresh().catch((err) => error(err.message));
});
$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (
    busy ||
    remoteGenerating ||
    !state?.connected ||
    !state.aiReady ||
    lastRequest ||
    selected !== state.preferences.generation
  )
    return;
  const text = $("text").value.trim();
  if (!text) return;
  void run({
    text,
    requestKey: crypto.randomUUID(),
    revision: state.preferences.revision,
    generation: state.preferences.generation,
    includeContext: $("context").checked,
  });
});
$("text").addEventListener("input", () => {
  if (lastRequest && $("text").value.trim() !== lastRequest.text)
    lastRequest = null;
  controls();
});
$("retry").addEventListener("click", () => {
  if (lastRequest) void run({ ...lastRequest, retry: true });
});
$("connect").addEventListener(
  "click",
  guarded(async () => {
    await window.petChat.act("connect");
  }),
);
$("disconnect").addEventListener(
  "click",
  guarded(async () => {
    await window.petChat.act("disconnect");
    lastRequest = null;
    $("history").replaceChildren();
    $("live").hidden = true;
    await refresh();
  }),
);
$("stop").addEventListener(
  "click",
  guarded(async () => {
    await window.petChat.act("stop");
  }),
);
$("stop-voice").addEventListener(
  "click",
  guarded(async () => {
    await window.petChat.act("stop-voice");
  }),
);
$("tone").addEventListener(
  "change",
  guarded(async () => {
    await window.petChat.act("tone", {
      revision: state.preferences.revision,
      personality: $("tone").value,
    });
    await refresh(true);
  }),
);
$("archive").addEventListener("click", () => {
  $("archive-confirm").hidden = false;
});
$("cancel-archive").addEventListener("click", () => {
  $("archive-confirm").hidden = true;
});
$("confirm-archive").addEventListener(
  "click",
  guarded(async () => {
    await window.petChat.act("archive", {
      revision: state.preferences.revision,
      requestKey: crypto.randomUUID(),
    });
    await refresh(true);
  }),
);
$("generation").addEventListener(
  "change",
  guarded(async () => {
    selected = Number($("generation").value);
    $("live").hidden = true;
    lastRequest = null;
    await loadHistory();
    controls();
  }),
);
$("older").addEventListener(
  "click",
  guarded(async () => {
    if (historyCursor) await loadHistory(historyCursor);
  }),
);
$("older-archives").addEventListener(
  "click",
  guarded(async () => {
    if (archiveCursor !== null) await loadArchives(archiveCursor);
  }),
);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (busy) void window.petChat.act("stop");
    else window.close();
  }
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    $("form").requestSubmit();
  }
});
window.addEventListener("focus", () => {
  if (!busy) void refresh().catch((err) => error(err.message));
});
await refresh().catch((err) => error(err.message));
document.body.dataset.ready = "true";
