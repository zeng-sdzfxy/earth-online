export interface MetricInput {
  key: string;
  parent: "fitness" | "professional";
  name: string;
  unit: string;
  method: string;
  description: string;
  min: number | null;
  max: number | null;
  active: boolean;
}
export interface MetricDefinition extends MetricInput {
  version: number;
  createdAt: string;
}
export interface MetricEntry {
  id: string;
  revision: number;
  metricKey: string;
  definitionVersion: number;
  observedOn: string;
  value: number | null;
  note: string;
  source: "manual";
  createdAt: string;
  definition: MetricDefinition;
}
export interface MetricItem extends MetricDefinition {
  latest: MetricEntry | null;
  totalRecords: number;
}
export interface MetricState {
  revision: number;
  definitions: MetricItem[];
  templates: { key: string; definition: Omit<MetricInput, "key"> }[];
  timezone: string;
}
export interface MetricHistory {
  definition: MetricDefinition;
  definitions: MetricDefinition[];
  entries: (MetricEntry & { comparable: boolean; versions: MetricEntry[] })[];
}
export interface EntryInput {
  id: string;
  metricKey: string;
  definitionVersion: number;
  observedOn: string;
  value: number | null;
  note: string;
}
export type MetricOperation =
  | { kind: "definition"; definition: MetricInput }
  | { kind: "entry"; entry: EntryInput };
