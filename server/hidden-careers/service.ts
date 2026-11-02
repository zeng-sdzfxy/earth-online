import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { Skill } from "../../src/shared.ts";
import type {
  HiddenState,
  HiddenBindings,
  HiddenDiscovery,
  HiddenEvidence,
  HiddenHistory,
} from "../../src/careers/hidden-contracts.ts";
import { HIDDEN_CAREERS, HIDDEN_NOTICE } from "./catalog.ts";
const key = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/),
  base = {
    revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    requestKey: z.string().uuid(),
  };
export const hiddenCheckInput = z.object(base).strict();
export const hiddenPreferencesInput = z
  .object({
    ...base,
    bindings: z.record(key, z.record(key, key.nullable())),
    rejectedKeys: z.array(key).max(3),
    activeKey: key.nullable(),
  })
  .strict();
type Preferences = {
  bindings: HiddenBindings;
  rejectedKeys: string[];
  activeKey: string | null;
};
type Version = {
  revision: number;
  operation: "check" | "preferences";
  request_json: string;
  state_json: string;
  result_json: string;
  created_at: string;
};
type RecordRow = {
  career_key: string;
  rule_version: number;
  evidence_json: string;
  discovered_at: string;
};
export function createHiddenCareers(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => unknown;
    skills: (id: string) => { skills: Skill[]; skillTreeRevision: number };
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const defaults = (): Preferences => ({
    bindings: Object.fromEntries(
      HIDDEN_CAREERS.map((item) => [
        item.key,
        Object.fromEntries(
          item.requirements.map((req) => [req.key, req.defaultSkill]),
        ),
      ]),
    ),
    rejectedKeys: [],
    activeKey: null,
  });
  function current(id: string) {
    const row = db
      .prepare(
        "SELECT * FROM hidden_career_versions WHERE user_id=? ORDER BY revision DESC LIMIT 1",
      )
      .get(id) as Version | undefined;
    return {
      revision: row?.revision ?? 0,
      ...(row ? (JSON.parse(row.state_json) as Preferences) : defaults()),
    };
  }
  function records(id: string) {
    return db
      .prepare(
        "SELECT * FROM hidden_career_records WHERE user_id=? ORDER BY discovered_at,career_key,rule_version",
      )
      .all(id) as RecordRow[];
  }
  function match(bindings: HiddenBindings, skills: Skill[]) {
    return HIDDEN_CAREERS.map((item) => {
      const requirements = item.requirements.map((req) => {
        const skillKey = bindings[item.key][req.key],
          skill = skills.find((s) => s.key === skillKey);
        return {
          key: req.key,
          name: req.name,
          targetLevel: req.targetLevel,
          skillKey,
          skillName: skill?.name ?? null,
          actualLevel: skill?.level ?? null,
          met: !!skill && skill.level >= req.targetLevel,
        };
      });
      return {
        key: item.key,
        name: item.name,
        description: item.description,
        ruleVersion: item.ruleVersion,
        requirements,
        eligible: requirements.every((req) => req.met),
      };
    });
  }
  function replay(
    id: string,
    requestKey: string,
    operation: Version["operation"],
    json: string,
  ) {
    const row = db
      .prepare(
        "SELECT * FROM hidden_career_versions WHERE user_id=? AND request_key=?",
      )
      .get(id, requestKey) as Version | undefined;
    if (!row) return null;
    if (row.operation !== operation || row.request_json !== json)
      throw new DomainError("同一请求不能用于不同隐藏探索操作", 409);
    return JSON.parse(row.result_json) as {
      revision: number;
      discoveredKeys?: string[];
    };
  }
  function append(
    id: string,
    revision: number,
    requestKey: string,
    operation: Version["operation"],
    requestJson: string,
    state: Preferences,
    result: unknown,
    time: string,
  ) {
    db.prepare(
      "INSERT INTO hidden_career_versions(user_id,revision,request_key,operation,request_json,state_json,result_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      id,
      revision,
      requestKey,
      operation,
      requestJson,
      JSON.stringify(state),
      JSON.stringify(result),
      time,
    );
  }
  function validateBindings(bindings: HiddenBindings, skills: Skill[]) {
    if (
      Object.keys(bindings).length !== HIDDEN_CAREERS.length ||
      HIDDEN_CAREERS.some((item) => !Object.hasOwn(bindings, item.key))
    )
      throw new DomainError("必须保留全部隐藏方向的技能关联");
    return Object.fromEntries(
      HIDDEN_CAREERS.map((item) => {
        const selected = bindings[item.key];
        if (
          Object.keys(selected).length !== item.requirements.length ||
          item.requirements.some((req) => !Object.hasOwn(selected, req.key))
        )
          throw new DomainError("学习要求关联不完整或包含未知字段");
        return [
          item.key,
          Object.fromEntries(
            item.requirements.map((req) => {
              const value = selected[req.key];
              if (
                value !== null &&
                !skills.some((skill) => skill.key === value)
              )
                throw new DomainError("关联的技能不存在，请重新选择");
              return [req.key, value];
            }),
          ),
        ];
      }),
    );
  }
  return {
    read(id: string): HiddenState {
      deps.requireUser(id);
      const state = current(id),
        snapshot = deps.skills(id),
        saved = records(id);
      return {
        revision: state.revision,
        bindings: state.bindings,
        rejectedKeys: state.rejectedKeys,
        activeKey: state.activeKey,
        notice: HIDDEN_NOTICE,
        skills: snapshot.skills,
        items: match(state.bindings, snapshot.skills).map((item) => {
          const row = saved.find(
            (r) =>
              r.career_key === item.key && r.rule_version === item.ruleVersion,
          );
          return {
            ...item,
            discovery: row
              ? ({
                  discoveredAt: row.discovered_at,
                  evidence: JSON.parse(row.evidence_json),
                } as HiddenDiscovery)
              : null,
            rejected: state.rejectedKeys.includes(item.key),
            active: state.activeKey === item.key,
          };
        }),
      };
    },
    check(
      id: string,
      input: z.infer<typeof hiddenCheckInput>,
    ): { revision: number; discoveredKeys: string[] } {
      deps.requireUser(id);
      const parsed = hiddenCheckInput.safeParse(input);
      if (!parsed.success) throw new DomainError("检查请求无效");
      const { revision, requestKey } = parsed.data,
        json = JSON.stringify({ revision });
      return deps.transaction(() => {
        const old = replay(id, requestKey, "check", json);
        if (old) return old as { revision: number; discoveredKeys: string[] };
        const { revision: currentRevision, ...state } = current(id);
        if (currentRevision !== revision)
          throw new DomainError(
            "隐藏探索已在其他页面更新，请重新加载后操作",
            409,
          );
        const snapshot = deps.skills(id),
          known = records(id),
          time = deps.clock().toISOString(),
          discoveredKeys: string[] = [];
        for (const item of match(state.bindings, snapshot.skills)) {
          if (
            !item.eligible ||
            known.some(
              (row) =>
                row.career_key === item.key &&
                row.rule_version === item.ruleVersion,
            )
          )
            continue;
          const evidence: HiddenEvidence = {
            careerKey: item.key,
            name: item.name,
            ruleVersion: item.ruleVersion,
            skillTreeRevision: snapshot.skillTreeRevision,
            requirements: item.requirements,
            source: "skill_self_report",
          };
          db.prepare(
            "INSERT INTO hidden_career_records(user_id,career_key,rule_version,evidence_json,discovered_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,career_key,rule_version) DO NOTHING",
          ).run(id, item.key, item.ruleVersion, JSON.stringify(evidence), time);
          discoveredKeys.push(item.key);
        }
        const result = { revision: revision + 1, discoveredKeys };
        append(
          id,
          revision + 1,
          requestKey,
          "check",
          json,
          state,
          result,
          time,
        );
        return result;
      });
    },
    preferences(
      id: string,
      input: z.infer<typeof hiddenPreferencesInput>,
    ): { revision: number } {
      deps.requireUser(id);
      const parsed = hiddenPreferencesInput.safeParse(input);
      if (!parsed.success) throw new DomainError("隐藏探索偏好格式无效");
      const { revision, requestKey } = parsed.data,
        rejectedKeys = [...parsed.data.rejectedKeys].sort();
      if (
        new Set(rejectedKeys).size !== rejectedKeys.length ||
        rejectedKeys.some(
          (key) => !HIDDEN_CAREERS.some((item) => item.key === key),
        ) ||
        (parsed.data.activeKey &&
          !HIDDEN_CAREERS.some((item) => item.key === parsed.data.activeKey))
      )
        throw new DomainError("隐藏方向标识无效或重复");
      // Request normalization is independent of current preference state, so old retries stay stable.
      const inputBindings = Object.fromEntries(
        Object.entries(parsed.data.bindings)
          .sort()
          .map(([career, values]) => [
            career,
            Object.fromEntries(Object.entries(values).sort()),
          ]),
      );
      const json = JSON.stringify({
        revision,
        bindings: inputBindings,
        rejectedKeys,
        activeKey: parsed.data.activeKey,
      });
      return deps.transaction(() => {
        const old = replay(id, requestKey, "preferences", json);
        if (old) return { revision: old.revision };
        const state = current(id);
        if (state.revision !== revision)
          throw new DomainError(
            "隐藏探索已在其他页面更新，请重新加载后操作",
            409,
          );
        const snapshot = deps.skills(id),
          bindings = validateBindings(parsed.data.bindings, snapshot.skills),
          known = records(id);
        const discovered = (key: string) =>
          known.some(
            (row) =>
              row.career_key === key &&
              row.rule_version ===
                HIDDEN_CAREERS.find((item) => item.key === key)?.ruleVersion,
          );
        if (rejectedKeys.some((key) => !discovered(key)))
          throw new DomainError("尚未记录发现的方向不能拒绝");
        let activeKey = parsed.data.activeKey;
        if (activeKey && rejectedKeys.includes(activeKey)) {
          if (
            state.activeKey === activeKey &&
            !state.rejectedKeys.includes(activeKey)
          )
            activeKey = null;
          else throw new DomainError("请先主动恢复这个已拒绝方向");
        }
        if (activeKey) {
          if (!discovered(activeKey))
            throw new DomainError("请先检查并记录该方向的发现");
          if (
            activeKey !== state.activeKey &&
            !match(bindings, snapshot.skills).find(
              (item) => item.key === activeKey,
            )!.eligible
          )
            throw new DomainError("当前条件尚未满足，不能开始或切换到该方向");
        }
        const next = { bindings, rejectedKeys, activeKey };
        if (
          JSON.stringify(next) ===
          JSON.stringify({
            bindings: state.bindings,
            rejectedKeys: state.rejectedKeys,
            activeKey: state.activeKey,
          })
        )
          return { revision };
        const result = { revision: revision + 1 };
        append(
          id,
          revision + 1,
          requestKey,
          "preferences",
          json,
          next,
          result,
          deps.clock().toISOString(),
        );
        return result;
      });
    },
    history(id: string): HiddenHistory {
      deps.requireUser(id);
      const versions = db
        .prepare(
          "SELECT * FROM hidden_career_versions WHERE user_id=? ORDER BY revision DESC",
        )
        .all(id) as Version[];
      return {
        versions: versions.map((row) => ({
          revision: row.revision,
          operation: row.operation,
          createdAt: row.created_at,
          ...JSON.parse(row.state_json),
          discoveredKeys: JSON.parse(row.result_json).discoveredKeys ?? [],
        })),
        discoveries: records(id).map((row) => ({
          careerKey: row.career_key,
          ruleVersion: row.rule_version,
          discoveredAt: row.discovered_at,
          evidence: JSON.parse(row.evidence_json),
        })),
      };
    },
  };
}
