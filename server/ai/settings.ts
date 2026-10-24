import { z } from "zod";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
export const modelSettingsSchema = z
  .object({
    region: z
      .enum(["beijing", "singapore", "hongkong", "virginia"])
      .default("beijing"),
    model: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/)
      .default("deepseek-v4.1-flash"),
    timeoutMs: z.number().int().min(1000).max(180000).default(90000),
    jsonMaxTokens: z.number().int().min(16).max(32768).default(4096),
    streamMaxTokens: z.number().int().min(16).max(32768).default(2048),
    temperature: z.number().min(0).max(2).default(0.3),
    enableThinking: z.boolean().default(false),
    inputCnyPerMillion: z
      .number()
      .finite()
      .min(0)
      .max(100000)
      .nullable()
      .default(null),
    outputCnyPerMillion: z
      .number()
      .finite()
      .min(0)
      .max(100000)
      .nullable()
      .default(null),
    monthlyReminderCny: z
      .number()
      .finite()
      .positive()
      .max(1000000)
      .nullable()
      .default(null),
  })
  .strict();
export type ModelSettings = z.infer<typeof modelSettingsSchema>;
export function loadModelSettings(path: string): ModelSettings {
  try {
    return modelSettingsSchema.parse(
      existsSync(path)
        ? JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""))
        : {},
    );
  } catch {
    throw new Error(
      "Model settings are invalid. Check the local settings file; no configuration was applied.",
    );
  }
}

export function saveModelSettings(path: string, input: unknown) {
  const settings = modelSettingsSchema.parse(input);
  const temporary = path + ".pending-" + crypto.randomUUID();
  writeFileSync(temporary, JSON.stringify(settings, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx",
  });
  renameSync(temporary, path);
  return settings;
}
