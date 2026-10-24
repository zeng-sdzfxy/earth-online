import { DatabaseSync } from "node:sqlite";
import { ModelMeter } from "../server/ai/meter.ts";
import { modelSettingsSchema } from "../server/ai/settings.ts";
import { SystemService } from "../server/system/service.ts";
import { ATTRIBUTES } from "../src/shared.ts";
import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = "artifacts/phase2/browser-" + randomUUID();
mkdirSync(dir, { recursive: true });
const store = createStore(dir + "/test.sqlite");
const user = store.createUser({
  nickname: "第二阶段模拟",
  password: "Phase2-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 40 },
});
for (let i = 0; i < 11; i++) {
  const task = store.createTask(user.id, {
    title: "模拟行动" + i,
    type: "side",
    attribute: "learning",
    difficulty: "normal",
  });
  store.completeTask(user.id, task.id);
}
store.system.message(user.id, "user", "原来的对话，归档后仍能查看");
let fail = false;
const provider = {
  status: () => ({
    configured: true,
    model: "mock",
    region: "test",
    source: "test",
  }),
  json: async (instruction: string, c: any) => {
    await new Promise((r) => setTimeout(r, 100));
    if (fail) throw Error("mock");
    if (c.input?.options)
      return {
        summary: "隔离模拟比较，不替你执行决定。",
        assumptions: ["条件仍需本人核对"],
        unknowns: ["没有实时外部信息"],
        options: c.input.options.map((o: any) => ({
          optionId: o.id,
          advantages: [o.title + "可能带来清晰行动（模拟）"],
          disadvantages: ["需要时间投入（模拟）"],
          risks: ["时间安排可能变化（模拟）"],
          longTermImpact: ["持续实践可能积累，但不保证效果（模拟）"],
        })),
        recommendation: {
          optionId: c.input.options[0].id,
          conditions: ["先做小范围验证"],
          reason: "仅供比较（模拟）",
          nextSteps: ["先试一周再核对"],
        },
      };
    if (c.allowedCall)
      return {
        ...c.allowedCall,
        reason: "本次只使用明确选定的工具范围，不自动执行其他行动（模拟）",
      };
    if (instruction.includes("tasks"))
      return {
        tasks: [
          {
            title: "工具模拟候选行动",
            attribute: "learning",
            difficulty: "easy",
            minutes: 10,
            rationale: "先验证一个小行动（模拟）",
          },
        ],
      };
    if (instruction.includes("findings"))
      return {
        summary: "有限窗口的观察（模拟）",
        limitations: ["计划时长不是实测"],
        findings: [
          {
            id: "finding-1",
            title: "小行动尝试",
            observation: "记录只能支持有限解释",
            refs: [c.snapshot.evidence[0].id],
            alternatives: ["其他安排也可能影响"],
            suggestion: "尝试小行动",
          },
        ],
      };
    if (c.snapshot)
      return {
        summary: "这些是有限记录的复盘解读（模拟），不代表客观能力改变。",
        observations: [
          {
            text: "窗口中有真实保存的行动记录（模拟数据）。",
            refs: [c.snapshot.evidence[0].id],
          },
        ],
        nextSteps: ["核对计划是否适合当前安排。"],
        limitations: ["计划时长不是实际耗时，自评不代表客观能力。"],
      };
    return { candidates: [] };
  },
  chat: async () => "这是一条模拟回复。",
  async *chatStream(i: string) {
    for (const t of [
      "宿主，",
      i.includes("简洁理性")
        ? "这是简洁理性的模拟回复。"
        : i.includes("严格督促")
          ? "这是严格督促的模拟回复。"
          : "这是温和陪伴的模拟回复。",
    ]) {
      await new Promise((r) => setTimeout(r, 120));
      yield t;
    }
  },
};
store.system.saveAnswers(user.id, {
  scales: {},
  direction: "学习",
  background: "基础",
  interests: "",
  constraints: "保持休息",
  availableMinutes: 30,
  sleepHours: 8,
});
store.system.saveAssessment(user.id, {
  summary: "模拟",
  attributes: Object.fromEntries(
    ATTRIBUTES.map((a) => [a.key, { score: 55, reason: "模拟" }]),
  ),
  talent: {
    name: "模拟",
    description: "模拟",
    attribute: "learning",
    strength: 60,
  },
  route: {
    title: "学习",
    description: "保留原主线",
    horizon: "三个月",
    steps: ["学习", "实践"],
  },
});
const system = new SystemService(store, provider, () => 60);
system.awaken(user.id);
system.approveRoute(user.id);
if (process.argv.includes("--preview")) {
  const db = new DatabaseSync(dir + "/test.sqlite");
  db.prepare(
    "INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES(?,?,?,19000,0,?,?)",
  ).run(
    randomUUID(),
    user.id,
    "fixture:decision-level",
    store.dashboard(user.id).today,
    new Date().toISOString(),
  );
  db.close();
}
const meterSettings = modelSettingsSchema.parse({
    inputCnyPerMillion: 2,
    outputCnyPerMillion: 8,
    monthlyReminderCny: 0.001,
  }),
  meter = new ModelMeter(dir + "/simulated-usage.sqlite");
meter.finish(meter.start("chat", meterSettings), true, {
  prompt_tokens: 1000,
  completion_tokens: 500,
});
const app = createApp(store, {
  aiProvider: { ...provider, usageSummary: () => meter.summary(meterSettings) },
});
app.post("/_test/fail", (_req, res) => {
  fail = true;
  res.json({ ok: true });
});
app.post("/_test/recover", (_req, res) => {
  fail = false;
  res.json({ ok: true });
});
app.get("/", (_req, res) =>
  res
    .type("html")
    .send(
      readFileSync(resolve("dist/index.html"), "utf8").replace(
        "<body>",
        '<body><div style="position:fixed;bottom:12px;right:12px;z-index:9999;padding:10px;background:#30261b;color:#ffe0a6;border:1px solid #a2834b;font:12px sans-serif">第二阶段独立模拟 · 不调用真实模型 · 不读取正式数据</div>',
      ),
    ),
);
app.use(express.static(resolve("dist")));
app.listen(3120, "127.0.0.1", () =>
  console.log("Phase2 isolated preview: " + dir),
);
