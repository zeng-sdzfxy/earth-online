import type { DatabaseSync } from "node:sqlite";
import { DomainError } from "../domain/error.ts";
import type { User } from "../../src/shared.ts";
// Fixed business-table allowlist. Auth/session/owner credentials are excluded.
const tables = [
  "life_chapters",
  "user_profiles",
  "task_growth_versions",
  "expense_records",
  "action_preferences",
  "action_proposals",
  "weekly_task_windows",
  "weekly_publications",
  "action_evidence_links",
  "personal_schedule_versions",
  "personal_instances",
  "personal_operations",
  "personal_backfills",
  "personal_backfill_events",
  "bug_tickets",
  "bug_ticket_versions",
  "bug_ticket_attachments",
  "bug_ticket_operations",
  "calendar_reports",
  "random_event_settings",
  "random_event_records",
  "random_event_operations",
  "hidden_task_settings",
  "hidden_task_records",
  "hidden_task_operations",
  "interests_assessments",
  "interests_versions",
  "interests_operations",
  "personality_assessments",
  "personality_versions",
  "personality_operations",
  "attribute_definition_versions",
  "attribute_definition_operations",
  "observation_definition_links",
  "metric_definition_versions",
  "metric_entry_versions",
  "metric_operations",
  "research_schedule_versions",
  "research_runs",
  "research_release_records",
  "research_notifications",
  "research_versions",
  "goals",
  "tasks",
  "completions",
  "ledger",
  "observations",
  "unlocks",
  "reward_items",
  "redemptions",
  "skill_progress",
  "skill_tree_versions",
  "career_versions",
  "hidden_career_records",
  "hidden_career_versions",
  "feedback",
  "system_profiles",
  "system_messages",
  "quest_batches",
  "system_publish_jobs",
  "route_proposals",
  "interview_drafts",
  "assessment_revisions",
  "talent_growth",
  "talent_challenges",
  "talent_challenge_steps",
  "memory_items",
  "decision_cases",
  "decision_versions",
  "weakness_scans",
  "weakness_feedback",
  "weakness_proposals",
  "growth_reports",
  "tool_requests",
  "tool_events",
  "conversation_preferences",
  "conversation_archives",
  "conversation_message_meta",
];

export function createDataExport(
  db: DatabaseSync,
  { clock }: { clock: () => Date },
) {
  return {
    read(userId: string) {
      // One read snapshot across tables, while preserving any caller transaction.
      db.exec("SAVEPOINT personal_data_export");
      try {
        const user = db
          .prepare(
            "SELECT id,nickname,timezone,created_at FROM users WHERE id=?",
          )
          .get(userId) as User | undefined;
        if (!user) throw new DomainError("请重新登录", 401);
        const result = {
          format: "earth-online-export",
          version: 1,
          exportedAt: clock().toISOString(),
          user,
          tables: Object.fromEntries(
            tables.map((table) => [
              table,
              db
                .prepare(`SELECT * FROM ${table} WHERE user_id=?`)
                .all(userId) as unknown[],
            ]),
          ),
        };
        db.exec("RELEASE personal_data_export");
        return result;
      } catch (error) {
        db.exec(
          "ROLLBACK TO personal_data_export; RELEASE personal_data_export",
        );
        throw error;
      }
    },
  };
}
