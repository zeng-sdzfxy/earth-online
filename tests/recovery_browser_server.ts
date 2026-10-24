import express from "express";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";
import { createBackup, restoreBackup } from "../server/recovery/service.ts";
const directory = resolve(`artifacts/mvp-closeout/browser-${randomUUID()}`);
mkdirSync(directory, { recursive: true });
const source = directory + "/source.sqlite";
const original = createStore(source);
const user = original.createUser({
  nickname: "恢复验收宿主",
  password: "Recovery-preview-2026",
  timezone: "Asia/Shanghai",
  attributes: { learning: 0 },
});
const goal = original.createGoal(user.id, {
  title: "恢复前主线",
  description: "原记录",
  targetDate: "",
});
for (let i = 0; i < 35; i++) {
  const task = original.createTask(user.id, {
    title: `恢复后行动 ${i + 1}`,
    type: "side",
    difficulty: "hard",
    attribute: "learning",
    goalId: goal.id,
  });
  original.completeTask(user.id, task.id);
}
original.feedback(user.id, "bug", "恢复前的反馈原文");
original.updateSkill(user.id, "computer", 1);
const beforeApp = createApp(original);
const beforeServer = beforeApp.listen(0, "127.0.0.1");
await new Promise<void>((r) => beforeServer.once("listening", r));
const beforeAddress = beforeServer.address();
if (!beforeAddress || typeof beforeAddress === "string")
  throw new Error("Missing test address");
const expected = await (
  await fetch(`http://127.0.0.1:${beforeAddress.port}/api/dashboard`, {
    headers: { Cookie: `earth_session=${original.createSession(user.id)}` },
  })
).json();
await new Promise<void>((r) => beforeServer.close(() => r()));
await createBackup(
  source,
  directory + "/complete.eobackup",
  "synthetic-browser-backup-password",
);
original.close();
const recovery = await restoreBackup(
  directory + "/complete.eobackup",
  directory + "/restored",
  "synthetic-browser-backup-password",
);
const store = createStore(recovery.databasePath);
const app = express();
app.get("/__test/expected", (_req, res) => res.json(expected));
app.use(
  createApp(store, {
    aiProvider: {
      status: () => ({
        configured: false,
        region: "beijing",
        model: "restored-mock",
        source: "test",
      }),
      json: async () => {
        throw new Error("No model calls");
      },
      chat: async () => {
        throw new Error("No model calls");
      },
    },
  }),
);
app.use(express.static(resolve("dist")));
app.listen(3114, "127.0.0.1", () =>
  console.log("Isolated restored browser ready on 3114"),
);
