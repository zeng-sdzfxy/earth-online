from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright, expect

BASE = f"http://127.0.0.1:{os.environ.get('EXPENSES_PREVIEW_PORT', '3190')}"
OUT = Path("artifacts/expenses-browser")
OUT.mkdir(parents=True, exist_ok=True)
checks = []
errors = []
console_errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1050})
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
    page.goto(BASE + "/#expenses")
    page.wait_for_load_state("networkidle")
    page.get_by_label("访问密码", exact=True).fill("Expenses-preview-2026")
    page.get_by_role("button", name="进入个人面板", exact=True).click()
    expect(page.get_by_role("heading", name="记账", exact=True)).to_be_visible()
    expect(page.get_by_label("查看月份")).to_have_value("2026-11")
    today = page.evaluate(
        """() => {
          const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Shanghai",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).formatToParts(new Date());
          const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
          return `${values.year}-${values.month}-${values.day}`;
        }"""
    )
    expect(page.get_by_label("支出日期", exact=True)).to_have_value(today)
    expect(page.locator(".expense-receipt-total").get_by_text("¥36.80", exact=True)).to_be_visible()
    expect(page.get_by_text("餐饮", exact=True).first).to_be_visible()
    expect(page.get_by_text("未分类", exact=True).first).to_be_visible()
    checks.append("monthly-CNY-receipt-total-category-summary-and-local-date")

    page.get_by_label("金额（人民币）", exact=True).fill("13.20")
    page.get_by_label("消费描述", exact=True).fill("公司食堂早餐")
    page.get_by_label("支出日期", exact=True).fill("2026-11-09")
    page.get_by_role("button", name="保存支出", exact=True).click()
    expect(page.locator(".expense-receipt-total").get_by_text("¥50.00", exact=True)).to_be_visible()
    fresh = page.locator(".expense-entry").filter(has_text="公司食堂早餐")
    expect(fresh).to_contain_text("餐饮")
    checks.append("create-expense-and-clear-rule-classification")

    fresh.get_by_role("button", name="编辑", exact=True).click()
    page.get_by_label("金额（人民币）", exact=True).fill("10.99")
    page.get_by_label("消费描述", exact=True).fill("编程课程教材")
    page.get_by_role("button", name="保存修改", exact=True).click()
    edited = page.locator(".expense-entry").filter(has_text="编程课程教材")
    expect(edited).to_contain_text("学习教育")
    expect(page.locator(".expense-receipt-total").get_by_text("¥47.79", exact=True)).to_be_visible()
    checks.append("edit-expense-reclassifies-description-and-recalculates-total")

    edited.get_by_role("button", name="编辑", exact=True).click()
    page.get_by_label("类别", exact=True).select_option("healthcare")
    page.get_by_role("button", name="保存修改", exact=True).click()
    corrected = page.locator(".expense-entry").filter(has_text="编程课程教材")
    expect(corrected).to_contain_text("医疗健康")
    checks.append("manual-category-correction")

    unknown = page.locator(".expense-entry").filter(has_text="街角新开的店")
    unknown.get_by_role("button", name="AI 补分类", exact=True).click()
    disclosure = page.get_by_role("alertdialog")
    expect(disclosure).to_contain_text("不会发送金额、日期或其他消费记录")
    disclosure.get_by_role("button", name="暂不调用", exact=True).click()
    expect(unknown).to_contain_text("未分类")
    unknown.get_by_role("button", name="AI 补分类", exact=True).click()
    disclosure = page.get_by_role("alertdialog")
    disclosure.get_by_role("button", name="确认发送描述", exact=True).click()
    suggestion = page.locator(".expense-entry").filter(has_text="街角新开的店")
    expect(suggestion).to_contain_text("AI 建议：学习教育")
    expect(suggestion).to_contain_text("未分类")
    suggestion.get_by_role("button", name="确认类别", exact=True).click()
    expect(suggestion).to_contain_text("学习教育")
    checks.append("per-entry-AI-consent-suggest-then-explicitly-accept")

    suggestion.get_by_role("button", name="删除", exact=True).click()
    confirmation = page.get_by_role("alertdialog")
    confirmation.get_by_role("button", name="删除记录", exact=True).click()
    expect(page.get_by_text("街角新开的店", exact=True)).to_have_count(0)
    expect(page.locator(".expense-receipt-total").get_by_text("¥23.79", exact=True)).to_be_visible()
    checks.append("delete-confirmation-and-monthly-total-recalculation")

    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_label("金额（人民币）", exact=True).fill("4.00")
    page.get_by_label("消费描述", exact=True).fill("地铁出行")
    page.get_by_label("支出日期", exact=True).fill(today)
    page.get_by_role("button", name="保存支出", exact=True).click()
    expect(page.locator(".expense-receipt-total").get_by_text("¥27.79", exact=True)).to_be_visible()
    expect(page.locator(".expense-entry").filter(has_text="地铁出行")).to_contain_text("交通出行")
    checks.append("mobile-entry-and-local-category-classification")
    page.screenshot(path=str(OUT / "mobile-expenses.png"), full_page=True)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width": 1440, "height": 1050})
    page.screenshot(path=str(OUT / "desktop-expenses.png"), full_page=True)
    checks.append("mobile-390px-layout-no-horizontal-overflow")
    assert not errors, errors
    assert not console_errors, console_errors
    (OUT / "result.json").write_text(
        json.dumps({"checks": checks, "pageErrors": errors, "consoleErrors": console_errors}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    browser.close()

print(json.dumps({"checks": len(checks), "pageErrors": errors, "consoleErrors": console_errors}, ensure_ascii=False))
