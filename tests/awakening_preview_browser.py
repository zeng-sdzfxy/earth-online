from pathlib import Path
from hashlib import sha256
import os
import re

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
CAPTURES = ROOT / "artifacts" / "p012" / "browser"
URL = os.environ.get("AWAKENING_PREVIEW_URL", "http://127.0.0.1:3197/")


def verify(browser, width, height, reduced_motion):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        reduced_motion=reduced_motion,
        accept_downloads=True,
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    page.wait_for_load_state("networkidle")
    page.screenshot(path=CAPTURES / f"login-{width}.png")
    page.get_by_role("button", name="接入演示系统").click()
    page.get_by_role("button", name="呼出系统").click()
    expect(page.get_by_role("dialog", name="系统面板")).to_be_visible()
    page.screenshot(path=CAPTURES / f"system-panel-{width}.png", animations="disabled")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog", name="系统面板")).to_have_count(0)
    expect(page.get_by_role("button", name="呼出系统")).to_be_focused()
    expect(page.get_by_role("heading", name="雨夜初临")).to_be_visible()
    page.screenshot(path=CAPTURES / f"home-{width}.png", full_page=True)

    page.get_by_role("button", name="切换任务状态").first.click()
    expect(page.get_by_role("status")).to_contain_text("任务完成")
    expect(page.get_by_role("status")).to_contain_text("系统币")
    expect(page.get_by_role("status")).to_contain_text("佩戴位")
    page.screenshot(path=CAPTURES / f"reward-upgrade-{width}.png", animations="disabled")
    page.get_by_role("button", name="切换任务状态").first.click()
    expect(page.get_by_role("status")).to_contain_text("已撤销")
    page.get_by_role("button", name="切换任务状态").first.click()
    page.get_by_role("button", name="开启异能觉醒").click()
    page.get_by_role("button", name="血液操控 · S").click()
    expect(page.get_by_role("checkbox", name="启用觉醒音效")).not_to_be_checked()
    page.get_by_role("button", name="开始觉醒").click()
    if reduced_motion != "reduce":
        expect(page.get_by_role("button", name="跳过演出")).to_be_visible()
        page.screenshot(path=CAPTURES / f"scan-{width}.png")
    expect(page.get_by_role("heading", name="绯线")).to_be_visible(timeout=9000)
    expect(page.locator(".cinematic-result")).to_be_visible()
    expect(page.get_by_role("dialog").get_by_text("共鸣者", exact=True)).to_be_visible()
    page.screenshot(path=CAPTURES / f"awakening-{width}.png", animations="disabled")
    page.get_by_role("button", name="进入试炼场").click()
    page.get_by_role("button", name="施展异能").click()
    expect(page.get_by_text("试招完成")).to_be_visible()
    page.get_by_role("button", name="关闭试炼场").click()

    page.get_by_role("button", name="查看章节").click()
    expect(page.get_by_role("heading", name="章节选集")).to_be_visible()
    expect(page.get_by_text("待解锁", exact=True).first).to_be_visible()
    page.screenshot(path=CAPTURES / f"chapter-wall-{width}.png", full_page=True, animations="disabled")
    page.get_by_role("button", name="完成当前章").click()
    expect(page.get_by_role("dialog")).to_contain_text("章节通关")
    expect(page.get_by_role("dialog").get_by_text("续章者", exact=True)).to_be_visible()
    page.wait_for_function("""() => {
      const art = document.querySelector('.report-image');
      return art && art.complete && art.naturalWidth > 0;
    }""")
    page.screenshot(path=CAPTURES / f"clear-{width}.png")
    with page.expect_download() as result:
        page.get_by_role("button", name="下载通关海报").click()
    download = result.value
    assert download.suggested_filename.endswith(".png")
    assert Path(download.path()).read_bytes().startswith(b"\x89PNG\r\n\x1a\n")
    page.get_by_role("button", name="进入下一章").click()
    expect(page.get_by_role("heading", name="任务委托台")).to_be_visible()
    page.reload()
    expect(page.get_by_role("navigation", name="主要导航")).to_be_visible()
    page.get_by_role("button", name="主线", exact=True).click()
    page.get_by_role("button", name="查看原报告").first.click()
    expect(page.get_by_role("dialog")).to_contain_text("章节通关")
    expect(page.locator(".chapter-title-award")).to_have_count(0)
    page.get_by_role("button", name="关闭通关报告").click()
    page.get_by_role("button", name="档案").click()
    expect(page.get_by_text("已佩戴 0 / 2")).to_be_visible()
    page.get_by_role("button", name="佩戴夜航者", exact=True).click()
    expect(page.locator(".equipped-title")).to_have_text("夜航者")
    page.get_by_role("button", name="召唤与契约", exact=True).click()
    expect(page.get_by_role("button", name="星隼契约")).to_be_visible()
    page.get_by_role("button", name="系统", exact=True).click()
    page.get_by_role("button", name="发现一条新线索").click()
    page.get_by_role("button", name="接取支线").click()
    expect(page.get_by_text("追踪未标记的讯号")).to_be_visible()
    page.get_by_role("article").filter(has_text="追踪未标记的讯号").get_by_role("button", name="切换任务状态").click()
    expect(page.get_by_role("status")).to_contain_text("信号碎片")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert errors == [], errors
    page.close()


def verify_visual_shortcuts(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    page.goto(URL)
    page.get_by_role("button", name="接入演示系统").click()
    page.get_by_role("button", name="画面直达").click()
    page.get_by_role("button", name="预览试炼场").click()
    expect(page.get_by_role("heading", name="绯线", exact=True)).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.screenshot(path=CAPTURES / f"visual-trial-{width}.png")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="画面直达").click()
    page.get_by_role("dialog", name="画面直达").get_by_role("button", name="预览章节结算").click()
    expect(page.get_by_role("dialog")).to_contain_text("章节通关")
    page.wait_for_load_state("networkidle")
    page.screenshot(path=CAPTURES / f"visual-clear-{width}.png")
    page.keyboard.press("Escape")
    page.get_by_role("button", name="画面直达").click()
    page.get_by_role("button", name="预览个人档案").click()
    expect(page.get_by_role("heading", name="城市巡查", exact=True)).to_be_visible()
    expect(page.get_by_text("完成章节或模块后，结算报告会保存在这里。")).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.screenshot(path=CAPTURES / f"visual-archive-{width}.png", full_page=True)
    page.get_by_role("button", name="画面直达").click()
    page.get_by_role("dialog", name="画面直达").get_by_role("button", name="预览章节选集").click()
    expect(page.locator(".chapter-wall-sample")).to_have_count(3)
    expect(page.locator('.chapter-wall-sample[data-state="cleared"]')).to_be_visible()
    page.screenshot(path=CAPTURES / f"chapter-cover-states-{width}.png", full_page=True, animations="disabled")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.close()


def verify_layout_and_presets(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    page.goto(URL)
    page.get_by_role("button", name="接入演示系统").click()
    for view in ["任务", "主线", "对话", "档案", "系统"]:
        page.get_by_role("button", name=view, exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), view
    for variant, name in [("治疗 · C", "生息回流"), ("强攻 · B", "裂空击"), ("召唤与契约 · A", "星隼契约"), ("未觉醒", "天赋尚未觉醒")]:
        page.get_by_role("button", name="开启异能觉醒").click()
        page.get_by_role("button", name=variant, exact=True).click()
        page.get_by_role("button", name="开始觉醒", exact=True).click()
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.get_by_role("dialog")).to_have_count(0)
    page.close()


def verify_work_pages(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    page.get_by_role("button", name="接入演示系统").click()
    page.get_by_role("button", name="画面直达").click()
    page.get_by_role("dialog", name="画面直达").get_by_role("button", name="预览任务委托台").click()
    expect(page.get_by_role("heading", name="任务委托台")).to_be_visible()
    expect(page.get_by_text("完成可交付原型", exact=True).first).to_be_visible()
    page.wait_for_load_state("networkidle")
    page.screenshot(path=CAPTURES / f"commission-{width}.png", full_page=True)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    chosen = page.get_by_role("article").filter(has_text="完成可交付原型")
    chosen.get_by_role("button", name="切换任务状态").click()
    page.get_by_role("button", name=re.compile(r"^已完成")).click()
    expect(chosen.get_by_role("button", name="切换任务状态")).to_have_attribute("aria-pressed", "true")
    chosen.get_by_role("button", name="切换任务状态").click()
    expect(chosen).to_have_count(0)
    page.get_by_role("button", name="画面直达").click()
    page.get_by_role("dialog", name="画面直达").get_by_role("button", name="预览系统通讯").click()
    expect(page.get_by_role("heading", name="系统通讯")).to_be_visible()
    expect(page.locator(".reward-receipt")).to_have_count(0)
    page.wait_for_load_state("networkidle")
    page.screenshot(path=CAPTURES / f"communications-{width}.png", full_page=True)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if width <= 390:
        composer = page.get_by_role("button", name="发送", exact=True).bounding_box()
        navigation = page.get_by_role("navigation", name="主要导航").bounding_box()
        assert composer["y"] + composer["height"] <= navigation["y"]
    else:
        composer = page.get_by_role("button", name="发送", exact=True).bounding_box()
        assert composer["y"] + composer["height"] <= height
    page.get_by_role("textbox", name="消息").fill("查看本周行动")
    page.get_by_role("button", name="发送", exact=True).click()
    expect(page.get_by_text("查看本周行动", exact=True)).to_be_visible()
    history = page.get_by_role("button", name="会话记录", exact=True)
    if history.is_visible():
        history.click()
    page.get_by_role("button", name=re.compile("觉醒记录")).click()
    expect(page.get_by_text("异能觉醒", exact=True).first).to_be_visible()
    assert errors == [], errors
    page.close()


def verify_tools_pages(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    page.get_by_role("button", name="接入演示系统").click()
    page.get_by_role("button", name="呼出系统").click()
    page.get_by_role("dialog", name="系统面板").get_by_role("button", name="全部功能").click()
    tools = page.get_by_role("navigation", name="全部功能")
    for view, heading, filename in [
        ("商店", "奖励商店", "exchange"),
        ("报告", "成长报告", "reports"),
        ("记账", "记账", "expenses"),
        ("设置", "系统设置", "settings"),
    ]:
        item = tools.get_by_role("link", name=view, exact=True)
        item.click()
        expect(item).to_have_attribute("aria-current", "page")
        expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()
        page.wait_for_load_state("networkidle")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), view
        page.screenshot(path=CAPTURES / f"tools-{filename}-{width}.png", full_page=True)
    page.reload()
    expect(page.get_by_role("heading", name="系统设置", exact=True)).to_be_visible()
    assert errors == [], errors
    page.close()


def verify_distinct_storylines(browser):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page.goto(URL)
    page.get_by_role("button", name="接入演示系统").click()
    expect(page.locator('[data-motion="running"]').first).to_be_visible()
    saved = []
    for line in ["default", "fieldwork"]:
        page.get_by_label("演示主线").select_option(line)
        page.wait_for_load_state("networkidle")
        page.screenshot(path=CAPTURES / f"story-home-{line}.png")
        page.get_by_role("button", name="查看章节", exact=True).click()
        for index in range(2):
            page.get_by_role("button", name="完成当前章").click()
            art = page.locator(".report-image")
            expect(art).to_be_visible()
            title = page.get_by_role("dialog").get_by_role("heading", level=2).first.inner_text()
            artwork = art.get_attribute("src")
            page.wait_for_function("document.querySelector('.report-image')?.naturalWidth > 0")
            page.screenshot(path=CAPTURES / f"story-report-{line}-{index + 1}.png", animations="disabled")
            with page.expect_download() as result:
                page.get_by_role("button", name="下载通关海报").click()
            saved.append((title, artwork, sha256(Path(result.value.path()).read_bytes()).digest()))
            page.get_by_role("button", name="进入下一章" if index == 0 else "稍后继续", exact=True).click()
            if index == 0:
                page.get_by_role("button", name="主线", exact=True).click()
        page.get_by_role("button", name="系统", exact=True).click()
    assert all(len({row[index] for row in saved}) == 4 for index in range(3)), saved
    page.get_by_label("演示主线").select_option("default")
    page.reload()
    expect(page.get_by_role("heading", name="主线已通关")).to_be_visible()
    page.close()


def verify_custom_hosts(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce", accept_downloads=True)
    page.goto(URL)
    page.get_by_role("button", name="接入演示系统").click()
    art = []
    for index, (name, goal, tasks, first, following) in enumerate([
        ("宿主甲", "完成毕业论文", ("梳理文献", "绘制数据图"), "文献梳理", "数据成图"),
        ("宿主乙", "训练十公里", ("完成耐力跑", "复盘配速"), "耐力跑", "配速复盘"),
        ("宿主丙", "整理家里的旧相册", ("归拢旧照片", "辨认合照里的人"), "归拢旧照片", "辨认合照里的人"),
    ]):
        page.get_by_role("button", name="创建宿主主线").click()
        page.get_by_label("宿主名称").fill(name)
        page.get_by_label("主线目标").fill(goal)
        page.get_by_label("第 1 项任务", exact=True).fill(tasks[0])
        page.get_by_label("第 2 项任务", exact=True).fill(tasks[1])
        route = page.get_by_role("list", name="章节预览")
        expect(route.get_by_role("listitem").first).to_contain_text(first)
        page.get_by_role("button", name="上移第 2 项任务").click()
        expect(route.get_by_role("listitem").first).to_contain_text(following)
        page.get_by_role("button", name="下移第 1 项任务").click()
        expect(route.get_by_role("listitem").first).to_contain_text(first)
        page.get_by_role("button", name="添加任务").click()
        page.get_by_label("第 3 项任务", exact=True).fill("整理最终版本")
        expect(route.get_by_role("listitem")).to_have_count(3)
        page.get_by_role("button", name="移除第 3 项任务").click()
        expect(route.get_by_role("listitem")).to_have_count(2)
        page.get_by_label("第 2 项任务", exact=True).fill(tasks[0])
        page.get_by_role("button", name="生成主线", exact=True).click()
        expect(page.get_by_role("alert")).to_contain_text("重复")
        page.get_by_label("第 2 项任务", exact=True).fill(tasks[1])
        assert page.get_by_role("dialog").evaluate("(dialog) => dialog.scrollWidth <= dialog.clientWidth")
        page.screenshot(path=CAPTURES / f"host-editor-{width}.png", animations="disabled")
        page.get_by_role("button", name="生成主线", exact=True).click()
        expect(page.get_by_role("heading", name=first, exact=True)).to_be_visible()
        page.get_by_role("button", name="个人档案", exact=True).click()
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
        panel = page.get_by_role("region", name="初始能力")
        expect(panel.get_by_text("待填写", exact=True)).to_have_count(9)
        stats = page.get_by_role("region", name="个人数值")
        expect(stats.get_by_text("初始 120", exact=True)).to_be_visible()
        page.get_by_role("button", name="记录初始数值").click()
        page.get_by_label("学习能力", exact=True).fill(str(index * 50))
        page.get_by_role("button", name="保存初始数值").click()
        score = panel.locator(".host-core-score").filter(has_text="学习能力")
        expect(score.get_by_text(str(index * 50), exact=True)).to_be_visible()
        expect(panel.get_by_text("待填写", exact=True)).to_have_count(8)
        page.reload()
        expect(score.get_by_text(str(index * 50), exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.screenshot(path=CAPTURES / f"host-profile-{width}-{index + 1}.png", animations="disabled")
        page.get_by_role("button", name="系统", exact=True).click()
        page.get_by_role("button", name="查看当前任务", exact=True).click()
        expect(page.locator(".commission-priority")).to_contain_text(tasks[0])
        page.locator(".commission-priority").get_by_role("button", name="切换任务状态").click()
        page.get_by_role("button", name="档案", exact=True).click()
        expect(stats.get_by_text("150", exact=True)).to_be_visible()
        expect(stats.get_by_text("初始 120", exact=True)).to_be_visible()
        expect(score.get_by_text(str(index * 50), exact=True)).to_be_visible()
        page.get_by_role("button", name="系统", exact=True).click()
        page.get_by_role("button", name="领取章节结算", exact=True).click()
        dialog = page.get_by_role("dialog", name="通关报告")
        expect(dialog).to_contain_text(following)
        expect(dialog.get_by_role("list", name="本次完成的行动")).to_contain_text(tasks[0])
        image = page.locator(".report-image")
        expect(image).to_be_visible()
        art.append(image.get_attribute("src"))
        page.wait_for_function("document.querySelector('.report-image')?.naturalWidth > 0")
        page.screenshot(path=CAPTURES / f"custom-host-report-{width}-{index + 1}.png", animations="disabled")
        with page.expect_download() as result:
            page.get_by_role("button", name="下载通关海报").click()
        png = Path(result.value.path()).read_bytes()
        assert png.startswith(b"\x89PNG")
        page.get_by_role("button", name="进入下一章", exact=True).click()
        expect(page.locator(".commission-priority")).to_contain_text(tasks[1])
        page.get_by_role("button", name="主线", exact=True).click()
        page.get_by_role("button", name="查看原报告", exact=True).click()
        expect(image).to_have_attribute("src", art[-1])
        with page.expect_download() as reopened:
            page.get_by_role("button", name="下载通关海报").click()
        assert Path(reopened.value.path()).read_bytes() == png
        page.get_by_role("button", name="关闭通关报告").click()
        page.get_by_role("button", name="系统", exact=True).click()
        expect(page.get_by_role("button", name="继续下一章", exact=True)).to_be_visible()
    assert len(set(art)) == 3 and all(src.startswith("data:image/") for src in art)
    page.get_by_label("演示主线").select_option(label="宿主甲 · 完成毕业论文")
    page.get_by_role("button", name="个人档案", exact=True).click()
    expect(page.get_by_role("heading", name="宿主甲", exact=True)).to_be_visible()
    expect(panel.locator(".host-core-score").filter(has_text="学习能力").get_by_text("0", exact=True)).to_be_visible()
    page.close()


with sync_playwright() as playwright:
    CAPTURES.mkdir(parents=True, exist_ok=True)
    chromium = playwright.chromium.launch(headless=True)
    verify(chromium, 1440, 1000, "no-preference")
    verify(chromium, 390, 844, "reduce")
    verify_layout_and_presets(chromium, 1280, 800)
    verify_layout_and_presets(chromium, 360, 800)
    verify_visual_shortcuts(chromium, 1440, 1000)
    verify_visual_shortcuts(chromium, 390, 844)
    verify_work_pages(chromium, 1440, 1000)
    verify_work_pages(chromium, 1280, 800)
    verify_work_pages(chromium, 390, 844)
    verify_work_pages(chromium, 360, 800)
    verify_tools_pages(chromium, 1440, 1000)
    verify_tools_pages(chromium, 1280, 800)
    verify_tools_pages(chromium, 390, 844)
    verify_tools_pages(chromium, 360, 800)
    verify_distinct_storylines(chromium)
    verify_custom_hosts(chromium, 1440)
    verify_custom_hosts(chromium, 390)
    chromium.close()
    print("P012 desktop and mobile preview flows passed")
