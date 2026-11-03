export type PersonalityAnswers = Record<string, number | null>;
export type PersonalityStatus =
  "draft" | "confirmed" | "superseded" | "withdrawn" | "deleted";
export interface PersonalityQuestion {
  id: string;
  dimension: string;
  text: string;
  left: string;
  right: string;
}
export interface PersonalityDimension {
  key: string;
  title: string;
  known: number;
  unknown: number;
  missing: number;
  mean: number | null;
  varied: boolean;
  description: string;
  basis: { questionId: string; text: string; value: number; label: string }[];
}
export interface PersonalityResult {
  questionnaireVersion: 1;
  methodVersion: "reflection_v1";
  source: string;
  limitations: string;
  dimensions: PersonalityDimension[];
}
export interface PersonalityRecord {
  id: string;
  status: PersonalityStatus;
  questionnaireVersion: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}
export interface PersonalityState {
  revision: number;
  currentId: string | null;
  records: PersonalityRecord[];
  questionnaire: {
    version: 1;
    title: string;
    instruction: string;
    source: string;
    questions: PersonalityQuestion[];
  };
}
export interface PersonalityDetail {
  record: PersonalityRecord;
  versions: {
    version: number;
    answers: PersonalityAnswers;
    result: PersonalityResult;
    questionnaire: PersonalityState["questionnaire"];
    createdAt: string;
  }[];
}
export type PersonalityOperation =
  | {
      kind: "save";
      id: string;
      consent: true;
      questionnaireVersion: 1;
      answers: PersonalityAnswers;
    }
  | { kind: "confirm" | "withdraw"; id: string }
  | { kind: "delete"; id: string; confirmed: true };
