import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore, DomainError } from "../server/store.ts";
import {
  classifyExpenseDescription,
  expenseCategories,
} from "../src/expenses/categories.ts";

function fixture() {
  let now = new Date("2026-11-09T02:00:00.000Z");
  const clock = () => new Date(now);
  const store = createStore(":memory:", clock);
  const user = store.createUser({
    nickname: "消费测试",
    password: "expense-test-password",
    timezone: "Asia/Shanghai",
    attributes: { finance: 55 },
  });
  return { store, user, setNow: (value: Date) => (now = value) };
}

test("expense categories use only clear local matches and leave ambiguous text unclassified", () => {
  assert.deepEqual(
    expenseCategories.map(({ key }) => key),
    [
      "food",
      "clothing",
      "housing",
      "transport",
      "utilities",
      "daily_goods",
      "education",
      "entertainment",
      "sports",
      "healthcare",
      "travel",
      "gifts",
      "other",
    ],
  );
  assert.equal(classifyExpenseDescription("公司食堂午餐"), "food");
  assert.equal(classifyExpenseDescription("健身房月卡"), "sports");
  assert.equal(classifyExpenseDescription("电影票和打车"), null);
  assert.equal(classifyExpenseDescription("某平台订单"), null);
});

test("expense entries are idempotent, monthly totals are exact, and game ledger stays separate", () => {
  const f = fixture();
  try {
    const firstInput = {
      requestKey: randomUUID(),
      amountFen: 1280,
      description: "公司食堂午餐",
      localDate: "2026-11-09",
    };
    const first = f.store.expenses.create(f.user.id, firstInput);
    assert.equal(first.amountFen, 1280);
    assert.equal(first.categoryKey, "food");
    assert.equal(first.classificationSource, "rule");
    assert.deepEqual(f.store.expenses.create(f.user.id, firstInput), first);
    assert.throws(
      () =>
        f.store.expenses.create(f.user.id, {
          ...firstInput,
          amountFen: 1290,
        }),
      (error: unknown) => error instanceof DomainError && error.status === 409,
    );

    const unknown = f.store.expenses.create(f.user.id, {
      requestKey: randomUUID(),
      amountFen: 250,
      description: "某平台订单",
      localDate: "2026-11-08",
    });
    assert.equal(unknown.categoryKey, null);
    assert.equal(unknown.classificationSource, "unclassified");

    const month = f.store.expenses.read(f.user.id, "2026-11");
    assert.equal(month.summary.totalFen, 1530);
    assert.equal(month.summary.unclassifiedFen, 250);
    assert.deepEqual(month.summary.byCategory, [
      { categoryKey: "food", amountFen: 1280, count: 1 },
    ]);
    const exported = f.store.exportData(f.user.id).tables;
    assert.equal(exported.expense_records.length, 2);
    assert.deepEqual(exported.ledger, []);
    assert.deepEqual(
      exported.observations.map((row) => {
        const observation = row as { attribute: string; score: number };
        return [observation.attribute, observation.score];
      }),
      [["finance", 55]],
    );
  } finally {
    f.store.close();
  }
});

test("expense edits recategorize changed descriptions, reject stale or foreign edits, and delete explicitly", () => {
  const f = fixture();
  try {
    const item = f.store.expenses.create(f.user.id, {
      requestKey: randomUUID(),
      amountFen: 1000,
      description: "某平台订单",
      localDate: "2026-11-09",
    });
    const edited = f.store.expenses.update(f.user.id, item.id, {
      expectedRevision: 1,
      description: "编程课程学费",
    });
    assert.equal(edited.revision, 2);
    assert.equal(edited.categoryKey, "education");
    assert.equal(edited.classificationSource, "rule");

    const manual = f.store.expenses.update(f.user.id, item.id, {
      expectedRevision: 2,
      categoryKey: "entertainment",
    });
    assert.equal(manual.categoryKey, "entertainment");
    assert.equal(manual.classificationSource, "manual");
    assert.throws(
      () =>
        f.store.expenses.update(f.user.id, item.id, {
          expectedRevision: 2,
          amountFen: 1200,
        }),
      (error: unknown) => error instanceof DomainError && error.status === 409,
    );
    assert.throws(
      () =>
        f.store.expenses.update("foreign-user", item.id, {
          expectedRevision: 3,
          amountFen: 1200,
        }),
      (error: unknown) => error instanceof DomainError && error.status === 401,
    );
    assert.deepEqual(f.store.expenses.delete(f.user.id, item.id, 3), {
      ok: true,
    });
    assert.equal(f.store.expenses.read(f.user.id, "2026-11").entries.length, 0);
  } finally {
    f.store.close();
  }
});

test("AI classification requires per-entry consent, sends only description, and never saves an unconfirmed suggestion", async () => {
  const f = fixture();
  try {
    const item = f.store.expenses.create(f.user.id, {
      requestKey: randomUUID(),
      amountFen: 9999,
      description: "一家新开的店",
      localDate: "2026-11-09",
    });
    let calls = 0;
    let captured: unknown;
    const provider = {
      status: () => ({
        configured: true,
        region: "beijing",
        model: "test",
        source: "test",
      }),
      json: async (_instruction: string, context: unknown) => {
        calls++;
        captured = context;
        return { categoryKey: "education" };
      },
      chat: async () => "",
    };
    await assert.rejects(
      f.store.expenses.classify(
        f.user.id,
        item.id,
        { consent: false, expectedRevision: 1 },
        provider,
      ),
      /确认/,
    );
    assert.equal(calls, 0);

    const suggestion = await f.store.expenses.classify(
      f.user.id,
      item.id,
      { consent: true, expectedRevision: 1 },
      provider,
    );
    assert.equal(calls, 1);
    assert.deepEqual(captured, { description: "一家新开的店" });
    assert.equal(suggestion.categoryKey, "education");
    assert.equal(suggestion.expectedRevision, 1);
    assert.equal(
      f.store.expenses.read(f.user.id, "2026-11").entries[0].categoryKey,
      null,
    );

    const accepted = f.store.expenses.update(f.user.id, item.id, {
      expectedRevision: suggestion.expectedRevision,
      categoryKey: suggestion.categoryKey,
    });
    assert.equal(accepted.categoryKey, "education");
    assert.equal(accepted.classificationSource, "manual");
  } finally {
    f.store.close();
  }
});

test("invalid model categories and provider failures leave the expense unchanged", async () => {
  const f = fixture();
  try {
    const item = f.store.expenses.create(f.user.id, {
      requestKey: randomUUID(),
      amountFen: 900,
      description: "一家新店",
      localDate: "2026-11-09",
    });
    const provider = {
      status: () => ({
        configured: true,
        region: "beijing",
        model: "test",
        source: "test",
      }),
      json: async () => ({ categoryKey: "invented" }),
      chat: async () => "",
    };
    await assert.rejects(
      f.store.expenses.classify(
        f.user.id,
        item.id,
        { consent: true, expectedRevision: 1 },
        provider,
      ),
    );
    const failedProvider = {
      ...provider,
      json: async () => {
        throw new Error("model unavailable");
      },
    };
    await assert.rejects(
      f.store.expenses.classify(
        f.user.id,
        item.id,
        { consent: true, expectedRevision: 1 },
        failedProvider,
      ),
      /AI 分类失败/,
    );
    const after = f.store.expenses.read(f.user.id, "2026-11").entries[0];
    assert.equal(after.categoryKey, null);
    assert.equal(after.revision, 1);
  } finally {
    f.store.close();
  }
});

test("expense inputs reject invalid money, calendar dates, and category keys", () => {
  const f = fixture();
  try {
    for (const input of [
      { amountFen: 0, description: "午餐", localDate: "2026-11-09" },
      { amountFen: -1, description: "午餐", localDate: "2026-11-09" },
      { amountFen: 100.5, description: "午餐", localDate: "2026-11-09" },
      { amountFen: 100, description: "午餐", localDate: "2026-02-30" },
      {
        amountFen: 100,
        description: "午餐",
        localDate: "2026-11-09",
        categoryKey: "not-real",
      },
    ]) {
      assert.throws(() =>
        f.store.expenses.create(f.user.id, {
          requestKey: randomUUID(),
          ...input,
        }),
      );
    }
    assert.throws(() => f.store.expenses.read(f.user.id, "2026-13"));
  } finally {
    f.store.close();
  }
});
