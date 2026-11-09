import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { AIProvider } from "../system/bailian.ts";
import { DomainError } from "../domain/error.ts";
import {
  classifyExpenseDescription,
  expenseCategories,
  type ExpenseCategoryKey,
} from "../../src/expenses/categories.ts";
import type { ExpenseRecord as SharedExpenseRecord } from "../../src/expenses/contracts.ts";

interface Dependencies {
  requireUser: (id: string) => { timezone: string };
  clock: () => Date;
  transaction: <T>(operation: () => T) => T;
}

interface ExpenseRow {
  id: string;
  user_id: string;
  request_key: string;
  request_json: string;
  amount_fen: number;
  description: string;
  local_date: string;
  category_key: ExpenseCategoryKey | null;
  classification_source: "rule" | "manual" | "unclassified";
  revision: number;
  created_at: string;
  updated_at: string;
}

const categoryKeys = expenseCategories.map(({ key }) => key) as [
  ExpenseCategoryKey,
  ...ExpenseCategoryKey[],
];
const categorySchema = z.enum(categoryKeys);
const amountSchema = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const descriptionSchema = z.string().trim().min(1, "请输入消费描述").max(160);
const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD")
  .refine(
    (value) =>
      !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value,
    "日期无效",
  );
const createInput = z
  .object({
    requestKey: z.string().uuid(),
    amountFen: amountSchema,
    description: descriptionSchema,
    localDate: daySchema,
    categoryKey: categorySchema.nullable().optional(),
  })
  .strict();
const updateInput = z
  .object({
    expectedRevision: z.number().int().positive(),
    amountFen: amountSchema.optional(),
    description: descriptionSchema.optional(),
    localDate: daySchema.optional(),
    categoryKey: categorySchema.nullable().optional(),
  })
  .strict()
  .refine(
    ({ expectedRevision: _expectedRevision, ...patch }) =>
      Object.keys(patch).length > 0,
    "请至少修改一个字段",
  );
const classifyInput = z
  .object({
    consent: z.boolean(),
    expectedRevision: z.number().int().positive(),
  })
  .strict();
const monthInput = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "月份格式应为 YYYY-MM")
  .refine((value) => Number(value.slice(0, 4)) > 0, "月份无效");

function toRecord(row: ExpenseRow): SharedExpenseRecord {
  return {
    id: row.id,
    amountFen: row.amount_fen,
    description: row.description,
    localDate: row.local_date,
    categoryKey: row.category_key,
    classificationSource: row.classification_source,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function monthBounds(month: string) {
  const value = monthInput.parse(month);
  const [year, monthNumber] = value.split("-").map(Number);
  const next =
    monthNumber === 12
      ? `${String(year + 1).padStart(4, "0")}-01`
      : `${String(year).padStart(4, "0")}-${String(monthNumber + 1).padStart(2, "0")}`;
  return { start: `${value}-01`, end: `${next}-01` };
}

export function createExpenses(db: DatabaseSync, dependencies: Dependencies) {
  const { requireUser, clock, transaction } = dependencies;
  const byId = (userId: string, id: string) =>
    db
      .prepare("SELECT * FROM expense_records WHERE id=? AND user_id=?")
      .get(id, userId) as ExpenseRow | undefined;

  return {
    read(userId: string, month: string) {
      requireUser(userId);
      const { start, end } = monthBounds(month);
      const rows = db
        .prepare(
          "SELECT * FROM expense_records WHERE user_id=? AND local_date>=? AND local_date<? ORDER BY local_date DESC,created_at DESC,rowid DESC",
        )
        .all(userId, start, end) as unknown as ExpenseRow[];
      const totals = new Map<
        ExpenseCategoryKey,
        { amountFen: number; count: number }
      >();
      let totalFen = 0,
        unclassifiedFen = 0,
        unclassifiedCount = 0;
      for (const row of rows) {
        totalFen += row.amount_fen;
        if (row.category_key === null) {
          unclassifiedFen += row.amount_fen;
          unclassifiedCount++;
        } else {
          const current = totals.get(row.category_key) ?? {
            amountFen: 0,
            count: 0,
          };
          current.amountFen += row.amount_fen;
          current.count++;
          totals.set(row.category_key, current);
        }
      }
      return {
        month,
        entries: rows.map(toRecord),
        summary: {
          totalFen,
          unclassifiedFen,
          unclassifiedCount,
          byCategory: expenseCategories.flatMap(({ key }) => {
            const value = totals.get(key);
            return value ? [{ categoryKey: key, ...value }] : [];
          }),
        },
      };
    },

    create(userId: string, raw: unknown) {
      requireUser(userId);
      const input = createInput.parse(raw);
      const requestJson = JSON.stringify({
        amountFen: input.amountFen,
        description: input.description,
        localDate: input.localDate,
        categoryKey: input.categoryKey ?? null,
      });
      const current = transaction(() => {
        const existing = db
          .prepare(
            "SELECT * FROM expense_records WHERE user_id=? AND request_key=?",
          )
          .get(userId, input.requestKey) as ExpenseRow | undefined;
        if (existing) {
          if (existing.request_json !== requestJson)
            throw new DomainError("记账请求标识已用于不同内容", 409);
          return existing;
        }
        const inferred =
          input.categoryKey === undefined
            ? classifyExpenseDescription(input.description)
            : input.categoryKey;
        const classificationSource =
          input.categoryKey !== undefined
            ? inferred === null
              ? "unclassified"
              : "manual"
            : inferred === null
              ? "unclassified"
              : "rule";
        const id = randomUUID();
        const timestamp = clock().toISOString();
        db.prepare(
          "INSERT INTO expense_records(id,user_id,request_key,request_json,amount_fen,description,local_date,category_key,classification_source,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,1,?,?)",
        ).run(
          id,
          userId,
          input.requestKey,
          requestJson,
          input.amountFen,
          input.description,
          input.localDate,
          inferred,
          classificationSource,
          timestamp,
          timestamp,
        );
        return byId(userId, id)!;
      });
      return toRecord(current);
    },

    update(userId: string, id: string, raw: unknown) {
      requireUser(userId);
      const input = updateInput.parse(raw);
      return transaction(() => {
        const current = byId(userId, id);
        if (!current) throw new DomainError("消费记录不存在", 404);
        if (current.revision !== input.expectedRevision)
          throw new DomainError("消费记录已变化，请刷新后重试", 409);
        const description = input.description ?? current.description;
        let categoryKey = current.category_key,
          classificationSource = current.classification_source;
        if (Object.hasOwn(input, "categoryKey")) {
          categoryKey = input.categoryKey ?? null;
          classificationSource =
            categoryKey === null ? "unclassified" : "manual";
        } else if (
          description !== current.description &&
          current.classification_source !== "manual"
        ) {
          categoryKey = classifyExpenseDescription(description);
          classificationSource = categoryKey === null ? "unclassified" : "rule";
        }
        const updatedAt = clock().toISOString();
        const result = db
          .prepare(
            "UPDATE expense_records SET amount_fen=?,description=?,local_date=?,category_key=?,classification_source=?,revision=revision+1,updated_at=? WHERE id=? AND user_id=? AND revision=?",
          )
          .run(
            input.amountFen ?? current.amount_fen,
            description,
            input.localDate ?? current.local_date,
            categoryKey,
            classificationSource,
            updatedAt,
            id,
            userId,
            input.expectedRevision,
          );
        if (Number(result.changes) !== 1)
          throw new DomainError("消费记录已变化，请刷新后重试", 409);
        return toRecord(byId(userId, id)!);
      });
    },

    delete(userId: string, id: string, expectedRevision: number) {
      requireUser(userId);
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
        throw new DomainError("记录版本无效");
      return transaction(() => {
        const current = byId(userId, id);
        if (!current) throw new DomainError("消费记录不存在", 404);
        if (current.revision !== expectedRevision)
          throw new DomainError("消费记录已变化，请刷新后重试", 409);
        const result = db
          .prepare(
            "DELETE FROM expense_records WHERE id=? AND user_id=? AND revision=?",
          )
          .run(id, userId, expectedRevision);
        if (Number(result.changes) !== 1)
          throw new DomainError("消费记录已变化，请刷新后重试", 409);
        return { ok: true as const };
      });
    },

    async classify(
      userId: string,
      id: string,
      raw: unknown,
      provider: AIProvider,
    ) {
      requireUser(userId);
      const input = classifyInput.parse(raw);
      if (!input.consent)
        throw new DomainError("调用 AI 分类前请先确认发送消费描述", 403);
      const current = byId(userId, id);
      if (!current) throw new DomainError("消费记录不存在", 404);
      if (current.revision !== input.expectedRevision)
        throw new DomainError("消费记录已变化，请刷新后重试", 409);
      if (current.category_key !== null)
        throw new DomainError("这笔消费已有类别，请先修改为未分类", 409);
      if (!provider.status().configured)
        throw new DomainError("AI 模型暂未配置，请手动选择类别", 503);
      const categoryOptions = expenseCategories
        .map(({ key, label }) => `${key}: ${label}`)
        .join("\n");
      let result: unknown;
      try {
        result = await provider.json(
          `根据用户提供的单笔消费描述选择最合适的类别。只能从以下类别中选一个；不确定时选 other。只返回 JSON：{"categoryKey":"..."}。\n${categoryOptions}`,
          { description: current.description },
        );
      } catch {
        throw new DomainError("AI 分类失败，记录未更改，请手动选择后重试", 502);
      }
      const parsed = z
        .object({ categoryKey: categorySchema })
        .strict()
        .safeParse(result);
      if (!parsed.success)
        throw new DomainError("AI 返回了无效类别，记录未更改，请手动选择", 502);
      const latest = byId(userId, id);
      if (!latest || latest.revision !== input.expectedRevision)
        throw new DomainError("消费记录在分类期间已变化，请刷新后重试", 409);
      return {
        categoryKey: parsed.data.categoryKey,
        expectedRevision: current.revision,
      };
    },
  };
}
