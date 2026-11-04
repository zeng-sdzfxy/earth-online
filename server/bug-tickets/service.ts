import type { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import {
  attachmentLimits,
  rejectSecrets,
  validateAttachment,
} from "./attachments.ts";
import type {
  BugTicket,
  BugVersion,
  BugTicketList,
  BugAttachment,
} from "../../src/bug-tickets/contracts.ts";
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const fieldsInput = z
  .object({
    title: text(3, 160),
    steps: text(3, 4000),
    expected: text(1, 2000),
    actual: text(1, 2000),
    appVersion: text(1, 120),
    environment: text(1, 500),
    redactedLog: text(0, 4000),
  })
  .strict();
const status = z.enum(["open", "investigating", "verifying", "closed"]),
  revision = z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER - 1);
const fileInput = z
  .object({
    name: text(1, 100),
    mediaType: z.enum(["image/png", "text/plain"]),
    base64: z.string().min(1).max(349528),
  })
  .strict();
const inputSchema = z
  .object({
    requestKey: z.string().uuid(),
    operation: z.discriminatedUnion("kind", [
      z
        .object({
          kind: z.literal("create"),
          fields: fieldsInput,
          attachments: z.array(fileInput).max(3),
          consent: z.literal(true),
          mediaConsent: z.boolean(),
        })
        .strict(),
      z
        .object({
          kind: z.literal("revise"),
          id: z.string().uuid(),
          revision,
          fields: fieldsInput,
          note: text(1, 1000),
          consent: z.literal(true),
          mediaConsent: z.boolean(),
        })
        .strict(),
      z
        .object({
          kind: z.literal("status"),
          id: z.string().uuid(),
          revision,
          status,
          note: text(1, 1000),
        })
        .strict(),
    ]),
  })
  .strict();
export function createBugTickets(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  const schema = () =>
    Number(db.prepare("SELECT MAX(version) n FROM schema_versions").get()!.n);
  function consistent<T>(fn: () => T) {
    db.exec("SAVEPOINT bug_ticket_read");
    try {
      const r = fn();
      db.exec("RELEASE bug_ticket_read");
      return r;
    } catch (e) {
      db.exec("ROLLBACK TO bug_ticket_read; RELEASE bug_ticket_read");
      throw e;
    }
  }
  function detailUnchecked(user: string, id: string): BugTicket {
    const ticket = db
      .prepare("SELECT created_at FROM bug_tickets WHERE user_id=? AND id=?")
      .get(user, id);
    if (!ticket) throw new DomainError("工单不存在", 404);
    const versions = db
      .prepare(
        "SELECT version,snapshot_json,created_at FROM bug_ticket_versions WHERE user_id=? AND ticket_id=? ORDER BY version",
      )
      .all(user, id)
      .map((r) => ({
        ...JSON.parse(String(r.snapshot_json)),
        revision: Number(r.version),
        createdAt: String(r.created_at),
      })) as BugVersion[];
    if (!versions.length)
      throw new DomainError("工单版本缺失，请保留资料后核对", 500);
    const current = versions.at(-1)!;
    const attachments = db
      .prepare(
        "SELECT id,name,media_type mediaType,byte_length byteLength,sha256 FROM bug_ticket_attachments WHERE user_id=? AND ticket_id=? ORDER BY rowid",
      )
      .all(user, id) as unknown as BugAttachment[];
    return {
      id,
      createdAt: String(ticket.created_at),
      revision: current.revision,
      status: current.status,
      fields: current.fields,
      attachments,
      versions,
    };
  }
  return {
    list(user: string): BugTicketList {
      return consistent(() => {
        deps.requireUser(user);
        return {
          tickets: db
            .prepare(
              "SELECT t.id,t.created_at createdAt,v.version revision,json_extract(v.snapshot_json,'$.fields.title') title,json_extract(v.snapshot_json,'$.status') status,v.created_at updatedAt FROM bug_tickets t JOIN bug_ticket_versions v ON v.ticket_id=t.id AND v.user_id=t.user_id WHERE t.user_id=? AND v.version=(SELECT MAX(x.version) FROM bug_ticket_versions x WHERE x.ticket_id=t.id AND x.user_id=t.user_id) ORDER BY t.rowid DESC LIMIT 50",
            )
            .all(user) as unknown as BugTicketList["tickets"],
          limits: { ...attachmentLimits },
          suggestedVersion: `0.1.0 / schema${schema()}（开发版标识，非已核实发布号）`,
        };
      });
    },
    detail(user: string, id: string) {
      return consistent(() => {
        deps.requireUser(user);
        return detailUnchecked(user, id);
      });
    },
    attachment(user: string, id: string, attachmentId: string) {
      return consistent(() => {
        deps.requireUser(user);
        const row = db
          .prepare(
            "SELECT name,media_type,byte_length,sha256,base64 FROM bug_ticket_attachments WHERE user_id=? AND ticket_id=? AND id=?",
          )
          .get(user, id, attachmentId);
        if (!row) throw new DomainError("附件不存在", 404);
        const data = Buffer.from(String(row.base64), "base64");
        if (
          data.length !== row.byte_length ||
          createHash("sha256").update(data).digest("hex") !== row.sha256
        )
          throw new DomainError("附件完整性异常，请保留原资料后核对", 500);
        return {
          name: String(row.name),
          mediaType: String(row.media_type),
          byteLength: Number(row.byte_length),
          sha256: String(row.sha256),
          data,
        };
      });
    },
    write(user: string, raw: unknown): { id: string; revision: number } {
      deps.requireUser(user);
      const input = inputSchema.parse(raw),
        op = input.operation,
        hash = createHash("sha256").update(JSON.stringify(op)).digest("hex");
      return deps.transaction(() => {
        deps.requireUser(user);
        const replay = db
          .prepare(
            "SELECT request_hash,result_json FROM bug_ticket_operations WHERE user_id=? AND request_key=?",
          )
          .get(user, input.requestKey);
        if (replay) {
          if (replay.request_hash !== hash)
            throw new DomainError("请求标识已用于不同工单操作", 409);
          return JSON.parse(String(replay.result_json));
        }
        const at = deps.clock().toISOString();
        let id: string,
          next: number,
          snapshot: Omit<BugVersion, "revision" | "createdAt">;
        if (op.kind === "create" || op.kind === "revise") {
          rejectSecrets(Object.values(op.fields).join("\n"));
          if (op.fields.redactedLog && !op.mediaConsent)
            throw new DomainError(
              "保存日志前请确认已检查脱敏并同意仅本服务器保存",
            );
        }
        if (op.kind === "create") {
          if (
            Number(
              db
                .prepare("SELECT COUNT(*) n FROM bug_tickets WHERE user_id=?")
                .get(user)!.n,
            ) >= 50
          )
            throw new DomainError(
              "已保存50份工单，仍可查看、下载和处理原工单",
              413,
            );
          if (op.attachments.length && !op.mediaConsent)
            throw new DomainError(
              "保存附件前请确认已检查图片、元数据和文本并同意仅本服务器保存",
            );
          const files = op.attachments.map(validateAttachment),
            bytes = files.reduce((n, f) => n + f.byteLength, 0);
          if (bytes > attachmentLimits.maxTotalBytes)
            throw new DomainError("每单附件合计不能超过512KiB", 413);
          const used = Number(
            db
              .prepare(
                "SELECT COALESCE(SUM(byte_length),0) n FROM bug_ticket_attachments WHERE user_id=?",
              )
              .get(user)!.n,
          );
          if (used + bytes > attachmentLimits.maxOwnerBytes)
            throw new DomainError(
              "本人附件已达8MiB上限，仍可无附件建单或处理原工单",
              413,
            );
          id = randomUUID();
          next = 1;
          db.prepare("INSERT INTO bug_tickets VALUES(?,?,?)").run(id, user, at);
          for (const file of files)
            db.prepare(
              "INSERT INTO bug_ticket_attachments VALUES(?,?,?,?,?,?,?,?,?)",
            ).run(
              randomUUID(),
              id,
              user,
              file.name,
              file.mediaType,
              file.byteLength,
              file.sha256,
              file.base64,
              at,
            );
          snapshot = {
            fields: op.fields,
            status: "open",
            kind: "create",
            note: "本人创建，仅本服务器记录，未发送开发者",
            schemaVersion: schema(),
            consent: { body: true, media: op.mediaConsent },
          };
        } else {
          rejectSecrets(op.note);
          const current = detailUnchecked(user, op.id);
          if (current.revision !== op.revision)
            throw new DomainError(
              "工单已被其他页面更新，请加载最新版本再核对",
              409,
            );
          if (
            current.revision >= 20 &&
            !(
              op.kind === "status" &&
              op.status === "closed" &&
              current.status !== "closed"
            )
          )
            throw new DomainError(
              "已达20次工单版本，停止修订和重开；尚未关闭的仍可最后关闭一次",
              413,
            );
          id = op.id;
          next = current.revision + 1;
          if (op.kind === "status" && op.status === current.status)
            throw new DomainError("工单已是该本人标记状态，不重复记录", 409);
          snapshot = {
            fields: op.kind === "revise" ? op.fields : current.fields,
            status: op.kind === "status" ? op.status : current.status,
            kind: op.kind,
            note: op.note,
            schemaVersion: schema(),
            consent:
              op.kind === "revise"
                ? { body: true, media: op.mediaConsent }
                : null,
          };
        }
        db.prepare("INSERT INTO bug_ticket_versions VALUES(?,?,?,?,?)").run(
          id,
          user,
          next,
          JSON.stringify(snapshot),
          at,
        );
        const result = { id, revision: next };
        db.prepare(
          "INSERT INTO bug_ticket_operations VALUES(?,?,?,?,?,?,?)",
        ).run(
          user,
          input.requestKey,
          hash,
          id,
          next,
          JSON.stringify(result),
          at,
        );
        return result;
      });
    },
  };
}
