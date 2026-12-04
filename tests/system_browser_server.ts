import { createServer } from "node:http";
import express from "express";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import type { AIProvider } from "../server/system/bailian.ts";
mkdirSync(".data", { recursive: true });
const databasePath = `.data/system-acceptance-${randomUUID()}.sqlite`;
let now = new Date();
const store = createStore(databasePath, () => now);
console.log(`Isolated database: ${databasePath}`);
let sequence = 0;
const provider: AIProvider = {
  status: () => ({
    configured: true,
    region: "beijing",
    model: "isolated-test-transport",
    source: "test",
  }),
  json: async (instruction) =>
    instruction.includes("初始画像")
      ? {
          summary: "测试传输生成的画像，用于验证流程，非真实模型评估",
          attributes: Object.fromEntries(
            ATTRIBUTES.map((a, i) => [
              a.key,
              { score: 50 + i, reason: "测试答案映射，仅验收数据" },
            ]),
          ),
          talent: {
            name: "循序探索者",
            description: "通过小行动建立专业基础",
            attribute: "professional",
            strength: 80,
          },
          route: {
            title: "建立第一个程序项目",
            description: "按每日时间稳步学习",
            horizon: "三个月",
            steps: ["掌握基础", "完成小练习", "交付项目"],
          },
        }
      : instruction.includes("评估本人已完成行动")
        ? {
            difficulty: "normal",
            reason: "隔离测试奖励依据",
            duplicateTaskId: null,
          }
        : instruction.includes("长期路线调整")
          ? {
              route: {
                title: "调整后的项目路线",
                description: "根据近期行动调整，等待宿主确认",
                horizon: "两个月",
                steps: ["巩固基础", "完成新项目"],
              },
            }
          : {
              tasks: [
                {
                  title: `学习基础概念 ${++sequence}`,
                  attribute: "professional",
                  difficulty: "normal",
                  minutes: 10,
                  rationale: "匹配已确认主线",
                },
                {
                  title: `完成一个小练习 ${sequence}`,
                  attribute: "execution",
                  difficulty: "easy",
                  minutes: 10,
                  rationale: "培养稳定行动",
                },
              ],
            },
  chat: async () => "宿主，系统已收到你的情况。任务调整需要你的明确请求。",
};
const roll = Number(process.env.TEST_TALENT_ROLL ?? 99.5);
if (!Number.isFinite(roll) || roll < 0 || roll >= 100)
  throw new Error("Invalid isolated test roll");
const app = express();
// This clock control exists only in the isolated mock harness, never in the real server.
app.post("/__test/advance-day", (_req, res) => {
  now = new Date(now.getTime() + 86400000);
  res.json({ ok: true });
});
app.use(
  createApp(store, {
    aiProvider: provider,
    systemOptions: { draw: () => roll, clock: () => now },
  }),
);
const http = createServer(app);
const staticDirectory = process.env.SYSTEM_ACCEPTANCE_BUILD;
if (staticDirectory) {
  app.use(express.static(resolve(staticDirectory)));
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    // Each isolated server owns its prebundle cache, including parallel test runs.
    cacheDir: `node_modules/.vite-system-${randomUUID()}`,
    server: { middlewareMode: true, hmr: { server: http } },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const acceptancePort =
  process.env.SYSTEM_ACCEPTANCE_PORT === "3188" ? 3188 : 3101;
http.listen(acceptancePort, "127.0.0.1", () =>
  console.log(
    `Isolated system acceptance: http://127.0.0.1:${acceptancePort} (test transport, no real API Key)`,
  ),
);
