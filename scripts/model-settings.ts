import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import {
  loadModelSettings,
  modelSettingsSchema,
  saveModelSettings,
} from "../server/ai/settings.ts";
const [command, pathArg, candidate] = process.argv.slice(2);
try {
  if (command === "example")
    console.log(JSON.stringify(modelSettingsSchema.parse({}), null, 2));
  else if (command === "show" && pathArg)
    console.log(JSON.stringify(loadModelSettings(resolve(pathArg)), null, 2));
  else if (
    (command === "validate" || command === "save") &&
    pathArg &&
    candidate
  ) {
    const input = JSON.parse(
      readFileSync(resolve(candidate), "utf8").replace(/^\uFEFF/, ""),
    );
    const settings = modelSettingsSchema.parse(input);
    if (command === "save") saveModelSettings(resolve(pathArg), settings);
    console.log(
      command === "save"
        ? "Settings saved. Restart the local service to apply; credential unchanged."
        : "Settings valid. No files changed.",
    );
  } else throw Error("usage");
} catch {
  console.error(
    "Use: node --import tsx scripts/model-settings.ts example | show <settings-path> | validate|save <settings-path> <candidate-json>. Check fields; no credential is accepted.",
  );
  process.exitCode = 1;
}
