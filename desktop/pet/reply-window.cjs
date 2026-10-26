const path = require("node:path");
const { placeReply } = require("./reply-layout.cjs");
class FloatingReply {
  constructor({
    BrowserWindow,
    screen,
    anchor,
    visible,
    percent,
    topmost = () => true,
  }) {
    Object.assign(this, {
      BrowserWindow,
      screen,
      anchor,
      visible,
      percent,
      topmost,
    });
    this.text = "";
    this.label = "白龙少女";
  }
  ensure() {
    if (this.window && !this.window.isDestroyed()) return;
    const win = new this.BrowserWindow({
      width: 300,
      height: 120,
      frame: false,
      transparent: true,
      backgroundColor: "#00000000",
      hasShadow: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      alwaysOnTop: this.topmost(),
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "reply-preload.cjs"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        devTools: false,
        spellcheck: false,
      },
    });
    this.window = win;
    win.once("ready-to-show", () => this.paint());
    win.setIgnoreMouseEvents(true, { forward: true });
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.on("closed", () => {
      if (this.window === win) this.window = null;
    });
    win
      .loadFile(path.join(__dirname, "reply.html"))
      .then(() => {
        if (!win.isDestroyed()) this.paint();
      })
      .catch(() => win.close());
  }
  update(text, label = "白龙少女", expire = true) {
    this.text = String(text ?? "").slice(0, 12000);
    this.label = label;
    clearTimeout(this.timer);
    if (!this.text || !this.visible()) {
      this.hide();
      return;
    }
    this.ensure();
    this.paint();
    if (expire) this.timer = setTimeout(() => this.hide(), 8000);
  }
  paint() {
    const win = this.window,
      anchor = this.anchor();
    if (!win || win.isDestroyed() || !anchor || !this.text || !this.visible())
      return;
    const layout = placeReply(
        anchor,
        this.screen.getAllDisplays(),
        this.percent(),
        this.text.length,
      ),
      { side, ...bounds } = layout;
    this.layout = layout;
    win.setBounds(bounds);
    win.webContents.setZoomFactor(this.percent() / 100);
    if (!win.webContents.isLoadingMainFrame()) {
      win.webContents.send("pet:reply", {
        text: this.text.slice(0, 240),
        long: this.text.length > 240,
        label: this.label,
        side,
      });
      win.showInactive();
    }
  }
  speech(value) {
    if (value.type === "text") {
      this.streamKey = null;
      this.speechId = value.id;
      this.update(this.nextText ?? value.text, this.nextLabel ?? "白龙少女");
      this.nextText = null;
      this.nextLabel = null;
    } else if (value.id === this.speechId) {
      if (value.type === "start") clearTimeout(this.timer);
      else if (value.type === "clear") {
        this.speechId = null;
        this.hide();
      } else if (value.type === "end") {
        this.update(
          this.text + (value.error ? "（本机语音暂不可用）" : ""),
          this.label,
        );
      }
    }
  }
  chat(value) {
    if (value.type === "generation" && value.active) {
      this.streamKey = value.requestKey;
      this.partial = "";
      this.update("正在回应…", "AI回应中 · 未完成", false);
    } else if (value.type === "delta" && value.requestKey === this.streamKey) {
      this.partial = (this.partial + value.text).slice(0, 12000);
      this.update(this.partial, "AI回应中 · 未完成", false);
    } else if (
      value.type === "generation" &&
      !value.active &&
      value.requestKey === this.streamKey &&
      value.reason !== "done"
    ) {
      this.streamKey = null;
      this.update(this.partial || "本次回答已停止。", "AI回应 · 未完成");
    }
  }
  hide() {
    clearTimeout(this.timer);
    this.text = "";
    this.streamKey = null;
    if (this.window && !this.window.isDestroyed()) this.window.hide();
  }
  warning(text) {
    if (text) {
      if (
        text !== this.warningText ||
        (!this.window?.isVisible() && this.visible())
      )
        this.update(text, "桌宠提示", false);
    } else if (this.warningText && this.label === "桌宠提示") this.hide();
    this.warningText = text;
  }
  dispose() {
    this.hide();
    this.window?.close();
  }
}
module.exports = { FloatingReply };
