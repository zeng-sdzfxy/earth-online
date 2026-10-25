import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const executable = require("electron");
const root = path.resolve(import.meta.dirname, "..");
const dir = path.join(root, "artifacts", "p001", `native-${Date.now()}`);
mkdirSync(dir, { recursive: true });
for (const phase of ["first", "restore"]) {
  const result = spawnSync(
    executable,
    [
      "desktop/pet/main.cjs",
      "--smoke",
      `--state-dir=${dir}`,
      ...(process.argv.includes("--with-tasks")
        ? ["--test-service=http://127.0.0.1:3140"]
        : []),
      ...(phase === "restore" ? ["--restore"] : []),
    ],
    {
      cwd: root,
      encoding: "utf8",
      timeout: 90000,
      windowsHide: true,
      env: Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) => key !== "ELECTRON_RUN_AS_NODE",
        ),
      ),
    },
  );
  console.log(result.stdout);
  if (result.status !== 0) {
    console.error(result.stderr);
    throw (
      result.error ||
      new Error(`Native ${phase} failed: ${result.status}; ${dir}`)
    );
  }
  const report = JSON.parse(
    readFileSync(path.join(dir, "result.json"), "utf8"),
  );
  assert.ok(report.checks.length >= 18);
  renameSync(path.join(dir, "result.json"), path.join(dir, `${phase}.json`));
  if (phase === "first")
    renameSync(
      path.join(dir, "write-failure-directory"),
      path.join(dir, "first-write-failure-directory"),
    );
}
console.log(`Native launch, exit and process restart verified: ${dir}`);
