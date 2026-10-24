import { execFile } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scrypt as scryptCallback,
} from "node:crypto";
import {
  appendFile,
  lstat,
  mkdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { inspectMigrationState } from "../db/migrations.ts";

const LIMIT = 64 * 1024 * 1024;
const FORMAT = "earth-online-encrypted-backup";
const AAD = Buffer.from(FORMAT + ":1:scrypt-aes-256-gcm");
const helper = fileURLToPath(new URL("./sqlite_snapshot.py", import.meta.url));
const run = promisify(execFile);
export interface BackupSummary {
  schemaVersion: number;
  tables: Record<string, number>;
  ledger: { exp: number; coins: number; practice: number };
  attachments: string;
  ownerCredential: string;
  accountRecovery: string;
}
interface Metadata {
  format: typeof FORMAT;
  version: 1;
  createdAt: string;
  summary: BackupSummary;
  database: string;
}
interface AuditOptions {
  auditFile?: string;
}
function requirePassword(password: string) {
  if (password.length < 12 || password.length > 256)
    throw new Error("备份密码需 12–256 字，请使用独立密码");
}
async function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scryptCallback(
      password,
      salt,
      32,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
async function validate(image: Buffer): Promise<BackupSummary> {
  if (image.length > LIMIT) throw new Error("备份数据库超过 64 MiB 限制");
  return new Promise((resolve, reject) => {
    const child = execFile(
      "python",
      [helper, "validate"],
      {
        windowsHide: true,
        encoding: "utf8",
        timeout: 30000,
        maxBuffer: 1024 * 1024,
      },
      (error, stdout) => {
        if (error)
          return reject(
            new Error("备份数据库验证失败：需 v5、v6 或 v7、完整性和外键正常"),
          );
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(new Error("备份元数据无效"));
        }
      },
    );
    child.stdin?.on("error", () => {});
    child.stdin?.end(image);
  });
}
async function audit(
  options: AuditOptions,
  operation: string,
  status: string,
  started: number,
) {
  if (!options.auditFile) return;
  await appendFile(
    options.auditFile,
    JSON.stringify({
      time: new Date().toISOString(),
      operation,
      status,
      durationMs: Date.now() - started,
    }) + "\n",
    { mode: 0o600 },
  );
}
async function operation<T>(
  name: string,
  options: AuditOptions,
  work: () => Promise<T>,
) {
  const started = Date.now();
  try {
    const result = await work();
    await audit(options, name, "ok", started);
    return result;
  } catch (error) {
    await audit(options, name, "failed", started);
    throw error;
  }
}
export async function createBackup(
  source: string,
  output: string,
  password: string,
  options: AuditOptions = {},
): Promise<BackupSummary> {
  return operation("backup", options, async () => {
    requirePassword(password);
    if (resolve(source) === resolve(output))
      throw new Error("备份不能覆盖源数据库");
    const info = await lstat(source);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error("源必须是现有数据库文件");
    // Source opens mode=ro in the helper. The password never enters child arguments or environment.
    const { stdout } = await run(
      "python",
      [helper, "snapshot", resolve(source)],
      {
        windowsHide: true,
        encoding: "buffer",
        timeout: 30000,
        maxBuffer: LIMIT + 1024,
      },
    );
    const summary = await validate(stdout);
    const metadata: Metadata = {
      format: FORMAT,
      version: 1,
      createdAt: new Date().toISOString(),
      summary,
      database: stdout.toString("base64"),
    };
    const salt = randomBytes(16),
      iv = randomBytes(12),
      key = await derive(password, salt);
    try {
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(AAD);
      const ciphertext = Buffer.concat([
        cipher.update(JSON.stringify(metadata), "utf8"),
        cipher.final(),
      ]);
      await writeFile(
        output,
        JSON.stringify({
          format: FORMAT,
          version: 1,
          kdf: "scrypt-32768-8-1",
          salt: salt.toString("base64"),
          iv: iv.toString("base64"),
          tag: cipher.getAuthTag().toString("base64"),
          ciphertext: ciphertext.toString("base64"),
        }),
        { flag: "wx", mode: 0o600 },
      );
      return summary;
    } finally {
      key.fill(0);
    }
  });
}
async function openBackup(path: string, password: string) {
  requirePassword(password);
  const info = await lstat(path);
  if (!info.isFile() || info.size > LIMIT * 2)
    throw new Error("备份文件无效或超过大小限制");
  let data: any;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new Error("备份格式无效");
  }
  if (
    data.format !== FORMAT ||
    data.version !== 1 ||
    data.kdf !== "scrypt-32768-8-1"
  )
    throw new Error("不支持的备份版本");
  for (const [name, size] of [
    ["salt", 16],
    ["iv", 12],
    ["tag", 16],
  ] as const)
    if (
      typeof data[name] !== "string" ||
      Buffer.from(data[name], "base64").length !== size
    )
      throw new Error("备份加密参数无效");
  if (typeof data.ciphertext !== "string") throw new Error("备份内容无效");
  const key = await derive(password, Buffer.from(data.salt, "base64"));
  let plain: Metadata;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(data.iv, "base64"),
    );
    decipher.setAAD(AAD);
    decipher.setAuthTag(Buffer.from(data.tag, "base64"));
    plain = JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(data.ciphertext, "base64")),
        decipher.final(),
      ]).toString("utf8"),
    );
  } catch {
    throw new Error("备份密码错误或文件已损坏");
  } finally {
    key.fill(0);
  }
  if (
    plain.format !== FORMAT ||
    plain.version !== 1 ||
    typeof plain.database !== "string"
  )
    throw new Error("备份内部格式无效");
  const image = Buffer.from(plain.database, "base64");
  const summary = await validate(image);
  if (JSON.stringify(summary) !== JSON.stringify(plain.summary))
    throw new Error("备份元数据不一致");
  return { image, summary };
}
export async function inspectBackup(
  path: string,
  password: string,
  options: AuditOptions = {},
): Promise<BackupSummary> {
  return operation(
    "inspect",
    options,
    async () => (await openBackup(path, password)).summary,
  );
}
export async function restoreBackup(
  path: string,
  targetDirectory: string,
  password: string,
  options: AuditOptions = {},
) {
  return operation("restore", options, async () => {
    const { image, summary } = await openBackup(path, password);
    const target = resolve(targetDirectory);
    // mkdir is exclusive: an existing directory/file/symlink is always refused.
    await mkdir(target, { mode: 0o700 });
    const databasePath = resolve(target, "earth-online.sqlite");
    await writeFile(databasePath, image, { flag: "wx", mode: 0o600 });
    await writeFile(
      resolve(target, "recovery-report.json"),
      JSON.stringify(
        {
          restoredAt: new Date().toISOString(),
          summary,
          switchPerformed: false,
          ownerCredential: "excluded",
          passwordReset: false,
        },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
    return { databasePath, summary };
  });
}
export function readiness(path: string): {
  status: "ready";
  schemaVersion: number;
} {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const state = inspectMigrationState(db);
    if (state.pending.length) throw new Error("Database requires migration");
    db.prepare("SELECT id FROM users LIMIT 1").get();
    return { status: "ready", schemaVersion: state.current };
  } finally {
    db.close();
  }
}
