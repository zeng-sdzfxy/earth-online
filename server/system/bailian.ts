import { DomainError } from "../store.ts";
export interface AIProvider {
  status(): {
    configured: boolean;
    region: string;
    model: string;
    source: string;
  };
  json(instruction: string, context: unknown): Promise<unknown>;
  chat(instruction: string, context: unknown): Promise<string>;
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
  constructor(private transport: typeof fetch = fetch) {}
  status() {
    return {
      configured: !!this.key,
      region: this.region,
      model: this.model,
      source: this.source,
    };
  }
  useOwnerCredential(key: string) {
    this.key = key;
    this.region = "beijing";
    this.model = "deepseek-v4.1-flash";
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
  private async request(instruction: string, context: unknown, json: boolean) {
    if (!this.key)
      throw new DomainError(
        "宿主，系统暂时正在维护。你的问答可以先保存，稍后继续。",
        503,
      );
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
            temperature: 0.3,
            max_tokens: 4096,
            enable_thinking: false,
            ...(json ? { response_format: { type: "json_object" } } : {}),
          }),
          signal: AbortSignal.timeout(90000),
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
    };
    const content = result.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim())
      throw new DomainError("宿主，我还没有形成完整的回答，请再试一次。", 502);
    return content;
  }
}
