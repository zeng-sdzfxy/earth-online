import type { Skill } from "../shared.ts";
export type HiddenBindings = Record<string, Record<string, string | null>>;
export interface HiddenRequirement {
  key: string;
  name: string;
  targetLevel: number;
  skillKey: string | null;
  skillName: string | null;
  actualLevel: number | null;
  met: boolean;
}
export interface HiddenEvidence {
  careerKey: string;
  name: string;
  ruleVersion: number;
  skillTreeRevision: number;
  requirements: HiddenRequirement[];
  source: "skill_self_report";
}
export interface HiddenDiscovery {
  discoveredAt: string;
  evidence: HiddenEvidence;
}
export interface HiddenState {
  revision: number;
  bindings: HiddenBindings;
  rejectedKeys: string[];
  activeKey: string | null;
  notice: string;
  skills: Skill[];
  items: {
    key: string;
    name: string;
    description: string;
    ruleVersion: number;
    requirements: HiddenRequirement[];
    eligible: boolean;
    discovery: HiddenDiscovery | null;
    rejected: boolean;
    active: boolean;
  }[];
}
export interface HiddenHistory {
  versions: {
    revision: number;
    operation: "check" | "preferences";
    createdAt: string;
    activeKey: string | null;
    rejectedKeys: string[];
    bindings: HiddenBindings;
    discoveredKeys: string[];
  }[];
  discoveries: (HiddenDiscovery & { careerKey: string; ruleVersion: number })[];
}
