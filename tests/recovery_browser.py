import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3114'
out=Path('artifacts/mvp-closeout/recovery-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce');errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle')
    assert page.request.get(BASE+'/api/auth/status').json()['initialized']
    assert page.get_by_role('button',name='启动我的成长旅程').count()==0
    page.get_by_label('访问密码',exact=True).fill('Recovery-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    expected=page.request.get(BASE+'/__test/expected').json()
    expect(page.locator('.workspace-label')).to_be_visible()
    actual=page.request.get(BASE+'/api/dashboard').json()
    assert actual==expected
    page.goto(BASE+'/#growth');page.wait_for_load_state('networkidle');expect(page.get_by_role('heading',name='成长，有迹可循。',exact=True)).to_be_visible()
    assert actual['attributes'][0]['score']==0 and actual['attributes'][0]['practice']==2100
    page.goto(BASE+'/#reports');page.wait_for_load_state('networkidle');expect(page.get_by_role('heading',name='停下来，看看走过的路。',exact=True)).to_be_visible()
    page.goto(BASE+'/#feedback');page.wait_for_load_state('networkidle');expect(page.locator('.feedback-item')).to_contain_text('恢复前的反馈原文')
    page.goto(BASE+'/#settings');page.wait_for_load_state('networkidle');expect(page.get_by_role('heading',name='完整备份与恢复',exact=True)).to_be_visible()
    with page.expect_download() as download:page.get_by_role('link',name='导出 JSON',exact=True).click()
    download.value.save_as(str(out/'restored-export.json'))
    data=json.loads((out/'restored-export.json').read_text(encoding='utf-8'));assert len(data['tables']['ledger'])==35 and len(data['tables']['completions'])==35
    assert 'sessions' not in data['tables'] and 'password_hash' not in json.dumps(data)
    page.screenshot(path=str(out/'settings-desktop.png'),full_page=True)
    page.reload();page.wait_for_load_state('networkidle');assert page.request.get(BASE+'/api/dashboard').json()==expected
    page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');page.screenshot(path=str(out/'settings-mobile.png'),full_page=True)
    page.get_by_role('button',name='退出登录',exact=True).click();expect(page.get_by_role('button',name='进入指挥中心',exact=True)).to_be_visible()
    page.get_by_label('访问密码',exact=True).fill('Recovery-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();expect(page.get_by_role('heading',name='完整备份与恢复',exact=True)).to_be_visible()
    assert page.request.get(BASE+'/api/dashboard').json()==expected
    assert not errors,errors
    result={'status':'passed','checks':['restored-existing-account','original-password','full-dashboard-match','zero-score-and-practice-separation','reports','feedback-history','backup-instructions','real-export-download','reload','mobile-width','logout-and-relogin'],'pageErrors':errors,'source':'encrypted isolated snapshot; no formal account or real model'}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
