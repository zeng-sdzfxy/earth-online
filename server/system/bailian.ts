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
  private region = process.env.BAILIAN_REGION ?? "beijing";
  private model = process.env.BAILIAN_MODEL ?? "deepseek-v4.1-flash";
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
  async configure(key: string, region: string, model: string) {
    if (!ENDPOINTS[region]) throw new DomainError("请选择有效百炼地域");
    const previous = {
      key: this.key,
      region: this.region,
      model: this.model,
      source: this.source,
    };
    this.key = key;
    this.region = region;
    this.model = model;
    this.source = "session";
    try {
      await this.json(
        'Return JSON: {"ok":true}. This is a connection check.',
        {},
      );
    } catch (error) {
      Object.assign(this, previous);
      throw error;
    }
    return this.status();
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
      throw new DomainError("模型返回格式不完整，请重试", 502);
    }
  }
  async chat(instruction: string, context: unknown) {
    return this.request(instruction, context, false);
  }
  private async request(instruction: string, context: unknown, json: boolean) {
    if (!this.key) throw new DomainError("请先在系统设置中连接阿里云百炼", 503);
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
        "模型连接超时或网络不可用，答案已保留，请稍后重试",
        502,
      );
    }
    if (!response.ok) {
      const message =
        response.status === 401 || response.status === 403
          ? "模型授权失败，请检查 API Key、地域与模型权限"
          : response.status === 429
            ? "百炼限流或额度不足，请稍后重试"
            : response.status === 400 || response.status === 404
              ? "模型或请求不受支持，请检查模型 ID 与地域"
              : "百炼服务暂不可用";
      throw new DomainError(message, 502);
    }
    const result = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = result.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim())
      throw new DomainError("模型没有返回有效内容，请重试", 502);
    return content;
  }
}
