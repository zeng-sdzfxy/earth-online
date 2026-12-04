import { attributeDefinitionInput } from "../attributes/service.ts";
import { skillTreeInput } from "../skills/service.ts";
import express from "express";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { lifeLineInput } from "../goals/life-chapters.ts";
import type { Store } from "../store.ts";
import { attributes, goal, task, text } from "./contracts.ts";

export function registerGrowthRoutes(
  app: express.Express,
  store: Pick<
    Store,
    | "attributeDefinitions"
    | "attributeHistory"
    | "dashboard"
    | "lifeChapters"
    | "finishGoal"
    | "completeTask"
    | "undoTask"
    | "archiveTask"
    | "assess"
    | "createReward"
    | "redeem"
    | "updateSkill"
    | "saveSkillTree"
    | "skillTreeHistory"
    | "feedback"
    | "exportData"
  >,
) {
  app.get("/api/life-chapters", (_req, res) =>
    res.json(store.lifeChapters.read(res.locals.userId)),
  );
  app.post("/api/life-chapters", (req, res) =>
    res
      .status(201)
      .json(
        store.lifeChapters.create(
          res.locals.userId,
          lifeLineInput.parse(req.body),
        ),
      ),
  );
  app.post("/api/life-chapters/:id/settle", (req, res) => {
    const { completionId } = z
      .object({ completionId: z.string().uuid() })
      .strict()
      .parse(req.body);
    res.json(
      store.lifeChapters.settle(
        res.locals.userId,
        z.string().uuid().parse(req.params.id),
        completionId,
      ),
    );
  });
  app.get("/api/dashboard", (_req, res) => {
    const result = store.dashboard(res.locals.userId);
    if (!result.features.rewards.unlocked) {
      result.rewards = [];
      result.redemptions = [];
    }
    if (!result.features.skills.unlocked) result.skills = [];
    if (!result.features.achievements.unlocked) result.achievements = [];
    if (!result.features.growth.unlocked)
      result.attributes = result.attributes.map((a) => ({
        ...a,
        previous: null,
      }));
    if (!result.features.reports.unlocked) result.activity = [];
    res.json(result);
  });
  app.post("/api/goals", (req, _res) => {
    goal.parse(req.body);
    throw new DomainError("主线由系统提出，等待宿主确认", 403);
  });
  app.post("/api/goals/:id/finish", (req, res) => {
    store.finishGoal(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/tasks", (req, _res) => {
    task.parse(req.body);
    throw new DomainError("任务由系统发布，请向系统请求今日任务", 403);
  });
  app.post("/api/tasks/:id/complete", (req, res) => {
    store.completeTask(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/tasks/:id/undo", (req, res) => {
    store.undoTask(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.post("/api/tasks/:id/archive", (req, res) => {
    store.archiveTask(res.locals.userId, String(req.params.id));
    res.json({ ok: true });
  });
  app.get("/api/attributes/definitions", (_req, res) =>
    res.json(store.attributeDefinitions.read(res.locals.userId)),
  );
  app.get("/api/attributes/definitions/:key/history", (req, res) =>
    res.json(
      store.attributeDefinitions.history(
        res.locals.userId,
        String(req.params.key),
      ),
    ),
  );
  app.post("/api/attributes/definitions", (req, res) =>
    res.json(
      store.attributeDefinitions.save(
        res.locals.userId,
        attributeDefinitionInput.parse(req.body),
      ),
    ),
  );
  app.get("/api/attributes/history", (req, res) => {
    const query = z
      .object({
        attribute: z.string().default("learning"),
        window: z.enum(["7", "30", "90", "all"]).default("90"),
      })
      .strict()
      .parse(req.query);
    res.json(store.attributeHistory(res.locals.userId, query));
  });
  app.post("/api/attributes", (req, res) => {
    const envelope = z
      .object({
        values: z.record(z.string(), z.number().int().min(0).max(100)),
        definitionVersions: z.record(z.string(), z.number().int().positive()),
      })
      .strict();
    if (req.body && typeof req.body.values === "object") {
      const input = envelope.parse(req.body);
      store.assess(res.locals.userId, input.values, input.definitionVersions);
    } else store.assess(res.locals.userId, attributes.parse(req.body));
    res.json({ ok: true });
  });
  app.post("/api/rewards", (req, res) =>
    res
      .status(201)
      .json(
        store.createReward(
          res.locals.userId,
          z
            .object({ title: text, cost: z.number().int().min(1).max(100000) })
            .parse(req.body),
        ),
      ),
  );
  app.post("/api/rewards/:id/redeem", (req, res) => {
    const { requestKey } = z
      .object({ requestKey: z.string().uuid() })
      .parse(req.body);
    store.redeem(res.locals.userId, String(req.params.id), requestKey);
    res.json({ ok: true });
  });
  app.get("/api/skills/tree/history", (_req, res) =>
    res.json(store.skillTreeHistory(res.locals.userId)),
  );
  app.post("/api/skills/tree/configuration", (req, res) =>
    res.json(
      store.saveSkillTree(res.locals.userId, skillTreeInput.parse(req.body)),
    ),
  );
  app.post("/api/skills/:key", (req, res) => {
    const { level } = z
      .object({ level: z.number().int().min(0).max(5) })
      .parse(req.body);
    store.updateSkill(res.locals.userId, String(req.params.key), level);
    res.json({ ok: true });
  });
  app.post("/api/feedback", (req, res) => {
    const input = z
      .object({
        type: z.enum(["suggestion", "bug"]),
        content: z.string().trim().min(3).max(2000),
      })
      .parse(req.body);
    store.feedback(res.locals.userId, input.type, input.content);
    res.status(201).json({ ok: true });
  });
  app.get("/api/export", (_req, res) => {
    res
      .attachment("earth-online-export.json")
      .json(store.exportData(res.locals.userId));
  });
}
