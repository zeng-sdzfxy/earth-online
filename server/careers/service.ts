import { createDirectionService } from "./recommendation.ts";
import type { DirectionPersisted } from "../../src/careers/recommendation-contracts.ts";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { Skill } from "../../src/shared.ts";
import type {
  CareerDefinition,
  CareersState,
  CareerVersion,
} from "../../src/careers/contracts.ts";
import { CAREER_NOTICE, CAREER_TEMPLATES } from "./catalog.ts";
const key = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/);
export const careerInput = z
  .object({
    revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    requestKey: z.string().uuid(),
    activeKeys: z.array(key).max(3),
    routes: z
      .array(
        z
          .object({
            key,
            origin: z.enum(["template", "custom"]),
            templateVersion: z.literal(1),
            name: z.string().trim().min(1).max(60),
            description: z.string().trim().min(1).max(500),
            conditions: z.string().trim().min(1).max(400),
            explorations: z
              .array(z.string().trim().min(1).max(200))
              .min(1)
              .max(5),
            requirements: z
              .array(
                z
                  .object({
                    key,
                    name: z.string().trim().min(1).max(60),
                    level: z.number().int().min(1).max(5),
                    skillKey: key.nullable(),
                  })
                  .strict(),
              )
              .min(1)
              .max(8),
          })
          .strict(),
      )
      .min(4)
      .max(20),
  })
  .strict();
type Input = z.infer<typeof careerInput>;
type Row = {
  revision: number;
  request_key: string;
  state_json: string;
  created_at: string;
};
export function createCareers(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => unknown;
    skills: (id: string) => Skill[];
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  function current(id: string) {
    const row = db
      .prepare(
        "SELECT * FROM career_versions WHERE user_id=? ORDER BY revision DESC LIMIT 1",
      )
      .get(id) as Row | undefined;
    return {
      revision: row?.revision ?? 0,
      ...(row
        ? (JSON.parse(row.state_json) as {
            routes: CareerDefinition[];
            activeKeys: string[];
          } & DirectionPersisted)
        : { routes: structuredClone(CAREER_TEMPLATES), activeKeys: [] }),
    };
  }
  const versions = (id: string) =>
    db
      .prepare(
        "SELECT * FROM career_versions WHERE user_id=? ORDER BY revision DESC",
      )
      .all(id) as Row[];
  const recommendations = createDirectionService({
    ...deps,
    current,
    versions,
    readSnapshot<T>(fn: () => T): T {
      db.exec("SAVEPOINT direction_read");
      try {
        const result = fn();
        db.exec("RELEASE direction_read");
        return result;
      } catch (error) {
        db.exec("ROLLBACK TO direction_read; RELEASE direction_read");
        throw error;
      }
    },
    append(id, revision, key, state, at) {
      const { revision: ignored, ...saved } = state;
      db.prepare(
        "INSERT INTO career_versions(user_id,revision,request_key,state_json,created_at) VALUES(?,?,?,?,?)",
      ).run(id, revision, key, JSON.stringify(saved), at);
    },
  });
  const fixed = (route: CareerDefinition) =>
    JSON.stringify({
      ...route,
      requirements: route.requirements.map((req) => ({
        ...req,
        skillKey: null,
      })),
    });
  return {
    recommendations,
    read(id: string): CareersState {
      deps.requireUser(id);
      const state = current(id),
        skills = deps.skills(id);
      return {
        revision: state.revision,
        activeKeys: state.activeKeys,
        notice: CAREER_NOTICE,
        skills,
        routes: state.routes.map((definition) => {
          const requirements = definition.requirements.map((req) => {
            const skill = skills.find((s) => s.key === req.skillKey);
            return {
              ...req,
              skillName: skill?.name ?? null,
              actualLevel: skill?.level ?? null,
              met: !!skill && skill.level >= req.level,
            };
          });
          return {
            definition,
            active: state.activeKeys.includes(definition.key),
            metCount: requirements.filter((req) => req.met).length,
            requirements,
          };
        }),
      };
    },
    history(id: string): CareerVersion[] {
      deps.requireUser(id);
      return (
        db
          .prepare(
            "SELECT * FROM career_versions WHERE user_id=? ORDER BY revision DESC",
          )
          .all(id) as Row[]
      ).map((row) => ({
        revision: row.revision,
        createdAt: row.created_at,
        ...JSON.parse(row.state_json),
      }));
    },
    save(id: string, input: Input) {
      deps.requireUser(id);
      const parsed = careerInput.safeParse(input);
      if (!parsed.success)
        throw new DomainError(
          "职业路线格式无效，请检查名称、技能要求与数量限制",
        );
      const { revision, requestKey, routes } = parsed.data,
        activeKeys = [...parsed.data.activeKeys].sort();
      if (
        new Set(activeKeys).size !== activeKeys.length ||
        new Set(routes.map((r) => r.key)).size !== routes.length
      )
        throw new DomainError("路线或关注标识不能重复");
      if (activeKeys.some((key) => !routes.some((r) => r.key === key)))
        throw new DomainError("关注的路线不存在");
      for (const template of CAREER_TEMPLATES) {
        const route = routes.find((r) => r.key === template.key);
        if (!route || fixed(route) !== fixed(template))
          throw new DomainError("内置模板必须保留且只能修改技能关联");
      }
      for (const route of routes) {
        if (
          route.origin === "template" &&
          !CAREER_TEMPLATES.some((t) => t.key === route.key)
        )
          throw new DomainError("模板来源无效");
        if (
          new Set(route.requirements.map((r) => r.key)).size !==
          route.requirements.length
        )
          throw new DomainError("学习要求标识不能重复");
      }
      const json = JSON.stringify({ routes, activeKeys });
      return deps.transaction(() => {
        const replay = db
          .prepare(
            "SELECT * FROM career_versions WHERE user_id=? AND request_key=?",
          )
          .get(id, requestKey) as Row | undefined;
        if (replay) {
          if (
            replay.revision !== revision + 1 ||
            (JSON.parse(replay.state_json) as DirectionPersisted)
              .recommendationOperation ||
            JSON.stringify({
              routes: JSON.parse(replay.state_json).routes,
              activeKeys: JSON.parse(replay.state_json).activeKeys,
            }) !== json
          )
            throw new DomainError("同一保存请求不能用于不同路线配置", 409);
          return { revision: replay.revision };
        }
        const state = current(id);
        if (state.revision !== revision)
          throw new DomainError(
            "职业路线已在其他页面更新，请重新加载后再编辑",
            409,
          );
        if (
          state.routes.some(
            (old) =>
              !routes.some((r) => r.key === old.key && r.origin === old.origin),
          )
        )
          throw new DomainError("已有路线和标识必须保留");
        const skills = deps.skills(id);
        for (const route of routes)
          for (const req of route.requirements)
            if (req.skillKey && !skills.some((s) => s.key === req.skillKey))
              throw new DomainError("关联的技能不存在，请重新选择");
        if (
          json ===
          JSON.stringify({ routes: state.routes, activeKeys: state.activeKeys })
        )
          return { revision: state.revision };
        db.prepare(
          "INSERT INTO career_versions(user_id,revision,request_key,state_json,created_at) VALUES(?,?,?,?,?)",
        ).run(
          id,
          revision + 1,
          requestKey,
          JSON.stringify({
            routes,
            activeKeys,
            ...(state.recommendation
              ? { recommendation: state.recommendation }
              : {}),
          }),
          deps.clock().toISOString(),
        );
        return { revision: revision + 1 };
      });
    },
  };
}
