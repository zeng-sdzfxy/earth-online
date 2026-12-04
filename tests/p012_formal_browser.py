from pathlib import Path
from uuid import uuid4
import json

from browser_ready import wait_for_isolated_server
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:3188"
OUT = Path("artifacts/p012/formal-browser")
OUT.mkdir(parents=True, exist_ok=True)
wait_for_isolated_server(BASE)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 950},
                            reduced_motion="reduce", accept_downloads=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE, wait_until="domcontentloaded")
    assert page.request.get(BASE + "/api/life-chapters").status == 401
    assert not page.request.get(BASE + "/api/auth/status").json()["initialized"]
    page.get_by_label("宿主昵称").fill("P012 隔离宿主")
    page.get_by_label("访问密码").fill("Local-browser-test-2026")
    page.get_by_label("确认密码").fill("Local-browser-test-2026")
    page.get_by_role("button", name="启动我的成长旅程").click()
    expect(page.get_by_role("button", name="打开个人菜单")).to_be_visible()
    page.goto(BASE + "/#system")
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
    assert errors == [], errors
    result = {"status": "passed", "questions": 22, "samePng": True,
              "noDoubleReward": True, "widths": [1440, 390], "pageErrors": errors}
    (OUT / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result))
