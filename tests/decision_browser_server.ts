import express from "express";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
const dir = `artifacts/a003/browser-fixture-${randomUUID()}`;
mkdirSync(dir, { recursive: true });
const path = dir + "/test.sqlite",
  store = createStore(path);
const user = store.createUser({
  nickname: "决策验收",
  password: "Decision-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: {},
});
let configured = true;
const app = createApp(store, {
  aiProvider: {
    status: () => ({
      configured,
      region: "test",
      model: "isolated",
      source: "test",
    }),
    chat: async () => "unused",
    json: async (_instruction, context) => {
      const { input } = context as {
        input: {
          question: string;
          constraints: string;
          options: { id: string; title: string }[];
        };
      };
      await new Promise((r) => setTimeout(r, 400));
      if (input.question.includes("故障"))
        throw new Error("Synthetic provider fault");
      return {
        summary: `隔离模拟分析：在「${input.constraints}」的约束下比较方案。`,
        assumptions: ["你提供的时间约束能维持三个月"],
        unknowns: ["尚未验证现有基础和一周实际投入"],
        options: input.options.map((o) => ({
          optionId: o.id,
          advantages: [`${o.title}能提供清晰的行动方向（模拟）`],
          disadvantages: ["需要投入持续时间（模拟）"],
          risks: ["计划范围可能超过可用时间（模拟）"],
          longTermImpact: ["持续实践可能带来积累，不能保证效果（模拟）"],
        })),
        recommendation: {
          optionId: input.question.includes("无法推荐")
            ? null
            : input.options[0].id,
          conditions: ["先验证每周时间足够，保持方案范围有限"],
          reason: "仅作条件性建议，不代替你的决定（模拟）",
          nextSteps: ["先试一周，记录实际耗时后再比较"],
        },
      };
    },
  },
});
// Fixture-only operations. Never registered in the formal application.
function unlock() {
  const db = new DatabaseSync(path);
  if (
    !db.prepare("SELECT id FROM ledger WHERE source='fixture:decision'").get()
  )
    db.prepare(
      "INSERT INTO ledger(id,user_id,source,exp,coins,local_date,created_at) VALUES(?,?,?,19000,0,?,?)",
    ).run(
      randomUUID(),
      user.id,
      "fixture:decision",
      "2026-10-24",
      new Date().toISOString(),
    );
  db.close();
}
app.post("/_test/unlock", (_req, res) => {
  unlock();
  res.json({ ok: true });
});
app.post("/_test/model/off", (_req, res) => {
  configured = false;
  res.json({ ok: true });
});
if (process.argv.includes("--preview")) {
  unlock();
  app.get("/", (_req, res) =>
    res
      .type("html")
      .send(
        readFileSync(resolve("dist/index.html"), "utf8").replace(
          "<body>",
          '<body><div style="position:fixed;bottom:12px;right:12px;z-index:9999;padding:10px 16px;background:#30261b;color:#ffe0a6;border:1px solid #a2834b;border-radius:8px;font:12px sans-serif">独立模拟演示 · 不调用真实模型 · 与正式账号无关</div>',
        ),
      ),
  );
}
app.use(express.static(resolve("dist")));
app.listen(3117, "127.0.0.1", () =>
  console.log("Isolated decision preview 3117"),
);
