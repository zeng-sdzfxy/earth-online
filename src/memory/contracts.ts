export type MemoryPurpose = "dialogue" | "assessment" | "tasks" | "weakness";
export type MemoryKind = "user_statement" | "inference" | "manual";
export interface MemoryItem {
  id: string;
  content: string;
  kind: MemoryKind;
  sensitive: boolean;
  status: "pending" | "confirmed" | "disabled" | "expired";
  purposes: MemoryPurpose[];
  source_message_id: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
  confirmed_at: string | null;
  revision: number;
}
