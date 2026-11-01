"""Real-browser acceptance; the only writable account is the isolated 3150 fixture."""
from pathlib import Path
import json, re
from datetime import date, timedelta
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:3150'
OUT = Path('artifacts/ui-refactor')
OUT.mkdir(parents=True, exist_ok=True)
checks = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width':1600, 'height':1100})
    errors = []
    console_errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
    page.goto(BASE + '/#system')
    page.wait_for_load_state('networkidle')
    page.locator('input[type=password]').fill('Hologram-preview-2026')
    page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.wait_for_selector('.host-overview-v2')
    page.wait_for_timeout(6200)
    expect(page.locator('.attribute-score-grid > button')).to_have_count(9)
    expect(page.locator('.host-identity')).to_contain_text('系统币')
    expect(page.locator('.host-identity')).to_contain_text('个人称号')
    expect(page.locator('.host-identity')).to_contain_text('觉醒天赋')
    assert page.locator('.hologram-canvas canvas').count() == 1
    checks.append('nine-real-cards-identity-coins-title-talent-webgl')
    page.locator('.attribute-score-grid > button').filter(has_text='情绪心性').click()
    expect(page.locator('.score-explanation')).to_contain_text('等权均值')
    page.locator('.attribute-score-grid > button').filter(has_text='学习能力').click()
    expect(page.locator('.score-explanation')).to_contain_text('语言能力')
    page.locator('.attribute-score-grid > button').filter(has_text='数理逻辑').click()
    expect(page.locator('.body-annotation.weakness')).to_be_visible()
    checks.append('attribute-selection-and-original-evidence')
    page.get_by_role('button',name='重新扫描',exact=True).click()
    expect(page.locator('.scan-intro')).to_be_visible()
    expect(page.locator('.hologram-v2')).to_have_class('hologram hologram-v2 scan-phase-scanning')
    page.wait_for_timeout(3300)
    expect(page.locator('.scan-status')).to_contain_text('信息录入完毕')
    page.wait_for_timeout(1700)
    page.screenshot(path=str(OUT/'desktop-system.png'),full_page=True)
    checks.append('scan-intro-downward-complete-and-reentry')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('.dragon-companion')).to_have_count(0)
    assert page.get_by_role('button',name='白龙少女任务助手',exact=True).count() == 0
    for retired in ['/pet-connect','/api/pet/tasks/today','/api/speech/status','/api/companion/tasks/scheduled']:
        assert page.request.get(BASE+retired).status == 410
    checks.append('no-floating-pet-and-retired-endpoints')
    controls=page.locator('.conversation-controls')
    controls.get_by_text('查看全部对话历史',exact=True).click()
    controls.get_by_role('button',name=re.compile(r'^归档 3 ·')).click()
    controls.get_by_role('button',name='删除归档 3',exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button',name='取消',exact=True).click()
    expect(controls.get_by_role('button',name='删除归档 3',exact=True)).to_be_visible()
    controls.get_by_role('button',name='删除归档 3',exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button',name='确认永久删除',exact=True).click()
    expect(controls.get_by_role('button',name='删除归档 3',exact=True)).to_have_count(0)
    expect(controls.locator('.conversation-history-item')).to_have_count(0)
    checks.append('archive-single-delete-cancel-and-selected-details-clear')
    controls.get_by_role('button',name='批量管理',exact=True).click()
    controls.get_by_label('选择归档 2',exact=True).check()
    controls.get_by_label('选择归档 1',exact=True).check()
    controls.get_by_role('button',name='删除所选（2）',exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button',name='确认永久删除',exact=True).click()
    expect(controls.locator('.archive-option')).to_have_count(0)
    checks.append('archive-batch-delete')
    assert page.request.get(BASE+'/api/conversations/history?generation=3').json()['items']
    prefs=page.request.get(BASE+'/api/conversations').json()['preferences']
    page.request.post(BASE+'/api/conversations/archive',data={'revision':prefs['revision'],'requestKey':page.evaluate('crypto.randomUUID()')})
    page.reload();page.wait_for_selector('.conversation-controls');page.wait_for_timeout(5700)
    controls.get_by_text('查看全部对话历史',exact=True).click()
    controls.get_by_role('button',name='清空全部归档',exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button',name='确认永久删除',exact=True).click()
    expect(controls.locator('.archive-option')).to_have_count(0)
    checks.append('archive-clear-all')
    page.set_viewport_size({'width':390,'height':844})
    page.wait_for_timeout(500)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(OUT/'mobile-system.png'),full_page=True)
    checks.append('mobile-system-without-floating-pet-no-overflow')
    page.emulate_media(reduced_motion='reduce')
    page.reload();page.wait_for_selector('.host-overview-v2');page.wait_for_timeout(500)
    expect(page.locator('.scan-intro')).to_have_count(0)
    checks.append('reduced-motion-no-intro')
    compatible=browser.new_context(viewport={'width':900,'height':900})
    compatible.add_init_script("HTMLCanvasElement.prototype.getContext = function(type) { if(type.startsWith('webgl')) return null; return null; }")
    fallback=compatible.new_page()
    assert fallback.request.post(BASE+'/api/auth/login',data={'password':'Hologram-preview-2026'}).ok
    fallback.goto(BASE+'/#system');fallback.wait_for_selector('.hologram-fallback')
    expect(fallback.locator('.attribute-score-grid > button')).to_have_count(9)
    fallback.screenshot(path=str(OUT/'fallback-system.png'),full_page=True)
    compatible.close();checks.append('webgl-unavailable-keeps-numeric-panel')
    page.goto(BASE+'/#settings');page.wait_for_selector('.reset-account-panel')
    page.screenshot(path=str(OUT/'settings-reset.png'),full_page=True)
    expect(page.get_by_role('heading',name='AI 成长系统',exact=True)).to_be_visible()
    assert page.get_by_role('heading',name='AI 与桌宠',exact=True).count() == 0
    reset=page.locator('.reset-account-panel')
    reset.get_by_role('button',name='重新觉醒',exact=True).click()
    reset.get_by_label('原账号密码',exact=True).fill('Hologram-preview-2026')
    reset.get_by_label('输入「重新觉醒」确认范围',exact=True).fill('重新觉醒')
    reset.get_by_role('button',name='验证密码，继续确认',exact=True).click()
    expect(page.get_by_role('alertdialog')).to_contain_text('长期记忆')
    page.get_by_role('alertdialog').get_by_role('button',name='取消',exact=True).click()
    assert page.request.get(BASE+'/api/auth/status').json()['initialized']
    reset.get_by_role('button',name='重新觉醒',exact=True).click()
    reset.get_by_label('原账号密码',exact=True).fill('Hologram-preview-2026')
    reset.get_by_label('输入「重新觉醒」确认范围',exact=True).fill('重新觉醒')
    reset.get_by_role('button',name='验证密码，继续确认',exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button',name='永久清空并重新觉醒',exact=True).click()
    expect(page.get_by_role('button',name='启动我的成长旅程',exact=True)).to_be_visible()
    assert not page.request.get(BASE+'/api/auth/status').json()['initialized']
    checks.append('isolated-reset-cancel-then-confirm-new-account-entry')
    assert not errors, errors
    assert not any('Shader Error' in e or 'VALIDATE_STATUS' in e for e in console_errors), console_errors
    (OUT/'browser-result.json').write_text(json.dumps({'checks':checks,'pageErrors':errors,'consoleErrors':console_errors},ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'checks':checks,'pageErrors':errors,'consoleErrors':console_errors},ensure_ascii=True))
    browser.close()
