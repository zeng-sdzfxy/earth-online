const { randomUUID } = require("node:crypto");
const { TaskBridge } = require("./task-bridge.cjs");
class SpeechBridge extends TaskBridge {
  constructor(options) {
    super({ ...options, purpose: "speech" });
    this.error = "未连接千雪在线语音";
  }
  async read() {
    const generation = this.generation;
    const r = await this.session.fetch(this.base + "/api/speech/status", {
      credentials: "include",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (generation !== this.generation) throw Error("Voice connection revoked");
    if (!r.ok) {
      this.connected = false;
      this.error = "语音连接失败，请使用原账号重新连接";
      throw Error(this.error);
    }
    const value = await r.json();
    if (generation !== this.generation) throw Error("Voice connection revoked");
    if (!value.available) {
      this.connected = false;
      this.error = "在线声线尚未配置，当前仅显示文字";
      this.onChange();
      throw Error(this.error);
    }
    this.connected = true;
    this.error = "";
    return value;
  }
  async synthesize(text, kind, signal) {
    if (!this.connected) throw Error("Voice not connected");
    const generation = this.generation;
    const r = await this.session.fetch(this.base + "/api/speech/synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: this.base },
      credentials: "include",
      redirect: "error",
      body: JSON.stringify({
        text,
        kind,
        requestKey: randomUUID(),
        consent: "chelsie-v1",
      }),
      signal,
    });
    if (generation !== this.generation || signal?.aborted)
      throw Error("Voice connection revoked");
    if (r.status === 401) {
      this.connected = false;
      this.error = "语音会话失效，请重新连接";
      this.onChange();
    }
    if (!r.ok) throw Error("Voice synthesis failed");
    const mime = r.headers.get("content-type")?.split(";")[0];
    if (
      !["audio/wav", "audio/mpeg"].includes(mime) ||
      Number(r.headers.get("content-length") || 0) > 10 * 1024 * 1024
    )
      throw Error("Invalid speech audio");
    const audio = Buffer.from(await r.arrayBuffer());
    if (
      audio.length > 10 * 1024 * 1024 ||
      generation !== this.generation ||
      signal?.aborted
    )
      throw Error("Voice connection revoked");
    return { mime, data: audio.toString("base64") };
  }
  async stream(text, kind, signal, onChunk) {
    if (!this.connected) throw Error("Voice not connected");
    const generation = this.generation;
    const scope = AbortSignal.any([
      AbortSignal.timeout(90000),
      ...(signal ? [signal] : []),
    ]);
    const response = await this.session.fetch(
      this.base + "/api/speech/synthesize",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: this.base,
          Accept: "application/x-ndjson",
        },
        credentials: "include",
        redirect: "error",
        signal: scope,
        body: JSON.stringify({
          text,
          kind,
          requestKey: randomUUID(),
          consent: "chelsie-v1",
        }),
      },
    );
    if (response.status === 401 && generation === this.generation) {
      this.connected = false;
      this.error = "语音会话失效，请重新连接";
      this.onChange();
    }
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/x-ndjson")
    )
      throw Error("Voice stream unavailable");
    const reader = response.body?.getReader();
    if (!reader) throw Error("Voice stream missing");
    const cancel = () => {
      void reader.cancel().catch(() => {});
    };
    scope.addEventListener("abort", cancel, { once: true });
    let buffer = "",
      total = 0,
      bytes = 0,
      format = false,
      done = false;
    const decoder = new TextDecoder();
    try {
      while (true) {
        scope.throwIfAborted();
        if (generation !== this.generation)
          throw Error("Voice connection revoked");
        const part = await reader.read();
        bytes += part.value?.length ?? 0;
        if (bytes > 15 * 1024 * 1024) throw Error("Voice stream too large");
        buffer += decoder.decode(part.value, { stream: !part.done });
        const lines = buffer.split("\n");
        buffer = lines.pop();
        if (buffer.length > 128 * 1024) throw Error("Invalid voice frame");
        if (part.done && buffer.trim()) throw Error("Truncated voice frame");
        for (const line of lines) {
          if (!line.trim()) continue;
          scope.throwIfAborted();
          if (
            generation !== this.generation ||
            done ||
            line.length > 128 * 1024
          )
            throw Error("Voice connection revoked");
          const value = JSON.parse(line);
          if (
            value.type === "format" &&
            !format &&
            Object.keys(value).length === 4 &&
            value.sampleRate === 24000 &&
            value.channels === 1 &&
            value.encoding === "pcm_s16le"
          )
            format = true;
          else if (
            value.type === "pcm" &&
            format &&
            Object.keys(value).length === 2 &&
            typeof value.data === "string" &&
            /^[A-Za-z0-9+/]+={0,2}$/.test(value.data)
          ) {
            const size = Buffer.from(value.data, "base64").length;
            total += size;
            if (!size || size % 2 || total > 10 * 1024 * 1024)
              throw Error("Invalid PCM");
            onChunk(value.data);
          } else if (
            value.type === "done" &&
            format &&
            total &&
            Object.keys(value).length === 1
          )
            done = true;
          else throw Error("Voice stream interrupted");
        }
        if (part.done) break;
      }
      scope.throwIfAborted();
      if (!done || generation !== this.generation)
        throw Error("Voice stream truncated");
    } finally {
      scope.removeEventListener("abort", cancel);
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  async disconnect() {
    await super.disconnect();
    this.error = "未连接千雪在线语音";
    this.onChange();
  }
}
module.exports = { SpeechBridge };
