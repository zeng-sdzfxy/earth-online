from pathlib import Path
from uuid import uuid4
import json

from browser_ready import wait_for_isolated_server
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:3188"
OUT = Path("artifacts/p012/formal-ui-browser")
OUT.mkdir(parents=True, exist_ok=True)
wait_for_isolated_server(BASE)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 950},
                            reduced_motion="reduce", accept_downloads=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE, wait_until="domcontentloaded")
    expect(page.locator(".auth-motion-surface .home-cinematic")).to_have_attribute("data-motion", "reduced")
    assert page.request.get(BASE + "/api/life-chapters").status == 401
    assert not page.request.get(BASE + "/api/auth/status").json()["initialized"]
    page.get_by_label("宿主昵称").fill("P012 隔离宿主")
    page.get_by_label("访问密码").fill("Local-browser-test-2026")
    page.get_by_label("确认密码").fill("Local-browser-test-2026")
    page.get_by_role("button", name="启动我的成长旅程").click()
    expect(page.get_by_role("button", name="打开个人菜单")).to_be_visible()
    page.goto(BASE + "/#system")
    expect(page.get_by_role("heading", name="系统通讯", exact=True)).to_be_visible()
    page.get_by_role("textbox", name="发送给系统的消息").fill("请帮我整理一下学习想法")
    page.get_by_role("button", name="向系统发送消息").click()
    expect(page.get_by_role("region", name="聊天记录")).to_contain_text("系统已收到")
    page.get_by_role("button", name="新建对话", exact=True).click()
    expect(page.get_by_role("region", name="聊天记录")).not_to_contain_text("请帮我整理一下学习想法")
    page.get_by_role("button", name="历史对话 1", exact=False).click()
    expect(page.get_by_role("region", name="聊天记录")).to_contain_text("请帮我整理一下学习想法")
    page.reload()
    expect(page.get_by_role("button", name="历史对话 1", exact=False)).to_be_visible()
    page.get_by_label("你当前的背景").fill("正在整理实验资料")
    page.get_by_label("你希望靠近的方向").fill("整理数据并写成报告")
    page.get_by_role("button", name="保存并继续问答").click()
    for stage, count in enumerate((6, 6, 10)):
        choices = page.locator(".mixed-question-list select")
        expect(choices).to_have_count(count)
        expect(page.locator(".mixed-question-list textarea")).to_have_count(0)
        for choice in choices.all():
            choice.select_option("2")
        if stage < 2:
            page.get_by_role("button", name="保存并继续问答").click()
            expect(page.get_by_text(f"{stage + 3} / 4", exact=False)).to_be_visible()
            if stage == 0:
                page.reload()
                expect(page.get_by_label("professional_habit", exact=True)).to_be_visible()
        else:
            page.get_by_role("button", name="提交问答，开始系统分析").click()
    expect(page.get_by_role("heading", name="进入天赋觉醒阶段")).to_be_visible(timeout=15000)
    profile = page.request.get(BASE + "/api/system/state").json()["profile"]
    assert profile["answers"]["questionnaireVersion"] == 3
    assert len(profile["answers"]["choices"]) == 22
    assert len(profile["initialAbilities"]) == 11

    page.goto(BASE + "/#goals")
    page.get_by_role("button", name="创建宿主主线", exact=True).click()
    page.get_by_label("主线目标", exact=True).fill("整理实验数据")
    page.get_by_label("第 1 项任务", exact=True).fill("梳理文献")
    page.get_by_label("第 2 项任务", exact=True).fill("绘制数据图")
    expect(page.get_by_role("list", name="章节预览")).to_contain_text("数据成图")
    page.get_by_role("button", name="生成主线", exact=True).click()
    expect(page.get_by_role("heading", name="整理实验数据", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="领取章节结算", exact=True)).to_have_count(0)
    page.get_by_role("button", name="登记行动并申请奖励").click()
    expect(page.get_by_role("heading", name="任务委托台", exact=True)).to_be_visible()
    expect(page.get_by_label("自主行动名称", exact=True)).to_have_value("梳理文献")
    before = page.request.get(BASE + "/api/dashboard").json()
    response = page.request.post(BASE + "/api/actions/generate", data={
        "kind": "action", "requestKey": str(uuid4()), "title": "梳理文献",
        "day": before["today"], "minutes": 30, "result": "核对两份文献并整理研究方法",
        "attribute": "learning", "distinct": True,
    })
    assert response.ok and response.json()["status"] == "pending", response.text()
    assert not page.request.get(BASE + "/api/life-chapters").json()["eligible"]
    assert page.request.post(BASE + f"/api/actions/{response.json()['id']}/decide",
                             data={"accept": True}).ok
    paid = page.request.get(BASE + "/api/dashboard").json()["stats"]
    assert paid["exp"] > before["stats"]["exp"]
    page.reload()
    page.get_by_role("button", name="已完成", exact=False).first.click()
    expect(page.locator(".commission-queue")).to_contain_text("梳理文献")

    page.goto(BASE + "/#goals")
    evidence = page.request.get(BASE + "/api/life-chapters").json()["eligible"][0]
    page.get_by_label("选择本章已到账行动").select_option(evidence["id"])
    page.get_by_role("button", name="领取章节结算", exact=True).click()
    report = page.get_by_role("dialog", name="通关报告")
    expect(report).to_contain_text("数据成图")
    expect(report).to_contain_text("梳理文献")
    assert report.bounding_box()["width"] >= 800
    with page.expect_download() as downloaded:
        report.get_by_role("button", name="下载通关海报").click()
    png = Path(downloaded.value.path()).read_bytes()
    assert png.startswith(b"\x89PNG")
    report.get_by_role("button", name="进入下一章").click()
    page.reload()
    page.get_by_role("button", name="查看通关报告", exact=True).click()
    with page.expect_download() as reopened:
        report.get_by_role("button", name="下载通关海报").click()
    assert Path(reopened.value.path()).read_bytes() == png
    assert page.request.get(BASE + "/api/dashboard").json()["stats"] == paid
    page.screenshot(path=OUT / "settlement-desktop.png")
    report.get_by_role("button", name="稍后继续").click()
    expect(page.get_by_role("heading", name="章节回忆", exact=True)).to_be_visible()
    page.get_by_role("button", name="整理实验数据 文献梳理 查看回忆", exact=False).click()
    expect(report).to_contain_text("数据成图")
    report.get_by_role("button", name="稍后继续").click()
    page.goto(BASE + "/#dashboard")
    expect(page.locator(".current-life-chapter")).to_contain_text("数据成图")
    expect(page.locator('[data-motion="reduced"]')).to_have_count(1)
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(BASE + "/#profile")
    expect(page.get_by_role("heading", name="个人能力")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=OUT / "profile-mobile.png", full_page=True)
    page.get_by_text("异能图鉴与试炼场", exact=False).click()
    page.get_by_role("button", name="生息回流", exact=True).click()
    trial = page.get_by_role("dialog", name="试炼场")
    trial.get_by_role("button", name="施展异能", exact=True).click()
    expect(trial.get_by_text("试招完成", exact=True)).to_be_visible()
    trial.get_by_role("button", name="关闭试炼场").click()
    page.goto(BASE + "/#dialogue")
    expect(page.get_by_role("heading", name="系统通讯", exact=True)).to_be_visible()
    page.get_by_role("button", name="会话记录", exact=True).click()
    page.get_by_role("button", name="历史对话 1", exact=False).click()
    expect(page.get_by_role("region", name="聊天记录")).to_contain_text("请帮我整理一下学习想法")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=OUT / "dialogue-mobile.png", full_page=True)
    page.goto(BASE + "/#expenses")
    expect(page.get_by_role("heading", name="支出去向", exact=True)).to_be_visible()
    page.get_by_role("textbox", name="金额（人民币）").fill("12.50")
    page.get_by_label("消费描述", exact=True).fill("测试地铁")
    page.get_by_role("button", name="保存支出", exact=True).click()
    expect(page.get_by_role("region", name="支出明细")).to_contain_text("测试地铁")
    expect(page.get_by_role("group", name="筛选支出类别")).to_contain_text("12.50")
    page.set_viewport_size({"width": 1440, "height": 950})
    page.goto(BASE + "/#tasks")
    page.get_by_role("tab", name="个人安排", exact=True).click()
    page.get_by_role("textbox", name="行动名称", exact=True).fill("写一页复盘")
    page.get_by_label("任务类型", exact=True).select_option("side")
    page.get_by_role("button", name="保存新安排", exact=True).click()
    page.get_by_role("tab", name="委托台", exact=True).click()
    expect(page.locator(".commission-priority")).to_contain_text("写一页复盘")
    page.screenshot(path=OUT / "commission-desktop.png", full_page=True)
    page.locator(".commission-priority").get_by_role("button", name="标记完成").click()
    page.get_by_role("button", name="已完成", exact=False).first.click()
    expect(page.locator(".commission-queue")).to_contain_text("写一页复盘")
    page.get_by_role("button", name="撤销：写一页复盘", exact=True).click()
    expect(page.locator(".commission-queue")).not_to_contain_text("写一页复盘")

    dashboard = page.request.get(BASE + "/api/dashboard").json()
    dashboard["features"]["rewards"]["unlocked"] = True
    dashboard["rewards"] = page.request.get(BASE + "/api/export").json()["tables"]["reward_items"]
    page.route("**/api/dashboard", lambda route: route.fulfill(json=dashboard))
    page.goto(BASE + "/#rewards")
    page.reload()
    expect(page.get_by_role("heading", name="奖励商店", exact=True)).to_be_visible()
    expect(page.locator(".exchange-balance")).to_contain_text(str(dashboard["stats"]["coins"]))
    expect(page.locator(".exchange-item")).to_have_count(len(dashboard["rewards"]))
    page.screenshot(path=OUT / "exchange-desktop.png", full_page=True)
    page.unroute("**/api/dashboard")
    assert errors == [], errors
    result = {"status": "passed", "questions": 22, "samePng": True, "dialogueArchive": True,
              "commissionCompleteUndo": True, "realExpenseEntry": True, "shopVisualFixture": True,
              "noDoubleReward": True, "widths": [1440, 390], "pageErrors": errors}
    (OUT / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result))
