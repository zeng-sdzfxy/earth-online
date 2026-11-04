export const bugStatusLabels = {
  open: "待排查",
  investigating: "排查中",
  verifying: "待本人验证",
  closed: "本人已关闭",
} as const;
export type BugStatus = keyof typeof bugStatusLabels;
export interface BugFields {
  title: string;
  steps: string;
  expected: string;
  actual: string;
  appVersion: string;
  environment: string;
  redactedLog: string;
}
export interface BugAttachmentInput {
  name: string;
  mediaType: "image/png" | "text/plain";
  base64: string;
}
export interface BugAttachment {
  id: string;
  name: string;
  mediaType: "image/png" | "text/plain";
  byteLength: number;
  sha256: string;
}
export interface BugVersion {
  revision: number;
  fields: BugFields;
  status: BugStatus;
  note: string;
  kind: "create" | "revise" | "status";
  createdAt: string;
  schemaVersion: number;
  consent: { body: true; media: boolean } | null;
}
export interface BugTicket {
  id: string;
  revision: number;
  status: BugStatus;
  fields: BugFields;
  createdAt: string;
  attachments: BugAttachment[];
  versions: BugVersion[];
}
export interface BugTicketList {
  tickets: {
    id: string;
    revision: number;
    title: string;
    status: BugStatus;
    createdAt: string;
    updatedAt: string;
  }[];
  limits: {
    maxTickets: 50;
    maxVersions: 20;
    maxFileBytes: 262144;
    maxTotalBytes: 524288;
    maxOwnerBytes: 8388608;
  };
  suggestedVersion: string;
}
