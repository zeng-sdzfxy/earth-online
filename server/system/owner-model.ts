import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { loadModelSettings } from "../ai/settings.ts";
import { ModelMeter } from "../ai/meter.ts";
import type { ModelSettings } from "../ai/settings.ts";
import { BailianClient } from "./bailian.ts";
const run = promisify(execFile);
export function windowsPowerShellEnvironment(
  extra: Record<string, string> = {},
) {
  // A PowerShell 7 parent may export module paths incompatible with Windows PowerShell 5.
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => name.toLowerCase() !== "psmodulepath",
      ),
    ),
    ...extra,
  };
}
export async function decryptOwnerCredential(path: string) {
  if (process.platform !== "win32")
    throw new Error("Encrypted owner credential requires Windows");
  const command =
    "$ErrorActionPreference='Stop'; $cipher=Get-Content -LiteralPath $env:EARTH_OWNER_CREDENTIAL -Raw; $secure=ConvertTo-SecureString $cipher; [Console]::Out.Write([Net.NetworkCredential]::new('', $secure).Password)";
  try {
    const result = await run(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", command],
      {
        windowsHide: true,
        env: windowsPowerShellEnvironment({
          EARTH_OWNER_CREDENTIAL: resolve(path),
        }),
        timeout: 15000,
        maxBuffer: 4096,
      },
    );
    const key = result.stdout.trim();
    if (key.length < 10) throw new Error("Invalid credential");
    return key;
  } catch {
    throw new Error("Owner credential could not be loaded");
  }
}
export async function createOwnerProvider(
  path = resolve(".data/owner-model.dpapi"),
  options: { settingsPath?: string; meterPath?: string } = {},
) {
  let settings: ModelSettings | undefined,
    invalid = false;
  try {
    settings = loadModelSettings(
      options.settingsPath ?? resolve(".data/model-settings.json"),
    );
  } catch {
    invalid = true;
    console.error(
      "Model settings invalid; AI disabled until corrected and restarted.",
    );
  }
  let meter: ModelMeter | undefined;
  if (options.meterPath)
    try {
      meter = new ModelMeter(options.meterPath);
    } catch {
      console.error(
        "Model accounting unavailable; costs will not be fully recorded.",
      );
    }
  const provider = new BailianClient(fetch, { settings, meter });
  if (invalid) provider.disableConfiguration();
  let stamp = 0,
    busy = false;
  const refresh = async () => {
    if (busy) return;
    busy = true;
    try {
      if (invalid) return;
      const info = await stat(path);
      if (info.mtimeMs !== stamp) {
        const key = await decryptOwnerCredential(path);
        provider.useOwnerCredential(key);
        stamp = info.mtimeMs;
      }
    } catch {
      /* Keep the previous working configuration; never expose decryption output. */
    } finally {
      busy = false;
    }
  };
  await refresh();
  const timer = setInterval(() => void refresh(), 2000);
  timer.unref();
  return {
    provider,
    close: () => {
      clearInterval(timer);
      meter?.close();
    },
  };
}
