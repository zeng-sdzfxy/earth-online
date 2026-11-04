import {
  attributeDefinitions,
  definitionComparisonKeys,
} from "../attributes/service.ts";
import { isBuiltin } from "../attributes/defaults.ts";
import type { AttributeDefinition } from "../../src/attributes/contracts.ts";
import type { DatabaseSync } from "node:sqlite";
import type { User } from "../../src/shared.ts";
import type {
  AttributeHistory,
  HistoryMethod,
  AssessmentArchive,
} from "../../src/attribute-history/contracts.ts";
import { dateInZone, shiftDate } from "../domain/rules.ts";
import { DomainError } from "../domain/error.ts";

// Read-only projection. No inferred observation-to-assessment foreign keys.
export function createAttributeHistory(
  db: DatabaseSync,
  {
    clock,
    requireUser,
  }: { clock: () => Date; requireUser: (id: string) => User },
) {
  function read(
    userId: string,
    input: { attribute: string; window: string },
  ): AttributeHistory {
    const user = requireUser(userId);
    if (!["7", "30", "90", "all"].includes(input.window))
      throw new DomainError("请选择7/30/90天或全部");
    const now = clock(),
      cutoff = now.toISOString(),
      end = dateInZone(now, user.timezone);
    const start =
      input.window === "all" ? null : shiftDate(end, 1 - Number(input.window));
    // One read snapshot across observations and independent assessment archives.
    db.exec("SAVEPOINT attribute_history_read");
    try {
      if (
        !attributeDefinitions(db, userId).some((a) => a.key === input.attribute)
      )
        throw new DomainError("未知属性");
      const rows = db
        .prepare(
          "SELECT id,score,source,created_at FROM observations WHERE user_id=? AND attribute=? ORDER BY rowid",
        )
        .all(userId, input.attribute) as {
        id: string;
        score: number;
        source: string;
        created_at: string;
      }[];
      // ISO offsets and historical noncanonical timestamps must sort by instants.
      rows.sort((a, b) => {
        const at = Date.parse(a.created_at),
          bt = Date.parse(b.created_at);
        return (
          (Number.isFinite(at) ? at : Infinity) -
          (Number.isFinite(bt) ? bt : Infinity)
        );
      });
      const bindings = new Map(
        (
          db
            .prepare(
              "SELECT l.observation_id,d.version,d.definition_json,d.created_at FROM observation_definition_links l JOIN attribute_definition_versions d ON d.user_id=l.user_id AND d.attribute_key=l.attribute_key AND d.version=l.definition_version WHERE l.user_id=? AND l.attribute_key=?",
            )
            .all(userId, input.attribute) as {
            observation_id: string;
            version: number;
            definition_json: string;
            created_at: string;
          }[]
        ).map((r) => [
          r.observation_id,
          {
            ...JSON.parse(r.definition_json),
            version: r.version,
            createdAt: r.created_at,
            builtin: isBuiltin(input.attribute),
          } as AttributeDefinition,
        ]),
      );
      const methodKeys = definitionComparisonKeys(db, userId, input.attribute);
      const records: AttributeHistory["records"] = [];
      let previousMethod: string | null = null;
      for (const row of rows) {
        const time = Date.parse(row.created_at),
          valid = Number.isFinite(time);
        if (valid && time > now.getTime()) continue;
        const localDate = valid
          ? dateInZone(new Date(time), user.timezone)
          : null;
        // Undated legacy rows remain inspectable in all; never fabricate a date.
        if (start && (!localDate || localDate < start || localDate > end))
          continue;
        const known = [
          "self_report",
          "ai_initial_v1",
          "ai_followup_v2",
          "ai_action_v1",
        ].includes(row.source);
        const validScore =
          Number.isInteger(row.score) && row.score >= 0 && row.score <= 100;
        const method: HistoryMethod =
          known && validScore ? (row.source as HistoryMethod) : "legacy";
        const definition = bindings.get(row.id) ?? null;
        const comparable =
          method === "self_report" &&
          valid &&
          (isBuiltin(input.attribute) || definition !== null);
        const comparisonKey = comparable
          ? isBuiltin(input.attribute)
            ? `builtin:${input.attribute}`
            : (methodKeys.get(definition!.version) ?? null)
          : null;
        const signature =
          comparisonKey ??
          (method === "legacy" ? `legacy:${row.source}` : method);
        records.push({
          id: row.id,
          score: row.score,
          source: row.source,
          savedAt: row.created_at,
          observedAt: null,
          localDate,
          method,
          comparable,
          comparisonKey,
          definition,
          methodBasis: definition
            ? `本人手动0–100整数输入；记录定义v${definition.version}：${definition.method}。仅作同口径主观记录对比。`
            : !isBuiltin(input.attribute)
              ? "未绑定定义版本，方法未知，仅保留原值，不参与比较。"
              : method === "self_report"
                ? "本人手动0–100整数输入；仅作同口径主观记录对比，未保存标准化量表版本。"
                : method === "ai_action_v1"
                  ? "基于本人选定行动的AI能力估计，经本人确认；与问卷/手动自评方法不同，完整证据在任务日志能力候选历史。"
                  : method === "legacy"
                    ? "旧来源或数值不符合当前输入口径；方法依据未保存，保留原值，不参与比较。"
                    : "由系统评估入口生成；source仅标记入口版本，逐次模型/量表版本未保存，无法确认可比性。",
          methodChanged:
            previousMethod !== null && previousMethod !== signature,
        });
        previousMethod = signature;
      }
      const archives: AssessmentArchive[] = [];
      const profile = db
        .prepare(
          "SELECT assessment_json,answers_json FROM system_profiles WHERE user_id=?",
        )
        .get(userId) as
        | { assessment_json: string | null; answers_json: string | null }
        | undefined;
      const append = (
        id: string,
        source: string,
        savedAt: string | null,
        assessment: string,
        answers: string | null,
      ) => {
        try {
          const parsed = JSON.parse(assessment),
            answerData = answers ? JSON.parse(answers) : null;
          const value = parsed?.attributes?.[input.attribute];
          archives.push({
            id,
            source,
            savedAt,
            linkedObservationId: null,
            score:
              typeof value?.score === "number" && Number.isFinite(value.score)
                ? value.score
                : null,
            reason: typeof value?.reason === "string" ? value.reason : null,
            answers: answerData,
            error: null,
          });
        } catch {
          archives.push({
            id,
            source,
            savedAt,
            linkedObservationId: null,
            score: null,
            reason: null,
            answers: null,
            error:
              "原始档案格式异常；未据此生成分数，请通过个人数据导出保留原文。",
          });
        }
      };
      // updated_at is mutable profile time, not the initial assessment time.
      if (isBuiltin(input.attribute) && profile?.assessment_json)
        append(
          "initial",
          "ai_initial_v1",
          null,
          profile.assessment_json,
          profile.answers_json,
        );
      const revisions = db
        .prepare(
          "SELECT id,assessment_json,answers_json,created_at FROM assessment_revisions WHERE user_id=? ORDER BY created_at,rowid",
        )
        .all(userId) as {
        id: string;
        assessment_json: string;
        answers_json: string;
        created_at: string;
      }[];
      for (const r of isBuiltin(input.attribute) ? revisions : [])
        append(
          r.id,
          "ai_followup_v2",
          r.created_at,
          r.assessment_json,
          r.answers_json,
        );
      db.exec("RELEASE attribute_history_read");
      return {
        attribute: input.attribute,
        window: input.window,
        start,
        end,
        timezone: user.timezone,
        cutoff,
        records,
        archives,
      };
    } catch (error) {
      db.exec(
        "ROLLBACK TO attribute_history_read; RELEASE attribute_history_read",
      );
      throw error;
    }
  }
  return { read };
}
