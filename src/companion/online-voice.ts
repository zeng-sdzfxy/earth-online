type PlaybackState = {
  type: "loading" | "playing" | "ended" | "error";
  text: string;
  message?: string;
};
type Dependencies = {
  transport?: typeof fetch;
  audio?: () => HTMLAudioElement;
  objectURL?: (blob: Blob) => string;
  revokeURL?: (url: string) => void;
  onState?: (event: PlaybackState) => void;
};
/** Same-origin raw audio only; no API key or signed provider URL enters the browser. */
export class OnlineCompanionVoice {
  enabled = false;
  available = false;
  private level = 0.65;
  private seen = new Set<string>();
  private epoch = 0;
  private current: {
    controller: AbortController;
    audio?: HTMLAudioElement;
    url?: string;
    text: string;
  } | null = null;
  constructor(private options: Dependencies = {}) {}
  set volume(value: number) {
    this.level = Math.max(0, Math.min(1, value));
    if (this.current?.audio) this.current.audio.volume = this.level;
  }
  get volume() {
    return this.level;
  }
  private notify(event: PlaybackState) {
    this.options.onState?.(event);
  }
  private release() {
    const old = this.current;
    this.current = null;
    if (old) {
      old.controller.abort();
      if (old.audio) {
        old.audio.onended = null;
        old.audio.onerror = null;
        old.audio.onplay = null;
        old.audio.pause();
      }
      if (old.url) (this.options.revokeURL ?? URL.revokeObjectURL)(old.url);
    }
    return old;
  }
  stop() {
    this.epoch++;
    const old = this.release();
    if (old) this.notify({ type: "ended", text: old.text });
  }
  say(
    id: string,
    raw: string,
    kind: "reply" | "task" | "system" | "greeting" = "system",
  ) {
    if (!this.enabled || this.seen.has(id)) return false;
    const text = raw
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .trim()
      .slice(0, 240);
    if (!text) return false;
    if (!this.available) {
      this.notify({
        type: "error",
        text,
        message: "千雪在线语音暂未就绪，文字仍保留。",
      });
      return false;
    }
    this.stop();
    this.seen.add(id);
    if (this.seen.size > 256)
      this.seen.delete(this.seen.values().next().value!);
    const epoch = this.epoch,
      current = { controller: new AbortController(), text } as NonNullable<
        OnlineCompanionVoice["current"]
      >;
    this.current = current;
    this.notify({ type: "loading", text });
    void (async () => {
      try {
        const response = await (this.options.transport ?? fetch)(
          "/api/speech/synthesize",
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text,
              kind,
              consent: "chelsie-v1",
              requestKey: crypto.randomUUID(),
            }),
            signal: current.controller.signal,
          },
        );
        if (epoch !== this.epoch) return;
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(
            typeof error.error === "string"
              ? error.error
              : "在线语音合成失败，文字仍保留。",
          );
        }
        const blob = await response.blob();
        if (epoch !== this.epoch) return;
        if (
          !blob.size ||
          blob.size > 10 * 1024 * 1024 ||
          !/^audio\//.test(blob.type)
        )
          throw new Error("没有收到可播放语音，文字仍保留。");
        const audio = (this.options.audio ?? (() => new Audio()))();
        current.audio = audio;
        current.url = (this.options.objectURL ?? URL.createObjectURL)(blob);
        audio.src = current.url;
        audio.volume = this.level;
        audio.onplay = () => {
          if (epoch === this.epoch) this.notify({ type: "playing", text });
        };
        audio.onended = () => {
          if (epoch !== this.epoch) return;
          this.release();
          this.notify({ type: "ended", text });
        };
        audio.onerror = () => {
          if (epoch !== this.epoch) return;
          this.release();
          this.notify({
            type: "error",
            text,
            message: "千雪语音播放失败，点击互动可再试；未自动重试。",
          });
        };
        await audio.play();
      } catch (error) {
        if (epoch !== this.epoch || current.controller.signal.aborted) return;
        this.release();
        this.notify({
          type: "error",
          text,
          message:
            error instanceof Error
              ? error.message
              : "在线语音失败，文字仍保留。",
        });
      }
    })();
    return true;
  }
}
