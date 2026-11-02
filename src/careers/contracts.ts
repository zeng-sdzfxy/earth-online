import type { Skill } from "../shared.ts";
export interface CareerRequirement {
  key: string;
  name: string;
  level: number;
  skillKey: string | null;
}
export interface CareerDefinition {
  key: string;
  origin: "template" | "custom";
  templateVersion: 1;
  name: string;
  description: string;
  conditions: string;
  explorations: string[];
  requirements: CareerRequirement[];
}
export interface CareersState {
  revision: number;
  activeKeys: string[];
  notice: string;
  skills: Skill[];
  routes: {
    definition: CareerDefinition;
    active: boolean;
    metCount: number;
    requirements: (CareerRequirement & {
      skillName: string | null;
      actualLevel: number | null;
      met: boolean;
    })[];
  }[];
}
export interface CareerVersion {
  revision: number;
  createdAt: string;
  routes: CareerDefinition[];
  activeKeys: string[];
}
