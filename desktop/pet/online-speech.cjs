const { safeSpeechText } = require("./speech.cjs");
let nextPlaybackId = 1;
function validAudioAck(value) {
  return (
    !!value &&
    typeof value === "object" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    ((Object.keys(value).length === 2 &&
      ["start", "end", "error"].includes(value.event)) ||
      (Object.keys(value).length === 3 &&
        value.event === "phrase" &&
        Number.isSafeInteger(value.index) &&
        value.index >= 0 &&
        value.index < 240))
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
  beginReply() {
    if (!this.bridge.connected || typeof this.bridge.stream !== "function")
      return null;
    this.stop();
    const id = (this.sequence = nextPlaybackId++);
    this.current = {
      id,
      live: true,
      queue: [],
      phrases: [],
      accepting: true,
      pumping: false,
      total: 0,
    };
    this.lastId = id;
    this.error = "";
    this.busy = true;
    this.abort = new AbortController();
    this.onEvent({ type: "text", id, text: "正在组织语音…" });
    this.timeout = setTimeout(() => this.finish(id, "语音播放超时"), 120000);
    this.timeout.unref?.();
    return id;
  }
  appendReply(id, raw) {
    const current = this.current;
    if (!current?.live || id !== this.sequence || !current.accepting) return;
    const text = safeSpeechText(raw).slice(0, 240 - current.total);
    if (!text) return;
    current.total += text.length;
    const phrase = { index: current.phrases.length, text };
    current.phrases.push(phrase);
    current.queue.push(phrase);
    void this.pumpReply(current);
  }
  completeReply(id) {
    if (!this.current?.live || id !== this.sequence) return;
    this.current.accepting = false;
    void this.pumpReply(this.current);
  }
  async pumpReply(current) {
    if (current.pumping || current.doneSent) return;
    current.pumping = true;
    const { id } = current,
      abort = this.abort;
    try {
      while (
        current.queue.length &&
        this.current === current &&
        !abort.signal.aborted
      ) {
        const phrase = current.queue.shift();
        await this.bridge.stream(phrase.text, "reply", abort.signal, (data) => {
          if (this.current === current && !abort.signal.aborted)
            this.onEvent({
              type: "audio-pcm",
              id,
              data,
              phrase: phrase.index,
              volume: Math.max(0, Math.min(1, this.volume)),
            });
        });
        if (this.current !== current || abort.signal.aborted) return;
        this.onEvent({ type: "audio-phrase-end", id });
      }
      if (
        this.current === current &&
        !abort.signal.aborted &&
        !current.accepting
      ) {
        current.doneSent = true;
        this.onEvent({ type: "audio-done", id });
      }
    } catch {
      if (this.current === current && !abort.signal.aborted)
        this.finish(id, "千雪语音中断，未自动重试；文字仍保留");
    } finally {
      current.pumping = false;
    }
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
    if (value.event === "phrase") {
      const phrase = this.current.phrases?.[value.index];
      if (!phrase) return false;
      this.onEvent({
        type: "phrase",
        id: value.id,
        text: phrase.text,
        index: value.index,
      });
      return true;
    }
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
