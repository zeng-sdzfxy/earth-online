import { z } from "zod";
import { DomainError } from "../domain/error.ts";
export const RESEARCH_SOURCES = [
  {
    key: "habitica",
    name: "Habitica",
    repo: "HabitRPG/habitica",
    scope: "任务与游戏化成长设计",
  },
  {
    key: "dify",
    name: "Dify",
    repo: "langgenius/dify",
    scope: "AI应用编排与授权边界",
  },
  {
    key: "langgraph",
    name: "LangGraph",
    repo: "langchain-ai/langgraph",
    scope: "工作流状态、检查点与人工介入",
  },
] as const;
export interface PublicRelease {
  id: number;
  tag: string;
  name: string;
  url: string;
  publishedAt: string;
  notes: string;
}
export type ReleaseReader = (key: string) => Promise<PublicRelease>;
type Transport = (url: string, options: RequestInit) => Promise<Response>;
export async function fetchPublicRelease(
  key: string,
  transport: Transport = fetch,
): Promise<PublicRelease> {
  const source = RESEARCH_SOURCES.find((s) => s.key === key);
  if (!source) throw new DomainError("公开研究来源不在固定范围内");
  try {
    const response = await transport(
      `https://api.github.com/repos/${source.repo}/releases/latest`,
      {
        method: "GET",
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "EarthOnline-PublicResearch",
        },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        credentials: "omit",
      },
    );
    if (!response.ok)
      throw new DomainError(
        response.status === 403 || response.status === 429
          ? "GitHub访问受限或限流，请稍后手动重试"
          : "GitHub发布资料暂不可用，请稍后重试",
        502,
      );
    const reader = response.body?.getReader();
    if (!reader) throw new DomainError("公开来源返回空内容", 502);
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 250000) {
          await reader.cancel();
          throw new DomainError("公开来源响应过大，未保存结果", 502);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const data = z
      .object({
        id: z.number().int().positive(),
        tag_name: z.string().min(1).max(80),
        name: z.string().nullable().optional(),
        html_url: z.string().url(),
        published_at: z.string().datetime({ offset: true }),
        body: z.string().nullable().optional(),
        draft: z.literal(false),
        prerelease: z.literal(false),
      })
      .parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    const expected = `https://github.com/${source.repo}/releases/tag/`;
    if (
      !data.html_url.startsWith(expected) ||
      decodeURIComponent(data.html_url.slice(expected.length)) !==
        data.tag_name ||
      new URL(data.html_url).search ||
      new URL(data.html_url).hash
    )
      throw new DomainError("公开发布来源链接与项目不匹配，未保存结果", 502);
    return {
      id: data.id,
      tag: data.tag_name,
      name: (data.name ?? data.tag_name).slice(0, 160),
      url: data.html_url,
      publishedAt: data.published_at,
      notes: (data.body ?? "上游未提供发布说明。").slice(0, 1600),
    };
  } catch (e) {
    if (e instanceof DomainError) throw e;
    throw new DomainError(
      "公开来源超时、网络异常或资料格式无效；未保存结果，请稍后重试",
      502,
    );
  }
}
