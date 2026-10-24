import type express from "express";
import { z } from "zod";
import { ATTRIBUTES } from "../domain/rules.ts";
export const text = z
  .string()
  .trim()
  .min(1, "请输入内容")
  .max(160, "内容不能超过 160 字");
export const attributes = z
  .record(z.string(), z.number().int().min(0).max(100))
  .refine(
    (values) =>
      Object.keys(values).every((key) => ATTRIBUTES.some((a) => a.key === key)),
    "未知属性",
  );
export const timezone = z
  .string()
  .max(80)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "无效时区");
export const setup = z.object({
  nickname: text.max(24),
  password: z.string().min(10, "密码至少 10 位").max(128),
  timezone,
  attributes: attributes.default({}),
  setupToken: z.string().max(200).optional(),
});
export const task = z.object({
  title: text,
  type: z.enum(["main", "side", "daily"]),
  difficulty: z.enum(["easy", "normal", "hard"]),
  attribute: z
    .string()
    .refine((key) => ATTRIBUTES.some((a) => a.key === key), "请选择成长方向"),
  goalId: z.string().uuid().optional(),
});
export const goal = z.object({
  title: text,
  description: z.string().trim().max(2000).default(""),
  targetDate: z
    .string()
    .refine(
      (value) =>
        !value ||
        (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(Date.parse(value)) &&
          new Date(value).toISOString().slice(0, 10) === value),
      "无效目标日期",
    )
    .default(""),
});
export function tokenFrom(request: express.Request) {
  return (
    request.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("earth_session="))
      ?.slice(14) ?? ""
  );
}
