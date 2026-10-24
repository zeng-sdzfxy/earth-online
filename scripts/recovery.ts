import {
  createBackup,
  inspectBackup,
  restoreBackup,
  readiness,
} from "../server/recovery/service.ts";
import { resolve, dirname } from "node:path";
import { createInterface, emitKeypressEvents } from "node:readline";

const help = `Earth Online local recovery (Python 3.11+ and Node 22 required)
node --import tsx scripts/recovery.ts backup <source.sqlite> <new.eobackup>
node --import tsx scripts/recovery.ts inspect <backup.eobackup>
node --import tsx scripts/recovery.ts restore <backup.eobackup> <new-directory>
node --import tsx scripts/recovery.ts status <database.sqlite>
Use a separate backup passphrase, 12-256 characters. Passwords are never command arguments.
Interactive input is masked; automated isolated tests may use --password-stdin.
Existing targets are refused. No automatic switch, deletion, reset, or owner-key backup.`;
async function password(stdin: boolean): Promise<string> {
  if (stdin) {
    const input = createInterface({ input: process.stdin });
    try {
      for await (const line of input) return line;
    } finally {
      input.close();
    }
    throw new Error("未提供备份密码");
  }
  if (!process.stdin.isTTY)
    throw new Error("需要交互终端输入备份密码，或显式 --password-stdin");
  process.stdout.write("备份密码（不是账号密码）: ");
  emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      process.stdin.off("keypress", handler);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      error ? reject(error) : resolve(value);
    };
    const handler = (text: string, key: { name: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === "c") return finish(new Error("已取消"));
      if (key.name === "return") return finish();
      if (key.name === "backspace") {
        value = Array.from(value).slice(0, -1).join("");
        return;
      }
      if (text && !key.ctrl) {
        value += text;
      }
    };
    process.stdin.on("keypress", handler);
  });
}
const args = process.argv.slice(2);
if (!args.length || args.includes("--help")) {
  console.log(help);
} else {
  try {
    const action = args[0];
    const stdin = args.includes("--password-stdin");
    const paths = args.slice(1).filter((x) => x !== "--password-stdin");
    const expected =
      action === "backup" || action === "restore"
        ? 2
        : action === "inspect" || action === "status"
          ? 1
          : 0;
    if (
      !expected ||
      paths.length !== expected ||
      paths.some((x) => x.startsWith("--"))
    )
      throw new Error("命令参数无效，使用 --help");
    if (action === "status") console.log(JSON.stringify(readiness(paths[0])));
    else {
      const secret = await password(stdin);
      const auditFile = resolve(
        dirname(paths[1] ?? paths[0]),
        "recovery-audit.jsonl",
      );
      const result =
        action === "backup"
          ? await createBackup(paths[0], paths[1], secret, { auditFile })
          : action === "inspect"
            ? await inspectBackup(paths[0], secret, { auditFile })
            : await restoreBackup(paths[0], paths[1], secret, { auditFile });
      console.log(JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Recovery command failed",
    );
    process.exitCode = 1;
  }
}
