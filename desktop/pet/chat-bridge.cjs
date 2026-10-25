const { TaskBridge } = require("./task-bridge.cjs");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateChatPayload(value) {
  const allowed = [
    "text",
    "requestKey",
    "revision",
    "generation",
    "includeContext",
    "retry",
  ];
  if (
    !value ||
    typeof value !== "object" ||
    Object.keys(value).some((k) => !allowed.includes(k)) ||
    typeof value.text !== "string" ||
    !value.text.trim() ||
    value.text.trim().length > 2000 ||
    !UUID.test(value.requestKey) ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !Number.isSafeInteger(value.generation) ||
    value.generation < 0 ||
    typeof value.includeContext !== "boolean" ||
    (value.retry !== undefined && typeof value.retry !== "boolean")
  )
    throw Error("对话参数无效");
  return { ...value, text: value.text.trim() };
}
class ChatBridge extends TaskBridge {
  constructor(options) {
    super({ ...options, purpose: "chat" });
    this.error = "白龙对话未连接";
  }
  async request(action, body, signal) {
    if (
      ![
        "state",
        "stream",
        "history",
        "archives",
        "preferences",
        "archive",
      ].includes(action)
    )
      throw Error("Forbidden chat action");
    const epoch = this.generation;
    const response = await this.session.fetch(
      this.base + "/api/pet/chat/" + action,
      {
        method: body === undefined ? "GET" : "POST",
        headers:
          body === undefined
            ? {}
            : { "Content-Type": "application/json", Origin: this.base },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: "include",
        redirect: "error",
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(150000)])
          : AbortSignal.timeout(10000),
      },
    );
    if (epoch !== this.generation) throw Error("Chat connection revoked");
    if (!response.ok) {
      if (response.status === 401) {
        const changed = this.connected;
        this.connected = false;
        this.error = "白龙对话已断开，请重新连接";
        if (changed) this.onChange();
      }
      let message = "白龙对话暂不可用";
      try {
        const data = await response.json();
        if (typeof data.error === "string") message = data.error.slice(0, 240);
      } catch {}
      throw Error(message);
    }
    return { response, epoch };
  }
  async read() {
    if (this.disconnecting) throw Error("白龙对话正在断开");
    const { response, epoch } = await this.request("state");
    const data = await response.json();
    if (epoch !== this.generation) throw Error("Chat connection revoked");
    if (
      !data.preferences ||
      !Number.isSafeInteger(data.preferences.generation) ||
      !Number.isSafeInteger(data.preferences.revision) ||
      !["companion", "rational", "coach"].includes(
        data.preferences.personality,
      ) ||
      typeof data.aiReady !== "boolean"
    )
      throw Error("白龙对话状态无效");
    this.connected = true;
    this.error = "";
    return data;
  }
  async json(action, body) {
    const { response, epoch } = await this.request(action, body);
    const data = await response.json();
    if (epoch !== this.generation) throw Error("Chat connection revoked");
    return data;
  }
  async send(raw, onEvent, signal) {
    const body = validateChatPayload(raw),
      { response, epoch } = await this.request("stream", body, signal);
    const reader = response.body?.getReader();
    if (!reader) throw Error("回复连接中断");
    const decoder = new TextDecoder();
    let buffer = "",
      text = "",
      done = false;
    try {
      while (true) {
        const chunk = await reader.read();
        if (epoch !== this.generation) throw Error("Chat connection revoked");
        signal?.throwIfAborted();
        buffer += decoder.decode(chunk.value ?? new Uint8Array(), {
          stream: !chunk.done,
        });
        if (buffer.length > 65536) throw Error("回复过长");
        let cut;
        while ((cut = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, cut).trim();
          buffer = buffer.slice(cut + 1);
          if (!line) continue;
          const event = JSON.parse(line);
          if (event.type === "delta") {
            if (
              typeof event.text !== "string" ||
              text.length + event.text.length > 12000
            )
              throw Error("回复过长");
            text += event.text;
            onEvent({ type: "delta", text: event.text });
          } else if (event.type === "error")
            throw Error(
              typeof event.error === "string"
                ? event.error.slice(0, 240)
                : "回复未完成",
            );
          else if (event.type === "done") {
            if (typeof event.reply !== "string" || event.reply !== text)
              throw Error("回复未完成");
            done = true;
          }
        }
        if (chunk.done) break;
      }
      if (!done || !text.trim()) throw Error("回复未完成，请查看历史后重试");
      return { reply: text };
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  async disconnect() {
    await super.disconnect();
    this.error = "白龙对话未连接";
  }
}
module.exports = { ChatBridge, validateChatPayload };
