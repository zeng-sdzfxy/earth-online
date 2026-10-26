const { validateSnapshot } = require("./reminders.cjs");
class TaskBridge {
  constructor({
    BrowserWindow,
    session,
    base,
    onChange = () => {},
    purpose = "tasks",
  }) {
    const url = new URL(base);
    if (
      url.protocol !== "http:" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/" ||
      url.username ||
      url.password
    )
      throw Error("Invalid task origin");
    this.base = url.origin;
    this.BrowserWindow = BrowserWindow;
    this.onChange = onChange;
    this.connected = false;
    this.timezone = "Asia/Shanghai";
    this.error = "未连接今日任务";
    this.generation = 0;
    this.chatPurpose = purpose === "chat";
    this.speechPurpose = purpose === "speech";
    this.connectPath = this.speechPurpose
      ? "/pet-speech-connect"
      : this.chatPurpose
        ? "/pet-chat-connect"
        : "/pet-connect";
    this.connectedPath = this.speechPurpose
      ? "/pet-speech-connected"
      : this.chatPurpose
        ? "/pet-chat-connected"
        : "/pet-connected";
    this.session = session.fromPartition(
      `pet-${this.speechPurpose ? "speech" : this.chatPurpose ? "chat" : "task"}-session-${process.pid}`,
      {
        cache: false,
      },
    );
    this.session.setPermissionRequestHandler((_web, _permission, done) =>
      done(false),
    );
    this.session.setPermissionCheckHandler(() => false);
    this.session.webRequest.onBeforeRequest((details, done) => {
      let allowed = false;
      try {
        const target = new URL(details.url);
        const paths = this.speechPurpose
          ? [
              this.connectPath,
              this.connectedPath,
              "/pet-connect.js",
              "/pet-connect.css",
              "/api/auth/login",
              "/api/auth/logout",
              "/api/speech/status",
              "/api/speech/synthesize",
            ]
          : this.chatPurpose
            ? [
                this.connectPath,
                this.connectedPath,
                "/pet-connect.js",
                "/pet-connect.css",
                "/api/auth/login",
                "/api/auth/logout",
                ...[
                  "state",
                  "stream",
                  "history",
                  "archives",
                  "preferences",
                  "archive",
                ].map((p) => "/api/pet/chat/" + p),
              ]
            : [
                "/pet-connect",
                "/pet-connected",
                "/pet-connect.js",
                "/pet-connect.css",
                "/api/auth/login",
                "/api/auth/logout",
                "/api/pet/tasks/today",
              ];
        allowed =
          target.origin === this.base &&
          paths.includes(target.pathname) &&
          !target.search;
      } catch {}
      done({ cancel: !allowed });
    });
  }
  async read() {
    const generation = this.generation;
    const response = await this.session.fetch(
      this.base + "/api/pet/tasks/today",
      {
        credentials: "include",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      },
    );
    if (generation !== this.generation) throw Error("Task connection revoked");
    if (response.status === 401) {
      this.connected = false;
      this.error = "任务会话已失效，请重新连接";
      this.onChange();
      throw Error(this.error);
    }
    if (!response.ok) {
      this.error =
        response.status === 404
          ? "主系统需更新后才能连接任务"
          : "今日任务暂时无法读取";
      this.onChange();
      throw Error(this.error);
    }
    const value = validateSnapshot(await response.json());
    if (generation !== this.generation) throw Error("Task connection revoked");
    this.connected = true;
    this.timezone = value.timezone;
    this.error = "";
    return value;
  }
  connect() {
    if (this.disconnecting) return;
    if (this.window && !this.window.isDestroyed()) {
      this.window.show();
      this.window.focus();
      return;
    }
    this.generation++;
    const window = new this.BrowserWindow({
      width: 520,
      height: 500,
      title: this.speechPurpose
        ? "连接千雪在线语音 · 使用原账号"
        : this.chatPurpose
          ? "连接白龙对话 · 使用原账号"
          : "连接今日任务 · 使用原账号",
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        session: this.session,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        devTools: false,
      },
    });
    this.window = window;
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (event, target) => {
      try {
        const url = new URL(target);
        if (
          url.origin !== this.base ||
          ![this.connectPath, this.connectedPath].includes(url.pathname)
        )
          event.preventDefault();
      } catch {
        event.preventDefault();
      }
    });
    window.webContents.on("did-navigate", async (_event, target) => {
      if (target === this.base + this.connectedPath)
        try {
          await this.read();
          if (!window.isDestroyed()) window.close();
          this.onChange(true);
        } catch {
          this.onChange();
        }
    });
    window.on("closed", () => {
      if (this.window === window) {
        this.window = null;
        if (!this.connected) this.generation++;
      }
      this.onChange();
    });
    window
      .loadURL(this.base + this.connectPath)
      .then(() => {
        if (!window.isDestroyed()) window.show();
      })
      .catch(() => {
        this.error = "任务连接页暂不可用";
        if (!window.isDestroyed()) window.close();
        this.onChange();
      });
    this.onChange();
  }
  async disconnect() {
    this.disconnecting = true;
    this.generation++;
    this.connected = false;
    this.error = "未连接今日任务";
    this.window?.close();
    this.onChange();
    try {
      await this.session.fetch(this.base + "/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: this.base },
        body: "{}",
        credentials: "include",
        redirect: "error",
        signal: AbortSignal.timeout(3000),
      });
    } catch {}
    await this.session.clearStorageData();
    this.disconnecting = false;
    this.onChange();
  }
  dispose() {
    this.generation++;
    this.connected = false;
    this.window?.close();
  }
}
module.exports = { TaskBridge };
