import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import { dateInZone } from "../domain/rules.ts";
import type { User } from "../../src/shared.ts";
import type {
  MetricInput,
  MetricDefinition,
  MetricEntry,
  MetricState,
  MetricHistory,
} from "../../src/metrics/contracts.ts";
const text = (n: number) => z.string().trim().min(1).max(n),
  numeric = z.number().finite().min(-1e9).max(1e9);
const definitionInput = z
  .object({
    key: z.string().uuid(),
    parent: z.enum(["fitness", "professional"]),
    name: text(60),
    unit: text(20),
    method: text(240),
    description: z.string().trim().max(500),
    min: numeric.nullable(),
    max: numeric.nullable(),
    active: z.boolean(),
  })
  .strict()
  .refine(
    (d) => d.min === null || d.max === null || d.min <= d.max,
    "下限不能大于上限",
  );
const entryInput = z
  .object({
    id: z.string().uuid(),
    metricKey: z.string().uuid(),
    definitionVersion: z.number().int().positive(),
    observedOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((v) => {
        const d = new Date(v + "T00:00:00Z");
        return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === v;
      }, "观察日期无效"),
    value: numeric.nullable(),
    note: z.string().trim().max(1000),
  })
  .strict()
  .refine((e) => e.value !== null || !!e.note, "未知记录需填写原因");
export const metricInput = z
  .object({
    revision: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER - 1),
    requestKey: z.string().uuid(),
    operation: z.discriminatedUnion("kind", [
      z
        .object({ kind: z.literal("definition"), definition: definitionInput })
        .strict(),
      z.object({ kind: z.literal("entry"), entry: entryInput }).strict(),
    ]),
  })
  .strict();
const templates: MetricState["templates"] = [
  ...[
    ["strength", "力量自评"],
    ["endurance", "耐力自评"],
    ["cardio", "心肺状态自评"],
    ["flexibility", "柔韧自评"],
    ["recovery", "恢复状态自评"],
  ].map(([key, name]) => ({
    key,
    definition: {
      parent: "fitness" as const,
      name,
      unit: "分",
      method: "本人主观自评（0–100），不作医学或体能检测",
      description: "只记录本人判断，无客观检测或诊断含义。",
      min: 0,
      max: 100,
      active: true,
    },
  })),
  {
    key: "sleep",
    definition: {
      parent: "fitness",
      name: "睡眠时长",
      unit: "小时",
      method: "本人手工记录睡眠总时长",
      description: "保留原始小时数，不据此判断健康状况。",
      min: 0,
      max: 24,
      active: true,
    },
  },
  ...[
    ["coding", "编程自评"],
    ["science", "科研自评"],
    ["project", "项目能力自评"],
  ].map(([key, name]) => ({
    key,
    definition: {
      parent: "professional" as const,
      name,
      unit: "分",
      method: "本人主观自评（0–100），不作专业资质认证",
      description: "与技能等级、任务经验独立，不自动换算。",
      min: 0,
      max: 100,
      active: true,
    },
  })),
];
type DefRow = {
  metric_key: string;
  version: number;
  definition_json: string;
  created_at: string;
};
type EntryRow = {
  entry_id: string;
  revision: number;
  metric_key: string;
  definition_version: number;
  observed_on: string;
  value: number | null;
  note: string;
  created_at: string;
  operation_revision: number;
};
const comparable = (a: MetricDefinition, b: MetricDefinition) =>
  JSON.stringify([a.parent, a.unit, a.method, a.min, a.max]) ===
  JSON.stringify([b.parent, b.unit, b.method, b.min, b.max]);
export function createSubdimensions(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => User;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const revision = (id: string) =>
    Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(revision),0) revision FROM metric_operations WHERE user_id=?",
        )
        .get(id)!.revision,
    );
  function definitions(id: string) {
    return (
      db
        .prepare(
          "SELECT * FROM metric_definition_versions WHERE user_id=? ORDER BY operation_revision",
        )
        .all(id) as DefRow[]
    ).map(
      (row) =>
        ({
          ...JSON.parse(row.definition_json),
          version: row.version,
          createdAt: row.created_at,
        }) as MetricDefinition,
    );
  }
  function current(id: string) {
    const all = definitions(id),
      map = new Map<string, MetricDefinition>();
    for (const d of all) map.set(d.key, d);
    return [...map.values()];
  }
  function entries(id: string, key: string) {
    const defs = definitions(id).filter((d) => d.key === key);
    return (
      db
        .prepare(
          "SELECT * FROM metric_entry_versions WHERE user_id=? AND metric_key=? ORDER BY observed_on DESC,operation_revision DESC",
        )
        .all(id, key) as EntryRow[]
    ).map((r) => ({
      id: r.entry_id,
      revision: r.revision,
      metricKey: r.metric_key,
      definitionVersion: r.definition_version,
      observedOn: r.observed_on,
      value: r.value,
      note: r.note,
      source: "manual" as const,
      createdAt: r.created_at,
      definition: defs.find((d) => d.version === r.definition_version)!,
    }));
  }
  const latestEntries = (all: MetricEntry[]) => {
    const latest = new Map<string, MetricEntry>();
    for (const e of all)
      if (!latest.has(e.id) || latest.get(e.id)!.revision < e.revision)
        latest.set(e.id, e);
    return all.filter((e) => latest.get(e.id) === e);
  };
  function snapshot<T>(fn: () => T): T {
    db.exec("SAVEPOINT metric_read");
    try {
      const result = fn();
      db.exec("RELEASE metric_read");
      return result;
    } catch (e) {
      db.exec("ROLLBACK TO metric_read; RELEASE metric_read");
      throw e;
    }
  }
  return {
    read(id: string): MetricState {
      const user = deps.requireUser(id);
      return snapshot(() => ({
        revision: revision(id),
        timezone: user.timezone,
        templates: structuredClone(templates),
        definitions: current(id).map((d) => {
          const records = latestEntries(entries(id, d.key));
          return {
            ...d,
            totalRecords: records.length,
            latest: records.find((e) => comparable(e.definition, d)) ?? null,
          };
        }),
      }));
    },
    history(id: string, key: string, days: number): MetricHistory {
      const user = deps.requireUser(id);
      if (![0, 7, 30, 90].includes(days))
        throw new DomainError("记录窗口只支持7/30/90天或全部");
      return snapshot(() => {
        const d = current(id).find((d) => d.key === key);
        if (!d) throw new DomainError("指标不存在", 404);
        const all = entries(id, key),
          today = dateInZone(deps.clock(), user.timezone),
          cutoff = new Date(
            Date.parse(today + "T00:00:00Z") - Math.max(0, days - 1) * 86400000,
          )
            .toISOString()
            .slice(0, 10);
        return {
          definition: d,
          definitions: definitions(id)
            .filter((v) => v.key === key)
            .reverse(),
          entries: latestEntries(all)
            .filter((e) => !days || e.observedOn >= cutoff)
            .map((e) => ({
              ...e,
              comparable: comparable(e.definition, d),
              versions: all
                .filter((v) => v.id === e.id)
                .sort((a, b) => b.revision - a.revision),
            })),
        };
      });
    },
    write(id: string, input: z.infer<typeof metricInput>) {
      const user = deps.requireUser(id),
        parsed = metricInput.safeParse(input);
      if (!parsed.success)
        throw new DomainError(
          "指标内容无效：" +
            parsed.error.issues
              .slice(0, 2)
              .map((i) => i.message)
              .join("；"),
        );
      const { revision: base, requestKey, operation: op } = parsed.data,
        json = JSON.stringify({ revision: base, operation: op });
      return deps.transaction(() => {
        const replay = db
          .prepare(
            "SELECT revision,request_json FROM metric_operations WHERE user_id=? AND request_key=?",
          )
          .get(id, requestKey) as
          { revision: number; request_json: string } | undefined;
        if (replay) {
          if (replay.request_json !== json)
            throw new DomainError("同一指标请求不能用于不同内容", 409);
          return { revision: replay.revision };
        }
        if (revision(id) !== base)
          throw new DomainError(
            "指标档案已在其他页面更新，请重新加载后核对并保存；输入仍保留",
            409,
          );
        const defs = current(id),
          now = deps.clock().toISOString();
        if (op.kind === "definition") {
          const d = op.definition,
            old = defs.find((v) => v.key === d.key),
            normalize = (s: string) =>
              s.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
          if (
            defs.some(
              (v) =>
                v.key !== d.key &&
                v.parent === d.parent &&
                normalize(v.name) === normalize(d.name),
            )
          )
            throw new DomainError(
              "同一父属性下已有同名指标，请编辑或恢复原指标",
              409,
            );
          if (!old && defs.length >= 100)
            throw new DomainError("最多保存100个指标定义");
          db.prepare(
            "INSERT INTO metric_definition_versions(user_id,metric_key,version,definition_json,created_at,operation_revision) VALUES(?,?,?,?,?,?)",
          ).run(
            id,
            d.key,
            (old?.version ?? 0) + 1,
            JSON.stringify(d),
            now,
            base + 1,
          );
        } else {
          const e = op.entry,
            d = defs.find((d) => d.key === e.metricKey);
          if (!d) throw new DomainError("关联指标不存在", 404);
          const old = db
            .prepare(
              "SELECT * FROM metric_entry_versions WHERE user_id=? AND entry_id=? ORDER BY revision DESC LIMIT 1",
            )
            .get(id, e.id) as EntryRow | undefined;
          if (
            old &&
            (old.metric_key !== e.metricKey ||
              old.definition_version !== e.definitionVersion)
          )
            throw new DomainError("纠正不能改变原记录的指标或定义版本", 409);
          if (!old) {
            if (!d.active)
              throw new DomainError("指标已停用，可恢复后再新增记录");
            if (e.definitionVersion !== d.version)
              throw new DomainError("指标定义已变化，请重新加载后记录", 409);
            if (
              Number(
                db
                  .prepare(
                    "SELECT COUNT(DISTINCT entry_id) n FROM metric_entry_versions WHERE user_id=?",
                  )
                  .get(id)!.n,
              ) >= 5000
            )
              throw new DomainError("最多保存5000条原始记录");
          }
          const frozen = definitions(id).find(
            (v) => v.key === e.metricKey && v.version === e.definitionVersion,
          );
          if (!frozen) throw new DomainError("指标定义版本不存在", 404);
          if (
            e.value !== null &&
            ((frozen.min !== null && e.value < frozen.min) ||
              (frozen.max !== null && e.value > frozen.max))
          )
            throw new DomainError("记录超出该方法定义的数值范围");
          if (e.observedOn > dateInZone(deps.clock(), user.timezone))
            throw new DomainError("观察日期不能晚于账号时区的今天");
          db.prepare(
            "INSERT INTO metric_entry_versions(user_id,entry_id,revision,metric_key,definition_version,observed_on,value,note,source,created_at,operation_revision) VALUES(?,?,?,?,?,?,?,?,'manual',?,?)",
          ).run(
            id,
            e.id,
            (old?.revision ?? 0) + 1,
            e.metricKey,
            e.definitionVersion,
            e.observedOn,
            e.value,
            e.note,
            now,
            base + 1,
          );
        }
        db.prepare(
          "INSERT INTO metric_operations(user_id,revision,request_key,request_json,created_at) VALUES(?,?,?,?,?)",
        ).run(id, base + 1, requestKey, json, now);
        return { revision: base + 1 };
      });
    },
  };
}
