import { spawn } from "node:child_process";
import { mkdirSync, openSync, closeSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
mkdirSync(path.join(root, "artifacts", "p003"), { recursive: true });
const output = openSync(
  path.join(root, "artifacts", "p003", "fixture-server.log"),
  "w",
);
try {
  await fetch("http://127.0.0.1:3140/test/state", {
    signal: AbortSignal.timeout(400),
  });
  throw Error("3140 already occupied; no server started");
} catch (error) {
  if (String(error).includes("already occupied")) throw error;
}
const fixture = spawn(
  process.execPath,
  ["--import", "tsx", "tests/pet_reminder_server.ts"],
  { cwd: root, windowsHide: true, stdio: ["ignore", output, output] },
);
try {
  const start = Date.now();
  while (true) {
    try {
      const res = await fetch("http://127.0.0.1:3140/test/state");
      if (res.ok) break;
    } catch {}
    if (Date.now() - start > 15000) throw Error("Pet fixture did not start");
    await new Promise((r) => setTimeout(r, 200));
  }
  const code = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["scripts/pet-smoke.mjs", "--with-tasks"],
      { cwd: root, windowsHide: true, stdio: "inherit" },
    );
    child.on("error", reject);
    child.on("close", resolve);
  });
  if (code !== 0) throw Error(`Full pet native smoke failed: ${code}`);
} finally {
  fixture.kill();
  closeSync(output);
}
