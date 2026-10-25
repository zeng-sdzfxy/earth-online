const { spawn } = require("node:child_process");
const path = require("node:path");
function safeSpeechText(text) {
  if (typeof text !== "string") throw Error("Invalid speech text");
  return text
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}
class WindowsSpeech {
  constructor(options = {}) {
    this.spawn = options.spawn ?? spawn;
    this.onEvent = options.onEvent ?? (() => {});
    this.renderDirectory = options.renderDirectory;
    this.available = false;
    this.voice = "";
    this.busy = false;
    this.sequence = 0;
    this.error = "";
  }
  args(extra = []) {
    return [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle",
      "Hidden",
      "-File",
      path.join(__dirname, "speech.ps1"),
      ...extra,
    ];
  }
  executable() {
    return path.join(
      process.env.SystemRoot ?? "C:\\Windows",
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    );
  }
  async init() {
    try {
      const output = await new Promise((resolve, reject) => {
        const child = this.spawn(this.executable(), this.args(["-List"]), {
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        });
        let data = "";
        const timer = setTimeout(() => {
          child.kill();
          reject(Error("Voice query timed out"));
        }, 10000);
        child.stdout.on("data", (chunk) => {
          data += chunk.toString("utf8");
        });
        child.on("error", (e) => {
          clearTimeout(timer);
          reject(e);
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          code === 0 ? resolve(data) : reject(Error("Voice query failed"));
        });
      });
      const voices = JSON.parse(String(output).replace(/^\uFEFF/, ""));
      const voice =
        voices.find((v) => v.culture === "zh-CN") ??
        voices.find((v) => /^zh/.test(v.culture));
      this.available = !!voice;
      this.voice = voice?.name ?? "";
    } catch {
      this.available = false;
    }
    return this.status();
  }
  status() {
    return {
      available: this.available,
      voice: this.voice,
      busy: this.busy,
      error: this.error,
    };
  }
  stop(clear = false) {
    const old =
      this.current ?? (clear && this.lastId ? { id: this.lastId } : null);
    if (clear) this.lastId = null;
    this.sequence++;
    this.current = null;
    this.busy = false;
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
    if (old) this.onEvent({ type: clear ? "clear" : "end", id: old.id });
  }
  say(input, enabled = true) {
    const text = safeSpeechText(input);
    if (!text) return null;
    this.stop();
    const id = ++this.sequence;
    this.current = { id, text };
    this.lastId = id;
    this.error = "";
    this.onEvent({ type: "text", id, text });
    if (!enabled || !this.available) {
      this.current = null;
      return id;
    }
    this.busy = true;
    const extra = this.renderDirectory
      ? [
          "-RenderPath",
          path.join(this.renderDirectory, `speech-${process.pid}-${id}.wav`),
        ]
      : [];
    let child;
    try {
      child = this.spawn(this.executable(), this.args(extra), {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch {
      this.busy = false;
      this.error = "本机语音播放失败，文字仍保留";
      this.onEvent({ type: "end", id, error: this.error });
      return id;
    }
    this.child = child;
    let data = "";
    child.stdout.on("data", (chunk) => {
      data += chunk.toString("utf8");
      let cut;
      while ((cut = data.indexOf("\n")) >= 0) {
        const line = data.slice(0, cut).trim();
        data = data.slice(cut + 1);
        if (id !== this.sequence) continue;
        try {
          if (JSON.parse(line).event === "start")
            this.onEvent({ type: "start", id });
        } catch {}
      }
    });
    const finish = (code) => {
      if (id !== this.sequence) return;
      this.busy = false;
      this.child = null;
      this.current = null;
      if (code !== 0) this.error = "本机语音播放失败，文字仍保留";
      this.onEvent({ type: "end", id, error: this.error });
    };
    child.on("error", () => finish(1));
    child.on("close", finish);
    child.stdin.on?.("error", () => {});
    child.stdin.end(JSON.stringify({ text, voice: this.voice }));
    return id;
  }
}
module.exports = { WindowsSpeech, safeSpeechText };
