import { responseLines } from "../../src/system/stream.ts";
import { DomainError } from "../domain/error.ts";
import { modelSettingsSchema, type ModelSettings } from "../ai/settings.ts";
import type { ModelMeter } from "../ai/meter.ts";
export interface AIProvider {
  usageSummary?(): unknown;
  status(): {
    configured: boolean;
    region: string;
    model: string;
    source: string;
  };
  json(instruction: string, context: unknown): Promise<unknown>;
  chat(instruction: string, context: unknown): Promise<string>;
  chatStream?(
    instruction: string,
    context: unknown,
    signal?: AbortSignal,
  ): AsyncIterable<string>;
}
const ENDPOINTS: Record<string, string> = {
  beijing: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  singapore: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  hongkong: "https://cn-hongkong.dashscope.aliyuncs.com/compatible-mode/v1",
  virginia: "https://dashscope-us.aliyuncs.com/compatible-mode/v1",
};
export class BailianClient implements AIProvider {
  private key = process.env.DASHSCOPE_API_KEY ?? "";
  private region = "beijing";
  private model = "deepseek-v4.1-flash";
  private source = this.key
    ? (process.env.BAILIAN_KEY_SOURCE ?? "environment")
    : "none";
  private settings: ModelSettings;
  private invalidConfiguration = false;
  disableConfiguration() {
    this.invalidConfiguration = true;
  }
  constructor(
    private transport: typeof fetch = fetch,
    private options: { settings?: ModelSettings; meter?: ModelMeter } = {},
  ) {
    this.settings = modelSettingsSchema.parse(options.settings ?? {});
    this.region = this.settings.region;
    this.model = this.settings.model;
  }
  usageSummary() {
    return this.options.meter?.summary(this.settings) ?? { available: false };
  }
  status() {
    return {
      configured: !!this.key && !this.invalidConfiguration,
      region: this.region,
      model: this.model,
      source: this.source,
    };
  }
  useOwnerCredential(key: string) {
    this.key = key;
    this.source = "owner-encrypted";
  }
  async json(instruction: string, context: unknown) {
    const content = await this.request(
      `${instruction}\n只返回合法 JSON 对象。`,
      context,
      true,
    );
    try {
      return JSON.parse(content);
    } catch {
      throw new DomainError("宿主，这次分析没有完成，请稍后再试。", 502);
    }
  }
  async chat(instruction: string, context: unknown) {
    return this.request(instruction, context, false);
  }
  async *chatStream(
    instruction: string,
    context: unknown,
    signal?: AbortSignal,
  ) {
    if (!this.key || this.invalidConfiguration)
      throw new DomainError("系统正在恢复连接，请稍后再试。", 503);
    const call = this.options.meter?.start("stream", this.settings) ?? null;
    let usage: unknown,
      success = false;
    try {
      const response = await this.transport(
        `${ENDPOINTS[this.region]}/chat/completions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: this.model,
            messages: [
              { role: "system", content: instruction },
              { role: "user", content: JSON.stringify(context) },
            ],
            stream: true,
            stream_options: { include_usage: true },
            temperature: this.settings.temperature,
            max_tokens: this.settings.streamMaxTokens,
            enable_thinking: this.settings.enableThinking,
          }),
          signal: signal
            ? AbortSignal.any([
                signal,
                AbortSignal.timeout(this.settings.timeoutMs),
              ])
            : AbortSignal.timeout(this.settings.timeoutMs),
        },
      );
      if (!response.ok) throw new Error("Upstream request failed");
      let content = "",
        complete = false;
      for await (const line of responseLines(response)) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data) continue;
        if (data === "[DONE]") {
          complete = true;
          break;
        }
        const event = JSON.parse(data);
        if (event.usage) usage = event.usage;
        if (event.error) throw new Error("Upstream error");
        const delta = event.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) {
          content += delta;
          yield delta;
        }
      }
      if (!complete || !content.trim()) throw new Error("Incomplete stream");
      success = true;
    } catch {
      throw new DomainError(
        signal?.aborted
          ? "回复已停止。"
          : "回复连接中断，已显示内容可能不完整，请重试。",
        502,
      );
    } finally {
      this.options.meter?.finish(call, success, usage);
    }
  }
  private async request(instruction: string, context: unknown, json: boolean) {
    if (!this.key || this.invalidConfiguration)
      throw new DomainError(
        "宿主，系统暂时正在维护。你的问答可以先保存，稍后继续。",
        503,
      );
    const call =
      this.options.meter?.start(json ? "json" : "chat", this.settings) ?? null;
    let usage: unknown,
      success = false;
    try {
      let response: Response;
      try {
        response = await this.transport(
          `${ENDPOINTS[this.region]}/chat/completions`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${this.key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: this.model,
              messages: [
                { role: "system", content: instruction },
                { role: "user", content: JSON.stringify(context) },
              ],
              stream: false,
              temperature: this.settings.temperature,
              max_tokens: this.settings.jsonMaxTokens,
              enable_thinking: this.settings.enableThinking,
              ...(json ? { response_format: { type: "json_object" } } : {}),
            }),
            signal: AbortSignal.timeout(this.settings.timeoutMs),
          },
        );
      } catch {
        throw new DomainError(
          "宿主，我暂时没能完成分析。你的答案已保留，稍后再试。",
          502,
        );
      }
      if (!response.ok) {
        const message =
          response.status === 401 || response.status === 403
            ? "宿主，系统暂时正在维护，请稍后继续。"
            : response.status === 429
              ? "宿主，系统当前繁忙，请稍后再试。"
              : response.status === 400 || response.status === 404
                ? "宿主，这次请求暂时无法完成，请稍后再试。"
                : "宿主，系统暂时无法回应，请稍后继续。";
        throw new DomainError(message, 502);
      }
      const result = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: unknown;
      };
      usage = result.usage;
      const content = result.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim())
        throw new DomainError(
          "宿主，我还没有形成完整的回答，请再试一次。",
          502,
        );
      success = true;
      return content;
    } finally {
      this.options.meter?.finish(call, success, usage);
    }
  }
}
