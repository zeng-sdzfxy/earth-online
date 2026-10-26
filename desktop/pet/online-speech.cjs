const { safeSpeechText } = require("./speech.cjs");
let nextPlaybackId = 1;
function validAudioAck(value) {
  return (
    !!value &&
    typeof value === "object" &&
    Object.keys(value).length === 2 &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    ["start", "end", "error"].includes(value.event)
  );
}
class OnlineSpeech {
  constructor({ bridge, onEvent = () => {}, volume = 0.65 }) {
    Object.assign(this, { bridge, onEvent, volume });
    this.sequence = nextPlaybackId++;
    this.busy = false;
    this.error = "";
  }
  async init() {
    return this.status();
  }
  status() {
    return {
      available: !!this.bridge.connected,
      voice: "千雪 · 在线女声",
      busy: this.busy,
      error: this.error,
      online: true,
      connected: !!this.bridge.connected,
    };
  }
  stop(clear = false) {
    const old =
      this.current ?? (clear && this.lastId ? { id: this.lastId } : null);
    this.sequence = nextPlaybackId++;
    clearTimeout(this.timeout);
    this.abort?.abort();
    this.abort = null;
    this.current = null;
    this.busy = false;
    if (clear) this.lastId = null;
    if (old) {
      this.onEvent({ type: "audio-stop", id: old.id });
      this.onEvent({ type: clear ? "clear" : "end", id: old.id });
    }
  }
  say(input, enabled = true, kind = "system") {
    const text = safeSpeechText(input);
    if (!text) return null;
    this.stop();
    const id = (this.sequence = nextPlaybackId++);
    this.current = { id, text };
    this.lastId = id;
    this.error = "";
    this.onEvent({ type: "text", id, text });
    if (!enabled) {
      this.current = null;
      return id;
    }
    if (!this.bridge.connected) {
      this.error = "请右键连接千雪在线语音；当前仅显示文字";
      this.current = null;
      this.onEvent({ type: "end", id, error: this.error });
      return id;
    }
    this.busy = true;
    const abort = new AbortController();
    this.abort = abort;
    if (typeof this.bridge.stream === "function") {
      // Forward each PCM frame immediately; never collect the full reply first.
      this.timeout = setTimeout(() => this.finish(id, "语音播放超时"), 120000);
      this.timeout.unref?.();
      void this.bridge
        .stream(
          text,
          ["reply", "task", "system", "greeting"].includes(kind)
            ? kind
            : "system",
          abort.signal,
          (data) => {
            if (id === this.sequence && !abort.signal.aborted)
              this.onEvent({
                type: "audio-pcm",
                id,
                data,
                volume: Math.max(0, Math.min(1, this.volume)),
              });
          },
        )
        .then(() => {
          if (id === this.sequence && !abort.signal.aborted)
            this.onEvent({ type: "audio-done", id });
        })
        .catch(() => {
          if (id === this.sequence && !abort.signal.aborted)
            this.finish(id, "千雪语音中断，未自动重试；文字仍保留");
        });
      return id;
    }
    void this.bridge
      .synthesize(
        text,
        ["reply", "task", "system", "greeting"].includes(kind)
          ? kind
          : "system",
        abort.signal,
      )
      .then((result) => {
        if (id !== this.sequence || abort.signal.aborted) return;
        if (
          !result ||
          !["audio/wav", "audio/mpeg"].includes(result.mime) ||
          typeof result.data !== "string" ||
          result.data.length > 14 * 1024 * 1024
        )
          throw Error("Invalid audio");
        this.onEvent({
          type: "audio",
          id,
          data: result.data,
          mime: result.mime,
          volume: Math.max(0, Math.min(1, this.volume)),
        });
        this.timeout = setTimeout(
          () => this.finish(id, "语音播放未启动，文字仍保留"),
          15000,
        );
        this.timeout.unref?.();
      })
      .catch(() => {
        if (id === this.sequence && !abort.signal.aborted)
          this.finish(id, "千雪语音暂时不可用，未自动重试；文字仍保留");
      });
    return id;
  }
  finish(id, error = "") {
    if (id !== this.sequence || !this.current) return;
    clearTimeout(this.timeout);
    this.abort?.abort();
    this.error = error;
    this.current = null;
    this.abort = null;
    this.busy = false;
    this.onEvent({ type: "audio-stop", id });
    this.onEvent({ type: "end", id, error });
  }
  ack(value) {
    if (!validAudioAck(value) || value.id !== this.sequence || !this.current)
      return false;
    clearTimeout(this.timeout);
    if (value.event === "start") {
      this.onEvent({ type: "start", id: value.id });
      this.timeout = setTimeout(
        () => this.finish(value.id, "语音播放超时"),
        120000,
      );
      this.timeout.unref?.();
    } else
      this.finish(
        value.id,
        value.event === "error" ? "语音播放失败，文字仍保留" : "",
      );
    return true;
  }
}
module.exports = { OnlineSpeech, validAudioAck };
