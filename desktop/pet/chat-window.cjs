const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { ChatBridge, validateChatPayload } = require("./chat-bridge.cjs");
const ACTIONS = [
  "state",
  "connect",
  "disconnect",
  "send",
  "stop",
  "stop-voice",
  "history",
  "archives",
  "tone",
  "archive",
];
function validateAction(action, payload) {
  if (!ACTIONS.includes(action)) throw Error("Forbidden chat action");
  if (["send"].includes(action)) return validateChatPayload(payload);
  const fields = {
    history: ["generation", "before"],
    archives: ["before"],
    tone: ["revision", "personality"],
    archive: ["revision", "requestKey"],
  }[action];
  if (fields) {
    if (
      !payload ||
      typeof payload !== "object" ||
      Object.keys(payload).some((k) => !fields.includes(k)) ||
      JSON.stringify(payload).length > 1000
    )
      throw Error("对话参数无效");
    return payload;
  }
  if (payload !== undefined && payload !== null)
    throw Error("对话操作不接受额外参数");
}
class PetChatWindow {
  constructor({ BrowserWindow, session, base, onReply, onStopVoice, onEvent }) {
    this.BrowserWindow = BrowserWindow;
    this.onReply = onReply;
    this.onStopVoice = onStopVoice;
    this.onEvent = onEvent;
    this.localURL = pathToFileURL(path.join(__dirname, "chat.html")).href;
    this.bridge = new ChatBridge({
      BrowserWindow,
      session,
      base,
      onChange: () => {
        if (!this.bridge.connected) this.stop();
        this.emit({ type: "connection" });
      },
    });
  }
  emit(value) {
    this.onEvent?.(value);
    if (
      this.window &&
      !this.window.isDestroyed() &&
      !this.window.webContents.isDestroyed()
    )
      this.window.webContents.send("pet:chat-event", value);
  }
  validSender(event) {
    return (
      !!this.window &&
      !this.window.isDestroyed() &&
      !this.window.webContents.isDestroyed() &&
      event.sender === this.window.webContents &&
      event.senderFrame === this.window.webContents.mainFrame &&
      event.senderFrame.url === this.localURL
    );
  }
  open() {
    if (this.disposed) return;
    if (this.window && !this.window.isDestroyed()) {
      if (this.closing) {
        this.reopen = true;
        return;
      }
      this.window.show();
      this.window.focus();
      return;
    }
    const win = new this.BrowserWindow({
      width: 520,
      height: 720,
      minWidth: 360,
      minHeight: 500,
      title: "和白龙少女聊天",
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "chat-preload.cjs"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        devTools: false,
        spellcheck: false,
      },
    });
    this.window = win;
    win.on("close", () => {
      if (this.window === win) this.closing = true;
      this.stopFor(win);
    });
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("render-process-gone", () => win.close());
    win.on("closed", () => {
      this.stopFor(win);
      if (this.window === win) {
        this.window = null;
        this.closing = false;
        const reopen = this.reopen;
        this.reopen = false;
        if (reopen && !this.disposed) this.open();
      }
    });
    win
      .loadFile(path.join(__dirname, "chat.html"))
      .then(() => {
        if (!win.isDestroyed()) win.show();
      })
      .catch(() => win.close());
  }
  stop() {
    const active = this.active;
    active?.controller.abort();
    this.active = null;
    if (active)
      this.emit({
        type: "generation",
        active: false,
        requestKey: active.key,
        reason: "stopped",
      });
  }
  stopFor(owner) {
    if (this.active?.owner === owner) this.stop();
    if (this.lastReplyOwner === owner) {
      this.onStopVoice();
      this.lastReplyOwner = null;
    }
  }
  async act(action, payload, owner = this.window) {
    const body = validateAction(action, payload);
    if (action === "state") {
      try {
        return {
          connected: true,
          ...(await this.bridge.read()),
          generating: !!this.active,
        };
      } catch (error) {
        return { connected: false, error: this.bridge.error || error.message };
      }
    }
    if (action === "connect") {
      this.bridge.connect();
      return { connecting: true };
    }
    if (action === "stop") {
      this.stop();
      this.onStopVoice();
      return { stopped: true };
    }
    if (action === "stop-voice") {
      this.onStopVoice();
      return { stopped: true };
    }
    if (action === "disconnect") {
      this.stop();
      this.onStopVoice();
      await this.bridge.disconnect();
      return { connected: false };
    }
    if (!this.bridge.connected) throw Error("请先连接白龙对话");
    if (action === "send") {
      if (!owner || owner.isDestroyed()) throw Error("对话窗口已关闭");
      if (this.active) throw Error("白龙正在回答，请先停止");
      this.onStopVoice();
      const active = {
        controller: new AbortController(),
        key: body.requestKey,
        owner,
      };
      this.active = active;
      this.emit({
        type: "generation",
        active: true,
        requestKey: body.requestKey,
      });
      let reason = "failed";
      try {
        const result = await this.bridge.send(
          body,
          (event) => {
            if (this.active === active)
              this.emit({ ...event, requestKey: body.requestKey });
          },
          active.controller.signal,
        );
        if (this.active !== active || !owner || owner.isDestroyed())
          throw Error("回复已停止");
        const state = await this.bridge.read();
        if (
          this.active !== active ||
          state.preferences.revision !== body.revision ||
          state.preferences.generation !== body.generation
        )
          throw Error("对话已变化，请查看历史后重新发送");
        this.lastReplyOwner = owner;
        this.onReply(result.reply);
        reason = "done";
        return result;
      } catch (error) {
        if (active.controller.signal.aborted || this.active !== active)
          throw Error("回复已停止");
        throw error;
      } finally {
        if (this.active === active) {
          this.active = null;
          this.emit({
            type: "generation",
            active: false,
            requestKey: body.requestKey,
            reason,
          });
        }
      }
    }
    if (action === "tone" || action === "archive") {
      this.stop();
      this.onStopVoice();
    }
    return this.bridge.json(action === "tone" ? "preferences" : action, body);
  }
  dispose() {
    this.disposed = true;
    this.reopen = false;
    this.stop();
    this.bridge.dispose();
    this.window?.close();
  }
}
function validateInlineAction(action, payload) {
  if (!["state", "connect", "send", "stop", "stop-voice"].includes(action))
    throw Error("Forbidden inline action");
  return validateAction(action, payload);
}
module.exports = { PetChatWindow, validateAction, validateInlineAction };
