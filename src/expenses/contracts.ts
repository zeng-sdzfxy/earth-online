import type { ExpenseCategoryKey } from "./categories.ts";

export interface ExpenseRecord {
  id: string;
  amountFen: number;
  description: string;
  localDate: string;
  categoryKey: ExpenseCategoryKey | null;
  classificationSource: "rule" | "manual" | "unclassified";
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCategoryTotal {
  categoryKey: ExpenseCategoryKey;
  amountFen: number;
  count: number;
}

export interface ExpenseMonth {
  month: string;
  entries: ExpenseRecord[];
  summary: {
    totalFen: number;
    unclassifiedFen: number;
    unclassifiedCount: number;
    byCategory: ExpenseCategoryTotal[];
  };
}

export interface ExpenseClassificationSuggestion {
  categoryKey: ExpenseCategoryKey;
  expectedRevision: number;
}
