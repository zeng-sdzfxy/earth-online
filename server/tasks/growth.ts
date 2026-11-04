import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { ATTRIBUTES } from "../domain/rules.ts";
import { DomainError } from "../domain/error.ts";
export const growthInput = z
  .object({
    points: z.record(z.string(), z.number().int().nonnegative()),
    proposalId: z.string().uuid().optional(),
    expectedVersion: z.number().int().nonnegative().optional(),
  })
  .strict();
export type GrowthInput = z.infer<typeof growthInput>;
export function checkedPoints(
  raw: unknown,
  total: number,
  selected?: string[],
) {
  const points = growthInput.shape.points.parse(raw),
    keys = Object.keys(points);
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    keys.length < 1 ||
    keys.length > ATTRIBUTES.length ||
    keys.some((k) => !ATTRIBUTES.some((a) => a.key === k)) ||
    Object.values(points).some((v) => !Number.isSafeInteger(v)) ||
    Object.values(points).reduce((a, b) => a + b, 0) !== total
  )
    throw new DomainError("各方向练习点须为非负整数，合计必须等于本次总练习点");
  if (
    selected &&
    (keys.length !== selected.length ||
      selected.some((k) => !Object.hasOwn(points, k)))
  )
    throw new DomainError("分配方向必须与所选方向完全一致");
  return Object.fromEntries(
    ATTRIBUTES.filter((a) => keys.includes(a.key)).map((a) => [
      a.key,
      points[a.key],
    ]),
  );
}
export function readTaskGrowth(
  db: DatabaseSync,
  userId: string,
  taskId: string,
) {
  const task = db
    .prepare("SELECT attribute,exp FROM tasks WHERE id=? AND user_id=?")
    .get(taskId, userId) as { attribute: string; exp: number } | undefined;
  if (!task) throw new DomainError("任务不存在", 404);
  const latest = db
    .prepare(
      "SELECT version,allocation_json FROM task_growth_versions WHERE task_id=? AND user_id=? ORDER BY version DESC LIMIT 1",
    )
    .get(taskId, userId) as
    { version: number; allocation_json: string } | undefined;
  return latest
    ? ({ ...JSON.parse(latest.allocation_json), version: latest.version } as {
        points: Record<string, number>;
        total: number;
        source: string;
        basis: unknown;
        version: number;
      })
    : {
        points: { [task.attribute]: task.exp },
        total: task.exp,
        source: "legacy_single",
        basis: null,
        version: 0,
      };
}
export function saveTaskGrowth(
  db: DatabaseSync,
  userId: string,
  taskId: string,
  input: GrowthInput,
  stamp: string,
  totalOverride?: number,
) {
  const task = db
    .prepare("SELECT exp FROM tasks WHERE id=? AND user_id=?")
    .get(taskId, userId) as { exp: number } | undefined;
  if (!task) throw new DomainError("任务不存在", 404);
  if (
    db
      .prepare(
        "SELECT 1 FROM completions WHERE task_id=? AND user_id=? LIMIT 1",
      )
      .get(taskId, userId)
  )
    throw new DomainError(
      "此任务已有完成或撤销历史，分配已冻结；日程修改只影响未来新实例",
      409,
    );
  if (
    input.expectedVersion !== undefined &&
    readTaskGrowth(db, userId, taskId).version !== input.expectedVersion
  )
    throw new DomainError("任务分配已变化，请刷新后重试", 409);
  const total = totalOverride ?? task.exp,
    points = checkedPoints(input.points, total);
  let source = "manual",
    basis: unknown = null;
  if (input.proposalId) {
    const p = db
      .prepare(
        "SELECT kind,status,snapshot_json FROM action_proposals WHERE id=? AND user_id=?",
      )
      .get(input.proposalId, userId) as
      { kind: string; status: string; snapshot_json: string } | undefined;
    if (!p || p.kind !== "allocation" || p.status !== "pending")
      throw new DomainError("AI分配建议不存在或不可用", 409);
    const s = JSON.parse(p.snapshot_json);
    checkedPoints(s.result.points, total, Object.keys(points));
    basis = {
      proposalId: input.proposalId,
      model: s.model,
      reason: s.result.reason,
      recommendedPoints: s.result.points,
    };
    source =
      JSON.stringify(checkedPoints(s.result.points, total)) ===
      JSON.stringify(points)
        ? "ai"
        : "manual_with_ai_reference";
  }
  const version =
    Number(
      (
        db
          .prepare(
            "SELECT COALESCE(MAX(version),0) n FROM task_growth_versions WHERE task_id=?",
          )
          .get(taskId) as { n: number }
      ).n,
    ) + 1;
  db.prepare("INSERT INTO task_growth_versions VALUES(?,?,?,?,?)").run(
    userId,
    taskId,
    version,
    JSON.stringify({ points, total, source, basis }),
    stamp,
  );
  return readTaskGrowth(db, userId, taskId);
}
export function createTaskGrowth(
  db: DatabaseSync,
  d: {
    requireUser: (id: string) => unknown;
    clock: () => Date;
    transaction: <T>(fn: () => T) => T;
  },
) {
  return {
    read(id: string, taskId: string) {
      d.requireUser(id);
      return readTaskGrowth(db, id, taskId);
    },
    save(id: string, taskId: string, raw: unknown) {
      d.requireUser(id);
      return d.transaction(() =>
        saveTaskGrowth(
          db,
          id,
          taskId,
          growthInput.parse(raw),
          d.clock().toISOString(),
        ),
      );
    },
  };
}
