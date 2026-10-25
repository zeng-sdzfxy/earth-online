const $ = (id) => document.getElementById(id);
let state,
  busy = false,
  preparing = false,
  requestEpoch = 0,
  remoteBusy = false,
  lastRequest = null,
  hintTimer;
function hint(text) {
  clearTimeout(hintTimer);
  $("inline-hint").textContent = text;
  $("inline-hint").hidden = !text;
  if (text)
    hintTimer = setTimeout(() => {
      $("inline-hint").hidden = true;
    }, 8000);
}
function render() {
  const connected = !!state?.connected,
    locked = busy || remoteBusy || preparing;
  $("inline-text").disabled = false;
  $("inline-text").placeholder = connected
    ? "和我说句话…"
    : "连接后，和我说句话…";
  $("inline-send").disabled = locked;
  $("inline-send").textContent = lastRequest ? "↻" : "↑";
  $("inline-send").title = lastRequest ? "重试本条（再次请求AI）" : "发送给AI";
  $("inline-stop").hidden = !locked;
  $("inline-connect").hidden = connected;
  $("inline-connect").disabled = locked;
  $("inline-context").disabled = !connected || locked;
}
async function refresh() {
  const previous = state;
  state = await window.pet.inline("state");
  remoteBusy = !!state.generating;
  if (
    previous?.connected &&
    state.connected &&
    previous.preferences.revision !== state.preferences.revision
  ) {
    lastRequest = null;
    $("inline-context").checked = false;
  }
  render();
}
async function connect() {
  try {
    await window.pet.inline("connect");
    hint("使用原密码连接，登录后再次发送；不会自动补发。");
  } catch (error) {
    hint(error.message);
  }
}
function stop() {
  const preflight = preparing && !busy;
  requestEpoch++;
  preparing = false;
  busy = false;
  render();
  hint(
    preflight
      ? "已取消本次发送，草稿保留。"
      : "已停止接收；已发送内容无法撤回。",
  );
  return window.pet.inline("stop").catch((error) => hint(error.message));
}
$("inline-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || remoteBusy || preparing) return;
  const text = $("inline-text").value.trim();
  if (!text) return;
  const epoch = ++requestEpoch;
  preparing = true;
  render();
  try {
    const retry = !!lastRequest;
    await refresh();
    if (epoch !== requestEpoch) return;
    if (!state.connected) {
      await connect();
      return;
    }
    if (retry && !lastRequest) {
      hint("对话已变化，请查看历史后重新发送。");
      return;
    }
    if (remoteBusy) {
      hint("白龙正在回答，可以先停止。");
      return;
    }
    if (!state.aiReady) {
      hint("AI暂不可用，请稍后再试。");
      return;
    }
    const body = lastRequest
      ? { ...lastRequest, retry: true }
      : {
          text,
          requestKey: crypto.randomUUID(),
          revision: state.preferences.revision,
          generation: state.preferences.generation,
          includeContext: $("inline-context").checked,
        };
    lastRequest = { ...body, retry: false };
    busy = true;
    $("inline-context").checked = false;
    render();
    hint("");
    await window.pet.inline("send", body);
    if (epoch !== requestEpoch) return;
    if ($("inline-text").value.trim() === text) $("inline-text").value = "";
    lastRequest = null;
  } catch (error) {
    if (epoch === requestEpoch) hint(error.message);
  } finally {
    if (epoch === requestEpoch) {
      preparing = false;
      busy = false;
      await refresh().catch(() => {});
      render();
    }
  }
});
$("inline-text").addEventListener("input", () => {
  if (lastRequest && $("inline-text").value.trim() !== lastRequest.text)
    lastRequest = null;
  render();
});
$("inline-text").addEventListener("keydown", (event) => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === "Enter") {
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    $("inline-form").requestSubmit();
  }
  if (event.key === "Escape") {
    event.preventDefault();
    void stop();
  }
});
$("inline-connect").addEventListener("click", () => void connect());
$("inline-stop").addEventListener("click", () => void stop());
$("inline-history").addEventListener(
  "click",
  () => void window.pet.act("open-chat").catch((error) => hint(error.message)),
);
window.pet.onChat((event) => {
  if (event.type === "generation") {
    remoteBusy = event.active;
    render();
    if (!event.active && !busy)
      void refresh().catch((error) => hint(error.message));
  } else if (event.type === "connection")
    void refresh().catch((error) => hint(error.message));
});
window.addEventListener("focus", () => {
  if (!busy) void refresh().catch(() => {});
});
await refresh().catch(() => {});
document.body.dataset.inlineReady = "true";
render();
