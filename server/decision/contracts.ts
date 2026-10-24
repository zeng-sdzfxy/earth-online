import { z } from "zod";
const text = (max: number) => z.string().trim().min(1).max(max);
export const decisionInput = z
  .object({
    question: text(300),
    options: z
      .array(
        z
          .object({
            id: z.string().regex(/^option-[1-5]$/),
            title: text(80),
            description: text(1000),
          })
          .strict(),
      )
      .min(2)
      .max(5),
    constraints: text(1500),
    horizon: text(120),
    values: text(800),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (new Set(v.options.map((o) => o.id)).size !== v.options.length)
      ctx.addIssue({
        code: "custom",
        message: "方案标识不能重复",
        path: ["options"],
      });
    if (new Set(v.options.map((o) => o.title)).size !== v.options.length)
      ctx.addIssue({
        code: "custom",
        message: "方案名称不能重复",
        path: ["options"],
      });
  });
export const decisionRequest = z
  .object({
    question: text(300),
    options: z
      .array(
        z
          .object({
            id: z.string().regex(/^option-[1-5]$/),
            title: text(80),
            description: text(1000),
          })
          .strict(),
      )
      .min(2)
      .max(5),
    constraints: text(1500),
    horizon: text(120),
    values: text(800),
    requestKey: z.string().uuid(),
    decisionId: z.string().uuid().optional(),
    baseVersion: z.number().int().positive().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const result = decisionInput.safeParse({
      question: v.question,
      options: v.options,
      constraints: v.constraints,
      horizon: v.horizon,
      values: v.values,
    });
    if (!result.success)
      for (const issue of result.error.issues) ctx.addIssue(issue);
    if (!!v.decisionId !== (v.baseVersion !== undefined))
      ctx.addIssue({
        code: "custom",
        message: "修改分析需要决策标识和当前版本",
        path: ["baseVersion"],
      });
  });
const lines = z.array(text(500)).min(1).max(5);
export const decisionResult = z
  .object({
    summary: text(1200),
    assumptions: lines,
    unknowns: lines,
    options: z
      .array(
        z
          .object({
            optionId: text(30),
            advantages: lines,
            disadvantages: lines,
            risks: lines,
            longTermImpact: lines,
          })
          .strict(),
      )
      .min(2)
      .max(5),
    recommendation: z
      .object({
        optionId: text(30).nullable(),
        conditions: lines,
        reason: text(1000),
        nextSteps: lines,
      })
      .strict(),
  })
  .strict();
