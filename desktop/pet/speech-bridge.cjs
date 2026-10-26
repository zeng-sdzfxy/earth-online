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
  async disconnect() {
    await super.disconnect();
    this.error = "未连接千雪在线语音";
    this.onChange();
  }
}
module.exports = { SpeechBridge };
