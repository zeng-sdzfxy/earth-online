"""Independent UI acceptance: never contacts the formal app or its database."""
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3192/"
OUT = Path("artifacts/system-lab")
OUT.mkdir(parents=True, exist_ok=True)
checks, errors, console_errors, requests, layouts, contrast = [], [], [], [], [], []

AUDIT = r"""() => {
  const rgb = s => (s.match(/[\d.]+/g)||[]).map(Number);
  const mix = (a,b) => { const k = a.length === 4 ? a[3] : 1; return a.slice(0,3).map((v,i)=>v*k+b[i]*(1-k)); };
  const lum = a => a.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
  const rows=[]; const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()) {
    const node=walker.currentNode, el=node.parentElement;
    if(!node.textContent.trim()||!el||el.closest('svg,script,style,[aria-hidden="true"],.scene-runes,.ceremony-rays')) continue;
    if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
    const s=getComputedStyle(el), rect=el.getBoundingClientRect();
    if(!rect.width||!rect.height) continue;
    let ancestors=[], e=el; while(e){ancestors.push(e);e=e.parentElement;}
    let bg=[8,15,33];
    for(const a of ancestors.reverse()) { const c=rgb(getComputedStyle(a).backgroundColor); if(c.length>=3) bg=mix(c,bg); }
    const color=rgb(s.color);if(color.length<3)continue;
    const fg=mix(color,bg), l1=lum(fg),l2=lum(bg),ratio=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
    const large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&Number(s.fontWeight)>=700);
    rows.push({text:node.textContent.trim().slice(0,60),ratio:Math.round(ratio*100)/100,required:large?3:4.5});
  }
  return {minimum:Math.min(...rows.map(r=>r.ratio)),bad:rows.filter(r=>r.ratio+.01<r.required),count:rows.length};
}"""

def overflow(page):
    return page.evaluate("document.documentElement.scrollWidth > innerWidth")

def nav(page, title):
    menu = page.get_by_role("button", name="打开导航", exact=True)
    if menu.is_visible():
        menu.click()
    page.get_by_role("navigation", name="演示导航").get_by_role("button", name=title, exact=True).click()

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={"width":1440,"height":1080}, reduced_motion="reduce")
    context.add_init_script("""window.__draws=0; for(const type of [window.WebGLRenderingContext,window.WebGL2RenderingContext]) {if(!type)continue; for(const name of ['drawElements','drawArrays','drawElementsInstanced']) {const original=type.prototype[name];if(original)type.prototype[name]=function(...args){window.__draws++;return original.apply(this,args)}}}""")
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: requests.append(r.url))
    for theme, name in [("a","万象觉醒"),("b","超维核心"),("c","天命系统")]:
        page.goto(BASE + "?theme=" + theme)
        page.wait_for_load_state("networkidle")
        expect(page.locator(".lab")).to_have_attribute("data-effects", "static")
        if theme != "c": page.locator('[data-renderer="ready"]').wait_for(timeout=30000)
        for width in [1440,1280,390,360]:
            page.set_viewport_size({"width":width,"height":1080 if width>700 else 844})
            assert not overflow(page),(theme,width,"portal")
            if width in [1440,390]:
                page.screenshot(path=str(OUT/f"{theme}-portal-{'desktop' if width==1440 else 'mobile'}.png"),full_page=True)
        checks.append(f"{theme}: portal, model ready, reduced motion, four widths")
        page.set_viewport_size({"width":1440,"height":1080})
        page.get_by_role("button",name="进入系统",exact=True).click()
        if theme != "c": page.locator('[data-renderer="ready"]').wait_for(timeout=30000)
        for width in [1440,1280,390,360]:
            page.set_viewport_size({"width":width,"height":1080 if width>700 else 844})
            for title,key in [("指挥中心","dashboard"),("任务系统","tasks"),("演出控制台","effects")]:
                nav(page,title)
                if key=="dashboard":
                    if theme != "c": page.locator('[data-renderer="ready"]').wait_for(timeout=30000)
                assert not overflow(page),(theme,width,key)
                audit=page.evaluate(AUDIT)
                contrast.append({"theme":theme,"width":width,"page":key,**audit})
                layouts.append({"theme":theme,"width":width,"page":key,"overflow":False})
                if width in [1440,390]:
                    page.screenshot(path=str(OUT/f"{theme}-{key}-{'desktop' if width==1440 else 'mobile'}.png"),full_page=True)
        checks.append(f"{theme}: three pages x four widths, screenshots and text contrast")
        page.set_viewport_size({"width":1440,"height":1080})
        nav(page,"指挥中心")
        page.get_by_role("button",name="查看数理能力依据",exact=True).click()
        expect(page.locator(".ability-detail")).to_contain_text("参考评分 0")
        page.get_by_role("button",name="查看财务素养依据",exact=True).click()
        expect(page.locator(".ability-detail")).to_contain_text("尚未评估")
        nav(page,"任务系统")
        task="读完一章书，留下自己的理解"
        page.get_by_role("button",name=task,exact=True).click()
        expect(page.get_by_role("dialog")).to_be_visible()
        page.keyboard.press("Escape")
        page.get_by_role("button",name="完成："+task,exact=True).click()
        expect(page.get_by_role("dialog")).to_be_visible()
        expect(page.get_by_role("heading",name="LV.13",exact=True)).to_be_visible()
        page.screenshot(path=str(OUT/f"{theme}-level-desktop.png"),full_page=True)
        page.get_by_role("button",name="跳过演出",exact=True).click()
        expect(page.get_by_test_id("coins")).to_have_text("870")
        page.get_by_role("button",name="撤销："+task,exact=True).click()
        expect(page.get_by_test_id("coins")).to_have_text("860")
        nav(page,"指挥中心")
        expect(page.get_by_test_id("level")).to_have_text("LV.12")
        checks.append(f"{theme}: zero/unknown, task details, level crossing, skip and full undo")
        nav(page,"任务系统")
        for tab,button,title in [("个人安排","新建安排","练习书法"),("登记行动","登记行动","完成阅读")]:
            page.get_by_role("tab",name=tab).click()
            page.get_by_role("button",name=button,exact=True).click()
            expect(page.get_by_role("textbox",name="行动名称")).to_be_focused()
            page.get_by_role("textbox",name="行动名称").fill(title)
            page.get_by_role("button",name="添加示例",exact=True).click()
            expect(page.get_by_role("button",name=title,exact=True)).to_be_visible()
        page.get_by_role("button",name="完成：完成阅读",exact=True).click()
        expect(page.get_by_test_id("coins")).to_have_text("865")
        target = "b" if theme != "b" else "c"
        page.locator(f'.theme-choice').nth({"a":0,"b":1,"c":2}[target]).click()
        expect(page.get_by_role("tab",name="登记行动")).to_have_attribute("aria-selected","true")
        expect(page.get_by_test_id("coins")).to_have_text("865")
        expect(page.get_by_role("button",name="撤销：完成阅读",exact=True)).to_be_visible()
        page.locator('.theme-choice').nth({"a":0,"b":1,"c":2}[theme]).click()
        checks.append(f"{theme}: form focus, independent task tabs, theme switch preserves state")
        nav(page,"演出控制台")
        for i in range(3):
            page.get_by_role("button",name="播放演出",exact=True).nth(i).click()
            expect(page.get_by_role("dialog")).to_be_visible()
            expect(page.get_by_role("button",name="跳过演出",exact=True)).to_be_focused()
            page.keyboard.press("Tab")
            expect(page.get_by_role("button",name="继续前行")).to_be_focused()
            page.keyboard.press("Tab")
            expect(page.get_by_role("button",name="跳过演出",exact=True)).to_be_focused()
            page.keyboard.press("Escape")
        page.get_by_role("button",name="重播上次演出",exact=True).click()
        page.keyboard.press("Escape")
        expect(page.get_by_test_id("coins")).to_have_text("865")
        page.get_by_role("button",name="恢复初始示例",exact=True).click()
        page.get_by_role("button",name="取消",exact=True).click()
        expect(page.get_by_test_id("coins")).to_have_text("865")
        page.get_by_role("button",name="恢复初始示例",exact=True).click()
        page.get_by_role("button",name="确认恢复示例",exact=True).click()
        expect(page.get_by_test_id("coins")).to_have_text("860")
        checks.append(f"{theme}: three shows, focus trap, Esc, replay without rewards, cancel/confirm reset")
    # Mobile dialog: actual controls must stay within viewport.
    page.set_viewport_size({"width":360,"height":640})
    page.get_by_role("button",name="播放演出",exact=True).first.click()
    skip=page.get_by_role("button",name="跳过演出",exact=True).bounding_box()
    assert skip and skip["x"]>=0 and skip["y"]>=0 and skip["x"]+skip["width"]<=360
    page.screenshot(path=str(OUT/"c-show-mobile.png"),full_page=True)
    page.keyboard.press("Escape")
    checks.append("360px: show skip button remains visible")
    # Model errors fall back to a useful 2D carrier; full app remains usable.
    fallback = context.new_page()
    fallback.on("pageerror",lambda e:errors.append(str(e)))
    fallback.add_init_script("HTMLCanvasElement.prototype.getContext = function(){return null}")
    fallback.goto(BASE)
    fallback.get_by_role("button",name="进入系统",exact=True).click()
    expect(fallback.locator('[data-renderer="fallback"]')).to_be_visible()
    fallback.get_by_role("button",name="查看学习能力依据",exact=True).click()
    expect(fallback.locator(".ability-detail")).to_contain_text("学习能力")
    fallback.screenshot(path=str(OUT/"fallback.png"),full_page=True)
    fallback.close()
    checks.append("WebGL unavailable: 2D fallback and ability interaction")
    # Run an animated scene and simulate a live WebGL context loss.
    page.set_viewport_size({"width":1440,"height":1080})
    page.locator(".theme-choice").first.click()
    nav(page,"指挥中心")
    page.locator('[data-renderer="ready"]').wait_for(timeout=30000)
    page.wait_for_timeout(600)
    before=page.evaluate("window.__draws")
    page.wait_for_timeout(300)
    assert page.evaluate("window.__draws")==before,"static mode kept rendering"
    page.get_by_role("combobox",name="动态效果").first.select_option("full")
    expect(page.locator(".lab")).to_have_attribute("data-effects","full")
    page.wait_for_function("window.__draws > " + str(before))
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})")
    before=page.evaluate("window.__draws")
    page.wait_for_timeout(300)
    assert page.evaluate("window.__draws")==before,"background page kept rendering"
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false})")
    page.wait_for_function("window.__draws > " + str(before))
    assert page.get_by_role("button",name="开启音效").first.get_attribute("aria-pressed")=="false"
    page.locator("canvas").evaluate("c => c.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))")
    expect(page.locator('[data-renderer="fallback"]')).to_be_visible()
    checks.append("static draw pause, full animation, simulated background pause/resume, sound off, context loss fallback")
    external=[u for u in requests if urlparse(u).scheme in ["http","https"] and urlparse(u).netloc!="127.0.0.1:3192"]
    api=[u for u in requests if "/api/" in u]
    report={"checks":checks,"layouts":layouts,"contrast":contrast,"pageErrors":errors,"consoleErrors":console_errors,"externalRequests":external,"businessApiRequests":api,"formalDatabaseTouched":False}
    (OUT/"browser-result.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    browser.close()
    assert not errors, errors
    assert not console_errors, console_errors
    assert not external, external
    assert not api, api
    bad=[c for c in contrast if c["bad"]]
    assert not bad, json.dumps(bad,ensure_ascii=False)
print(json.dumps({"checks":len(checks),"layouts":len(layouts),"contrastMinimum":min(x["minimum"] for x in contrast),"pageErrors":errors,"externalRequests":external},ensure_ascii=False))
