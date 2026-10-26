// Only this reply's first 240 characters are eligible. No history lookup occurs.
class LiveReplyVoice {
  constructor({ speech, allowed, paint }) {
    Object.assign(this, { speech, allowed, paint });
  }
  chat(value) {
    if (value.type === "generation" && value.active) {
      this.state = null;
      if (!this.allowed()) return false;
      const id = this.speech().beginReply?.();
      if (!id) return false;
      this.state = {
        id,
        key: value.requestKey,
        received: "",
        pending: "",
        sentences: 0,
        done: false,
        cancelled: false,
      };
      this.paint("正在组织语音…", "AI回应中 · 未完成");
      return true;
    }
    const state = this.state;
    if (!state || value.requestKey !== state.key) return false;
    if (value.type === "delta") {
      if (!this.allowed() || state.cancelled) return false;
      const part = value.text.slice(
        0,
        Math.max(0, 240 - state.received.length),
      );
      state.received += part;
      state.pending += part;
      this.flush(false);
      return true;
    }
    if (
      value.type === "generation" &&
      !value.active &&
      value.reason !== "done"
    ) {
      state.cancelled = true;
      this.speech().stop(true);
      this.paint(state.received || "本次回答已停止。", "AI回应 · 未完成", true);
      return true;
    }
    return !state.cancelled;
  }
  flush(final) {
    const state = this.state;
    while (state?.pending) {
      if (state.sentences >= 7 && !final) break;
      const boundary = state.pending.search(/[。！？!?；;\n]/);
      let length =
        state.sentences >= 7 && final
          ? state.pending.length
          : boundary >= 0
            ? boundary + 1
            : state.pending.length >= 48
              ? 48
              : final
                ? state.pending.length
                : 0;
      if (!length) break;
      const text = state.pending.slice(0, length);
      state.pending = state.pending.slice(length);
      state.sentences++;
      this.speech().appendReply(state.id, text);
    }
  }
  complete(reply) {
    const state = this.state;
    if (!state) return false;
    state.done = true;
    state.reply = reply;
    if (state.cancelled || !this.allowed()) {
      this.speech().stop(true);
      this.paint(reply, "白龙 · AI回答", true);
    } else {
      this.flush(true);
      this.speech().completeReply(state.id);
    }
    return true;
  }
  speechEvent(value) {
    const state = this.state;
    if (!state || value.id !== state.id) return false;
    if (value.type === "phrase") {
      if (!state.cancelled)
        this.paint(
          value.text,
          state.done ? "白龙 · 正在朗读" : "AI回应中 · 未完成",
        );
      return true;
    }
    if (value.type === "clear") {
      state.cancelled = true;
      return false;
    }
    if (value.type === "end") {
      if (value.error) state.cancelled = true;
      this.paint(
        (state.done ? state.reply : state.received) +
          (value.error ? `（${value.error}）` : ""),
        state.done ? "白龙 · AI回答" : "AI回应中 · 未完成",
        true,
      );
      return true;
    }
    return false;
  }
}
module.exports = { LiveReplyVoice };
