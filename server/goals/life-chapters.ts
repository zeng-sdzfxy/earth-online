import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { DomainError } from "../domain/error.ts";
import {
  customArtKey,
  customChapterTitles,
  type ChapterEvidence,
  type LifeChapterReport,
  type LifeChaptersState,
} from "../../src/system/life-chapter-contracts.ts";

export const lifeLineInput = z
  .object({
    key: z.string().uuid(),
    goal: z.string().trim().min(1).max(80),
    actions: z
      .array(z.string().trim().min(2).max(160))
      .min(2)
      .max(5)
      .refine(
        (items) =>
          new Set(items).size === items.length &&
          items.join("\n").length <= 450,
        "任务须不同，合计不超过 450 字",
      ),
  })
  .strict();

type Row = {
  id: string;
  goalId: string;
  goal: string;
  task: string;
  title: string;
  position: number;
  report: string | null;
  completionId: string | null;
  changed: number;
};

interface Dependencies {
  requireUser: (userId: string) => unknown;
  clock: () => Date;
  transaction: <T>(run: () => T) => T;
  createGoal: (
    userId: string,
    input: { title: string; description: string; targetDate: string },
  ) => { id: string };
  finishGoal: (userId: string, goalId: string) => void;
}

export function createLifeChapters(db: DatabaseSync, deps: Dependencies) {
  function rows(userId: string) {
    return db
      .prepare(
        `
      SELECT lc.id,lc.goal_id AS goalId,g.title AS goal,lc.task,lc.title,lc.position,
             lc.report_json AS report,lc.completion_id AS completionId,
             CASE WHEN lc.completion_id IS NOT NULL AND
               (c.id IS NULL OR c.reversed<>0 OR c.revision<>lc.completion_revision)
             THEN 1 ELSE 0 END AS changed
      FROM life_chapters lc JOIN goals g ON g.id=lc.goal_id AND g.user_id=lc.user_id
      LEFT JOIN completions c ON c.id=lc.completion_id AND c.user_id=lc.user_id
      WHERE lc.user_id=? ORDER BY g.created_at DESC,g.rowid DESC,lc.position
    `,
      )
      .all(userId) as unknown as Row[];
  }

  function evidence(userId: string, completionId: string | null = null) {
    return db
      .prepare(
        `
      SELECT c.id,t.title,c.completed_at AS completedAt,c.local_date AS day,
             l.exp,l.coins,c.revision
      FROM completions c JOIN tasks t ON t.id=c.task_id AND t.user_id=c.user_id
      JOIN ledger l ON l.user_id=c.user_id AND l.source='complete:'||c.id||':'||c.revision
      WHERE c.user_id=? AND c.reversed=0 AND (? IS NULL OR c.id=?)
        AND NOT EXISTS (SELECT 1 FROM life_chapters lc WHERE lc.completion_id=c.id)
      ORDER BY c.completed_at DESC,c.rowid DESC LIMIT 100
    `,
      )
      .all(
        userId,
        completionId,
        completionId,
      ) as unknown as (ChapterEvidence & { revision: number })[];
  }

  return {
    read(userId: string): LifeChaptersState {
      deps.requireUser(userId);
      const lines = new Map<string, LifeChaptersState["lines"][number]>();
      for (const row of rows(userId)) {
        const line = lines.get(row.goalId) ?? {
          id: row.goalId,
          title: row.goal,
          chapters: [],
        };
        const report = row.report
          ? (JSON.parse(row.report) as LifeChapterReport)
          : null;
        line.chapters.push({
          id: row.id,
          title: row.title,
          task: row.task,
          status: report
            ? "settled"
            : line.chapters.some((chapter) => chapter.status === "current")
              ? "locked"
              : "current",
          report,
          changed: !!row.changed,
        });
        lines.set(row.goalId, line);
      }
      return { lines: [...lines.values()], eligible: evidence(userId) };
    },
    create(userId: string, raw: z.input<typeof lifeLineInput>) {
      const input = lifeLineInput.parse(raw);
      deps.requireUser(userId);
      return deps.transaction(() => {
        const existing = db
          .prepare(
            `
          SELECT lc.goal_id AS id,g.title,lc.task FROM life_chapters lc JOIN goals g ON g.id=lc.goal_id
          WHERE lc.user_id=? AND lc.request_key=? ORDER BY lc.position
        `,
          )
          .all(userId, input.key) as {
          id: string;
          title: string;
          task: string;
        }[];
        if (existing.length) {
          if (
            existing[0].title !== input.goal ||
            JSON.stringify(existing.map((row) => row.task)) !==
              JSON.stringify(input.actions)
          )
            throw new DomainError("创建请求已用于另一条主线", 409);
          return { id: existing[0].id };
        }
        const goal = deps.createGoal(userId, {
          title: input.goal,
          description: input.actions.join("\n"),
          targetDate: "",
        });
        const insert = db.prepare(`
          INSERT INTO life_chapters(id,user_id,goal_id,request_key,position,task,title) VALUES(?,?,?,?,?,?,?)
        `);
        const titles = customChapterTitles(input.actions);
        input.actions.forEach((task, index) =>
          insert.run(
            randomUUID(),
            userId,
            goal.id,
            input.key,
            index,
            task,
            titles[index],
          ),
        );
        return goal;
      });
    },
    settle(
      userId: string,
      chapterId: string,
      completionId: string,
    ): LifeChapterReport {
      deps.requireUser(userId);
      return deps.transaction(() => {
        const all = rows(userId);
        const chapter = all.find((item) => item.id === chapterId);
        if (!chapter) throw new DomainError("找不到该章节", 404);
        if (chapter.report) {
          if (chapter.completionId !== completionId)
            throw new DomainError("本章已经结算", 409);
          return JSON.parse(chapter.report);
        }
        const line = all.filter((item) => item.goalId === chapter.goalId);
        if (line.find((item) => !item.report)?.id !== chapter.id)
          throw new DomainError("请先完成上一章", 409);
        const match = evidence(userId, completionId)[0];
        if (!match)
          throw new DomainError("需要一条未用于结算的已到账行动", 409);
        const { revision, ...entry } = match;
        const report: LifeChapterReport = {
          id: chapter.id,
          title: chapter.title,
          artKey: customArtKey(chapter.goal, chapter.task, [entry.title]),
          at: deps.clock().toISOString(),
          nextTitle: line[chapter.position + 1]?.title ?? null,
          exp: entry.exp,
          coins: entry.coins,
          entry,
        };
        db.prepare(
          "UPDATE life_chapters SET completion_id=?,completion_revision=?,report_json=? WHERE id=? AND user_id=?",
        ).run(
          completionId,
          revision,
          JSON.stringify(report),
          chapter.id,
          userId,
        );
        if (!report.nextTitle) deps.finishGoal(userId, chapter.goalId);
        return report;
      });
    },
  };
}
