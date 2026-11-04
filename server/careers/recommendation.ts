import { createHash } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { CareerDefinition } from "../../src/careers/contracts.ts";
import {
  directionInterests,
  directionActivities,
  type DirectionInput,
  type DirectionSkill,
  type DirectionReport,
  type DirectionPersisted,
  type DirectionState,
} from "../../src/careers/recommendation-contracts.ts";
const list = (allowed: readonly string[]) =>
  z
    .array(z.string())
    .max(allowed.length)
    .refine(
      (a) =>
        new Set(a).size === a.length && a.every((k) => allowed.includes(k)),
      "未知或重复选项",
    );
const revision = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER - 1);
export const generateDirectionInput = z
  .object({
    revision,
    requestKey: z.string().uuid(),
    consent: z.literal(true),
    input: z
      .object({
        interests: list(directionInterests.map((x) => x.key)),
        activities: list(directionActivities.map((x) => x.key)),
        targetKeys: z
          .array(z.string().regex(/^[a-z][a-z0-9_]{0,47}$/))
          .max(20)
          .refine((a) => new Set(a).size === a.length),
        weeklyMinutes: z.number().finite().min(0).max(10080).nullable(),
        constraints: z.string().trim().max(1000),
        useSkills: z.boolean(),
      })
      .strict(),
  })
  .strict();
export const decideDirectionInput = z
  .object({
    revision,
    requestKey: z.string().uuid(),
    reportId: z.string().uuid(),
    candidateKey: z.string().regex(/^[a-z][a-z0-9_]{0,47}$/),
    decision: z.enum(["unreviewed", "saved", "rejected"]),
    reason: z.string().trim().max(500),
  })
  .strict();
const rules: Record<string, { interests: string[]; activities: string[] }> = {
  programmer: { interests: ["technology"], activities: ["learn", "make"] },
  engineer: { interests: ["technology", "nature"], activities: ["make"] },
  teacher: {
    interests: ["writing", "social"],
    activities: ["express", "collaborate"],
  },
  doctor: { interests: ["health"], activities: ["learn"] },
};
function skillSnapshot(
  routes: CareerDefinition[],
  skills: DirectionSkill[] | null,
): DirectionSkill[] | null {
  if (skills === null) return null;
  const keys = new Set(
    routes.flatMap((r) => r.requirements.map((x) => x.skillKey)),
  );
  return skills
    .filter((s) => keys.has(s.key))
    .map((s) => ({ key: s.key, name: s.name, level: s.level }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
export function buildDirections(
  input: DirectionInput,
  routes: CareerDefinition[],
  skills: DirectionSkill[] | null,
  generatedAt: string,
  id: string,
): DirectionReport {
  const evidence = skillSnapshot(routes, skills);
  let remaining = input.weeklyMinutes;
  const candidates: DirectionReport["candidates"] = [];
  for (const route of routes) {
    const rule = rules[route.key],
      interests =
        rule?.interests.filter((k) => input.interests.includes(k)) ?? [],
      activities =
        rule?.activities.filter((k) => input.activities.includes(k)) ?? [],
      named = input.targetKeys.includes(route.key);
    if (!named && (!interests.length || !activities.length)) continue;
    const basis = named
      ? ["本人在本次输入中点名此方向；不据点名推断能力或兴趣匹配。"]
      : [];
    if (interests.length && activities.length)
      basis.push(
        `本次兴趣「${interests.map((k) => directionInterests.find((x) => x.key === k)!.label).join("、")}」与活动「${activities.map((k) => directionActivities.find((x) => x.key === k)!.label).join("、")}」符合系统自编探索关联。`,
      );
    const met: string[] = [],
      gaps: string[] = [],
      unknown: string[] = [];
    for (const req of route.requirements) {
      const s = evidence?.find((s) => s.key === req.skillKey);
      if (!s)
        unknown.push(
          `${req.name}：${skills === null ? "未授权技能自评" : req.skillKey ? "关联技能不存在" : "尚未关联技能"}，不按0处理。`,
        );
      else if (s.level >= req.level)
        met.push(
          `${req.name}：本人技能自评「${s.name}」${s.level}/5，达到模板学习参考${req.level}/5；不是胜任或资质证据。`,
        );
      else
        gaps.push(
          `${req.name}：本人技能自评「${s.name}」${s.level}/5，低于模板学习参考${req.level}/5；需进一步核对，不断言缺乏能力。`,
        );
    }
    let minutes: number | null = null;
    if (remaining !== null && remaining >= 5) {
      minutes = Math.min(20, remaining);
      remaining -= minutes;
    }
    candidates.push({
      key: route.key,
      name: route.name,
      basis,
      met,
      gaps,
      unknown,
      questions: [
        route.conditions,
        input.constraints
          ? `本人现实约束：${input.constraints}。本地规则不自动判断这些约束是否已满足。`
          : "尚未说明现实约束：请核对时间、成本、学习背景与可用资源。",
        "目标机构、地区要求与真实学习/资格路径尚未核实；本建议不是就业或执业认证。",
      ],
      minutes,
      exploration: route.explorations[0],
      decision: "unreviewed",
      reason: "",
      decidedAt: null,
    });
  }
  return {
    id,
    generatedAt,
    methodVersion: "direction_v1",
    source:
      "本系统自编四模板兴趣/活动关联与现有路线学习参考，按路线目录顺序展示，不是适配排名。自定义方向只由本人点名。",
    limitations:
      "只比较本人本次明确输入；技能为可选授权自评，不是客观能力、就业保证或资质判断。不读取性格、聊天、记忆或旧兴趣，不调用模型，不改职业关注、主线、任务与奖励。",
    input: structuredClone(input),
    snapshot: { routes: structuredClone(routes), skills: evidence },
    candidates,
    remainingMinutes: remaining,
    explanation: !candidates.length
      ? "信息不足：尚无同时满足兴趣与活动关联的方向，也未点名路线；可以补充输入或跳过，不强行推荐。"
      : input.weeklyMinutes === null
        ? "投入时间未知；保留待比较方向，不安排探索时长。"
        : input.weeklyMinutes === 0
          ? "本人明确0分钟，本次不安排探索；兴趣不等于承诺。"
          : "各方向按目录顺序共用每周预算，每条5–20分钟；时间不足的方向仅保留待比较，不安排探索。",
  };
}
type CareerSnapshot = DirectionPersisted & {
  revision: number;
  routes: CareerDefinition[];
  activeKeys: string[];
};
type Version = {
  revision: number;
  request_key: string;
  state_json: string;
  created_at: string;
};
export function createDirectionService(deps: {
  requireUser: (id: string) => unknown;
  skills: (id: string) => DirectionSkill[];
  clock: () => Date;
  transaction: <T>(fn: () => T) => T;
  readSnapshot: <T>(fn: () => T) => T;
  current: (id: string) => CareerSnapshot;
  versions: (id: string) => Version[];
  append: (
    id: string,
    revision: number,
    key: string,
    state: CareerSnapshot,
    at: string,
  ) => void;
}) {
  function view(id: string, viewRevision?: number): DirectionState {
    deps.requireUser(id);
    return deps.readSnapshot(() => {
      const current = deps.current(id),
        versions = deps.versions(id),
        history = versions.flatMap((v) => {
          const s = JSON.parse(v.state_json) as DirectionPersisted;
          return s.recommendationOperation && s.recommendation
            ? [
                {
                  revision: v.revision,
                  reportId: s.recommendation.id,
                  generatedAt: s.recommendation.generatedAt,
                  createdAt: v.created_at,
                  kind: s.recommendationOperation.kind,
                },
              ]
            : [];
        });
      const old =
        viewRevision === undefined
          ? undefined
          : versions.find((v) => v.revision === viewRevision);
      if (
        viewRevision !== undefined &&
        (!old || !history.some((v) => v.revision === viewRevision))
      )
        throw new DomainError("建议历史版本不存在", 404);
      const report =
        (old
          ? (JSON.parse(old.state_json) as DirectionPersisted).recommendation
          : current.recommendation) ?? null;
      const staleReasons: string[] = [];
      if (report) {
        if (
          JSON.stringify(report.snapshot.routes) !==
          JSON.stringify(current.routes)
        )
          staleReasons.push("职业定义或技能关联已变化");
        if (
          report.input.useSkills &&
          JSON.stringify(report.snapshot.skills) !==
            JSON.stringify(skillSnapshot(current.routes, deps.skills(id)))
        )
          staleReasons.push("已授权技能自评已变化");
      }
      return {
        routes: current.routes.map((r) => ({ key: r.key, name: r.name })),
        revision: current.revision,
        viewRevision: viewRevision ?? null,
        report,
        stale: !!staleReasons.length,
        staleReasons,
        history,
      };
    });
  }
  function write(id: string, raw: unknown, kind: "generate" | "decide") {
    deps.requireUser(id);
    const input =
        kind === "generate"
          ? generateDirectionInput.parse(raw)
          : decideDirectionInput.parse(raw),
      hash = createHash("sha256")
        .update(JSON.stringify({ kind, ...input }))
        .digest("hex");
    return deps.transaction(() => {
      const versions = deps.versions(id),
        replay = versions.find((v) => v.request_key === input.requestKey);
      if (replay) {
        const s = JSON.parse(replay.state_json) as DirectionPersisted;
        if (s.recommendationOperation?.hash !== hash)
          throw new DomainError("请求标识用于不同操作", 409);
        return { revision: replay.revision, reportId: s.recommendation!.id };
      }
      const s = deps.current(id);
      if (s.revision !== input.revision)
        throw new DomainError(
          "职业资料已被其他页面更新，请加载最新状态并核对输入",
          409,
        );
      const at = deps.clock().toISOString();
      let report: DirectionReport;
      if ("input" in input) {
        if (
          versions.filter(
            (v) =>
              (JSON.parse(v.state_json) as DirectionPersisted)
                .recommendationOperation?.kind === "generate",
          ).length >= 50
        )
          throw new DomainError("最多50份方向建议，请保留历史后核对", 413);
        if (
          input.input.targetKeys.some((k) => !s.routes.some((r) => r.key === k))
        )
          throw new DomainError("点名路线不存在，请重新加载");
        report = buildDirections(
          input.input,
          s.routes,
          input.input.useSkills ? deps.skills(id) : null,
          at,
          input.requestKey,
        );
      } else {
        if (!s.recommendation || s.recommendation.id !== input.reportId)
          throw new DomainError("当前建议已变化，旧报告仅供查看", 409);
        report = structuredClone(s.recommendation);
        const c = report.candidates.find((c) => c.key === input.candidateKey);
        if (!c) throw new DomainError("建议方向不存在", 404);
        c.decision = input.decision;
        c.reason = input.reason;
        c.decidedAt = at;
      }
      if (
        versions.filter(
          (v) =>
            (JSON.parse(v.state_json) as DirectionPersisted)
              .recommendationOperation,
        ).length >= 300
      )
        throw new DomainError("建议操作历史已达300条上限", 413);
      deps.append(
        id,
        s.revision + 1,
        input.requestKey,
        {
          ...s,
          revision: s.revision + 1,
          recommendation: report,
          recommendationOperation: { kind, hash },
        },
        at,
      );
      return { revision: s.revision + 1, reportId: report.id };
    });
  }
  return {
    read: view,
    generate: (id: string, raw: unknown) => write(id, raw, "generate"),
    decide: (id: string, raw: unknown) => write(id, raw, "decide"),
  };
}
