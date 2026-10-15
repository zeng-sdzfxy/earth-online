import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
out=Path('artifacts/skills-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1000})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:3102/#skills');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码').fill('Skill-preview-2026')
    page.get_by_role('button',name='进入指挥中心').click()
    page.goto('http://127.0.0.1:3102/#skills');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='把能力，连成路径。')).to_be_visible()
    computer=page.locator('article').filter(has=page.get_by_role('heading',name='计算机基础',exact=True)).get_by_role('combobox')
    python=page.locator('article').filter(has=page.get_by_role('heading',name='Python',exact=True)).get_by_role('combobox')
    # Reset only the isolated demo through its normal dependency order.
    if python.is_enabled():
        python.select_option('0');page.wait_for_load_state('networkidle')
    computer.select_option('0');page.wait_for_load_state('networkidle')
    expect(python).to_be_disabled()
    computer.select_option('1');expect(python).to_be_enabled()
    python.select_option('2');expect(python).to_have_value('2')
    page.wait_for_load_state('networkidle')
    computer.select_option('0')
    expect(page.get_by_text('已有后续技能，请先调整后续技能',exact=True)).to_be_visible()
    page.reload();page.wait_for_load_state('networkidle')
    expect(computer).to_have_value('1');expect(python).to_have_value('2')
    page.screenshot(path=str(out/'desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.wait_for_function("document.querySelector('.sidebar').getBoundingClientRect().right <= 1")
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(out/'mobile.png'),full_page=True)
    assert not errors,errors
    (out/'result.json').write_text(json.dumps({'passed':['prerequisite lock','unlock','save','reverse dependency','refresh persistence','mobile layout'],'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
    browser.close()
print('Skills browser: 6 checks passed; pageErrors=0')
