import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import type { User } from "../../src/shared.ts";
import type {
  MonitorRun,
  MonitorState,
} from "../../src/research/monitor-contracts.ts";
import type { createResearch } from "./service.ts";
import {
  fetchPublicRelease,
  RESEARCH_SOURCES,
  type ReleaseReader,
  type PublicRelease,
} from "./public-releases.ts";
const sourceKey = z.enum(["habitica", "dify", "langgraph"]);
export const monitorSettingsInput = z
  .object({
    revision: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER - 1),
    requestKey: z.string().uuid(),
    enabled: z.boolean(),
    sources: z
      .array(sourceKey)
      .min(1)
      .max(3)
      .refine((s) => new Set(s).size === s.length, "来源不能重复"),
  })
  .strict();
export const monitorRunInput = z
  .object({
    revision: z.number().int().nonnegative(),
    requestKey: z.string().uuid(),
  })
  .strict();
type Config = { revision: number; enabled: boolean; sources: string[] };
type RunRow = {
  id: string;
  user_id: string;
  request_key: string;
  request_json: string;
  settings_revision: number;
  trigger: "manual" | "scheduled";
  period: string;
  status: MonitorRun["status"];
  started_at: string;
  finished_at: string | null;
  lease_until: string;
  new_count: number;
  error: string;
};
const toRun = (r: RunRow): MonitorRun => ({
  id: r.id,
  status: r.status,
  trigger: r.trigger,
  period: r.period,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  newCount: r.new_count,
  error: r.error,
  leaseUntil: r.lease_until,
});
function localParts(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date),
    p = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    period: `${p.year}-${p.month}`,
    date: `${p.year}-${p.month}-${p.day}`,
    day: Number(p.day),
    hour: Number(p.hour),
  };
}
export function createResearchMonitor(
  db: DatabaseSync,
  deps: {
    requireUser: (id: string) => User;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
    research: ReturnType<typeof createResearch>;
  },
) {
  function config(id: string): Config {
    const row = db
      .prepare(
        "SELECT revision,config_json FROM research_schedule_versions WHERE user_id=? ORDER BY revision DESC LIMIT 1",
      )
      .get(id) as { revision: number; config_json: string } | undefined;
    return row
      ? { revision: row.revision, ...JSON.parse(row.config_json) }
      : {
          revision: 0,
          enabled: false,
          sources: RESEARCH_SOURCES.map((s) => s.key),
        };
  }
  const getRun = (id: string) =>
    db.prepare("SELECT * FROM research_runs WHERE id=?").get(id) as RunRow;
  function eligible(id: string, c: Config) {
    if (!c.enabled) return false;
    const p = localParts(deps.clock(), deps.requireUser(id).timezone);
    if (p.day === 1 && p.hour < 9) return false;
    const all = db
      .prepare("SELECT * FROM research_runs WHERE user_id=? AND period=?")
      .all(id, p.period) as RunRow[];
    if (all.some((r) => r.status === "success")) return false;
    const failures = all.filter(
      (r) => r.trigger === "scheduled" && r.status === "failed",
    );
    if (failures.length >= 3) return false;
    const last = failures.sort((a, b) =>
      b.finished_at!.localeCompare(a.finished_at!),
    )[0];
    return (
      !last ||
      deps.clock().valueOf() - new Date(last.finished_at!).valueOf() >=
        6 * 60 * 60 * 1000
    );
  }
  function notify(
    id: string,
    kind: "releases" | "failure",
    dedupe: string,
    message: string,
  ) {
    db.prepare(
      "INSERT OR IGNORE INTO research_notifications(id,user_id,kind,dedupe_key,message,created_at,read_at) VALUES(?,?,?,?,?,?,NULL)",
    ).run(randomUUID(), id, kind, dedupe, message, deps.clock().toISOString());
  }
  function fail(runId: string, message: string) {
    const commit = (withNotice: boolean) =>
      deps.transaction(() => {
        const r = getRun(runId);
        if (r.status !== "running") return toRun(r);
        if (config(r.user_id).revision !== r.settings_revision) {
          db.prepare(
            "UPDATE research_runs SET status='cancelled',error='研究设置已变化，本次资料未入档',finished_at=? WHERE id=?",
          ).run(deps.clock().toISOString(), runId);
          return toRun(getRun(runId));
        }
        db.prepare(
          "UPDATE research_runs SET status='failed',error=?,finished_at=? WHERE id=?",
        ).run(message, deps.clock().toISOString(), runId);
        if (withNotice && r.trigger === "scheduled")
          notify(
            r.user_id,
            "failure",
            "failure:" + r.period,
            "本月公开研究检查失败，请查看记录并按需手动重试。",
          );
        return toRun(getRun(runId));
      });
    try {
      return commit(true);
    } catch {
      return commit(false);
    }
  }
  async function execute(
    id: string,
    input: { revision: number; requestKey: string },
    reader: ReleaseReader,
    trigger: "manual" | "scheduled",
  ): Promise<MonitorRun | null> {
    const user = deps.requireUser(id),
      requestJson = JSON.stringify({ revision: input.revision, trigger });
    const start = deps.transaction(() => {
      db.prepare(
        "UPDATE research_runs SET status='failed',error='上次检查已超时或服务中断，可重新检查',finished_at=? WHERE user_id=? AND status='running' AND lease_until<=?",
      ).run(deps.clock().toISOString(), id, deps.clock().toISOString());
      const replay = db
        .prepare(
          "SELECT * FROM research_runs WHERE user_id=? AND request_key=?",
        )
        .get(id, input.requestKey) as RunRow | undefined;
      if (replay) {
        if (replay.request_json !== requestJson)
          throw new DomainError("同一检查请求不能用于不同设置", 409);
        return { row: replay, replay: true };
      }
      const c = config(id);
      if (c.revision !== input.revision)
        throw new DomainError(
          "研究设置已在其他页面更新，请重新加载后再检查",
          409,
        );
      if (trigger === "scheduled" && !eligible(id, c)) return null;
      if (
        db
          .prepare(
            "SELECT id FROM research_runs WHERE user_id=? AND status='running'",
          )
          .get(id)
      )
        throw new DomainError("已有公开研究检查正在进行，请稍后重新加载", 409);
      const now = deps.clock(),
        runId = randomUUID();
      db.prepare(
        "INSERT INTO research_runs(id,user_id,request_key,request_json,settings_revision,trigger,period,status,started_at,finished_at,lease_until,new_count,error) VALUES(?,?,?,?,?,?,?,'running',?,NULL,?,0,'')",
      ).run(
        runId,
        id,
        input.requestKey,
        requestJson,
        c.revision,
        trigger,
        localParts(now, user.timezone).period,
        now.toISOString(),
        new Date(now.valueOf() + 120000).toISOString(),
      );
      return { row: getRun(runId), replay: false, sources: c.sources };
    });
    if (!start) return null;
    if (start.replay) return toRun(start.row);
    const runId = start.row.id;
    try {
      const releases: { source: string; release: PublicRelease }[] = [];
      for (const source of start.sources!) {
        const result = await reader(source);
        releases.push({ source, release: result });
        if (config(id).revision !== input.revision) break;
      }
      return deps.transaction(() => {
        const r = getRun(runId);
        if (r.status !== "running") return toRun(r);
        if (r.lease_until <= deps.clock().toISOString())
          return fail(runId, "本次检查已超时，迟到资料未入档");
        if (config(id).revision !== input.revision) {
          db.prepare(
            "UPDATE research_runs SET status='cancelled',error='研究设置已变化，本次资料未入档',finished_at=? WHERE id=?",
          ).run(deps.clock().toISOString(), runId);
          return toRun(getRun(runId));
        }
        let count = 0;
        for (const { source, release } of releases) {
          if (
            db
              .prepare(
                "SELECT release_id FROM research_release_records WHERE user_id=? AND source_key=? AND (release_id=? OR tag=?)",
              )
              .get(id, source, release.id, release.tag)
          )
            continue;
          const s = RESEARCH_SOURCES.find((s) => s.key === source)!;
          const researchId = randomUUID(),
            suggestionId = randomUUID();
          deps.research.write(id, {
            revision: deps.research.read(id).revision,
            requestKey: randomUUID(),
            operation: {
              kind: "record",
              record: {
                id: researchId,
                topic: `${s.name} · ${release.tag} 发布记录`,
                date: localParts(deps.clock(), user.timezone).date,
                sources: [
                  {
                    title: `${s.name} ${release.tag}`,
                    url: release.url,
                    claim: `自动收录公开发布记录（上游自述）\n版本：${release.tag}\n发布时间：${release.publishedAt}\n发布说明节选（最多1600字）：\n${release.notes}`,
                    verification: "unverified",
                    basis: "",
                  },
                ],
                analysis: `【规则提示，非AI分析】${s.name}发布记录可供${s.scope}参考。尚未评估与本项目的兼容性或实际收益。`,
                scope: s.scope,
                limitations:
                  "仅收录各来源最新稳定release，可能遗漏中间版本；资料为上游自述，未经独立核验。未运行第三方代码、未安装软件，不代表本系统已开发或已更新。",
              },
            },
          });
          deps.research.write(id, {
            revision: deps.research.read(id).revision,
            requestKey: randomUUID(),
            operation: {
              kind: "suggestion",
              suggestion: {
                id: suggestionId,
                researchId,
                title: `评估 ${s.name} ${release.tag} 的参考价值`,
                proposal: `人工阅读来源并评估${s.scope}；确认适用后再单独设计和开发。`,
                value: "可能补充设计参考，具体收益待验证。",
                cost: "需要阅读、兼容性评估和独立开发估算。",
                risk: "上游声明未经独立核验；可能不适合单用户系统，不能直接复制代码或执行安装。",
              },
            },
          });
          db.prepare(
            "INSERT INTO research_release_records(user_id,source_key,release_id,tag,published_at,research_id,suggestion_id,run_id,collected_at) VALUES(?,?,?,?,?,?,?,?,?)",
          ).run(
            id,
            source,
            release.id,
            release.tag,
            release.publishedAt,
            researchId,
            suggestionId,
            runId,
            deps.clock().toISOString(),
          );
          count++;
        }
        db.prepare(
          "UPDATE research_runs SET status='success',new_count=?,finished_at=? WHERE id=?",
        ).run(count, deps.clock().toISOString(), runId);
        if (count)
          notify(
            id,
            "releases",
            runId,
            `收录了 ${count} 条此前未记录的公开发布资料，已形成待评估档案与建议；不是本系统更新。`,
          );
        return toRun(getRun(runId));
      });
    } catch (e) {
      return fail(
        runId,
        e instanceof DomainError
          ? e.message
          : "公开研究获取或保存失败，资料未入档；请稍后重试",
      );
    }
  }
  return {
    read(id: string): MonitorState {
      const user = deps.requireUser(id),
        c = config(id);
      return {
        ...c,
        timezone: user.timezone,
        schedule: "每月1日09:00；运行中补检本月，不追补旧月",
        catalog: RESEARCH_SOURCES.map((s) => ({ ...s })),
        runs: (
          db
            .prepare(
              "SELECT * FROM research_runs WHERE user_id=? ORDER BY rowid DESC LIMIT 20",
            )
            .all(id) as RunRow[]
        ).map(toRun),
        notifications: db
          .prepare(
            "SELECT id,kind,message,created_at AS createdAt,read_at AS readAt FROM research_notifications WHERE user_id=? ORDER BY rowid DESC LIMIT 20",
          )
          .all(id) as unknown as MonitorState["notifications"],
      };
    },
    configure(id: string, input: z.infer<typeof monitorSettingsInput>) {
      deps.requireUser(id);
      const parsed = monitorSettingsInput.safeParse(input);
      if (!parsed.success)
        throw new DomainError("研究设置无效，请选择固定来源");
      const { revision, requestKey, enabled } = parsed.data,
        sources = [...parsed.data.sources].sort(),
        json = JSON.stringify({ enabled, sources });
      return deps.transaction(() => {
        const replay = db
          .prepare(
            "SELECT revision,config_json FROM research_schedule_versions WHERE user_id=? AND request_key=?",
          )
          .get(id, requestKey) as
          { revision: number; config_json: string } | undefined;
        if (replay) {
          if (replay.revision !== revision + 1 || replay.config_json !== json)
            throw new DomainError("同一设置请求不能用于不同内容", 409);
          return { revision: replay.revision };
        }
        if (config(id).revision !== revision)
          throw new DomainError("研究设置已在其他页面更新，请重新加载", 409);
        db.prepare(
          "INSERT INTO research_schedule_versions(user_id,revision,request_key,config_json,created_at) VALUES(?,?,?,?,?)",
        ).run(id, revision + 1, requestKey, json, deps.clock().toISOString());
        return { revision: revision + 1 };
      });
    },
    async run(
      id: string,
      input: z.infer<typeof monitorRunInput>,
      reader: ReleaseReader = fetchPublicRelease,
    ) {
      deps.requireUser(id);
      const parsed = monitorRunInput.safeParse(input);
      if (!parsed.success) throw new DomainError("研究检查请求无效");
      return (await execute(id, parsed.data, reader, "manual"))!;
    },
    async tick(reader: ReleaseReader = fetchPublicRelease) {
      const users = db.prepare("SELECT id FROM users").all() as {
        id: string;
      }[];
      for (const { id } of users) {
        const c = config(id);
        if (!eligible(id, c)) continue;
        try {
          await execute(
            id,
            { revision: c.revision, requestKey: "scheduled:" + randomUUID() },
            reader,
            "scheduled",
          );
        } catch (e) {
          if (!(e instanceof DomainError && e.status === 409)) throw e;
        }
      }
    },
    acknowledge(id: string, noticeId: string) {
      deps.requireUser(id);
      return deps.transaction(() => {
        if (
          !db
            .prepare(
              "SELECT id FROM research_notifications WHERE user_id=? AND id=?",
            )
            .get(id, noticeId)
        )
          throw new DomainError("研究通知不存在", 404);
        db.prepare(
          "UPDATE research_notifications SET read_at=COALESCE(read_at,?) WHERE user_id=? AND id=?",
        ).run(deps.clock().toISOString(), id, noticeId);
        return { ok: true };
      });
    },
  };
}
