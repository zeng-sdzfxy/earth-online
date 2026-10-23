import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3111';out=Path('artifacts/m012-11/personal-data-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE+'/#feedback');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Personal-data-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.goto(BASE+'/#feedback');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='记录一个想法',exact=True)).to_be_visible()
    expect(page.get_by_text('还没有反馈记录。',exact=True)).to_be_visible()
    expect(page.get_by_text('建议与问题保存在本服务器中，可随个人数据导出。当前没有自动发送给开发者。',exact=True)).to_be_visible()
    text='操作步骤：打开页面\n预期：保存记录\n实际：验证多行原文'
    page.locator('select[name=type]').select_option('bug');page.get_by_label('具体内容',exact=True).fill(text);page.get_by_role('button',name='保存反馈',exact=True).click()
    expect(page.locator('.feedback-item')).to_have_count(1);expect(page.locator('.feedback-item p')).to_have_text(text);expect(page.locator('.feedback-item')).to_contain_text('已记录')
    page.locator('select[name=type]').select_option('suggestion');page.get_by_label('具体内容',exact=True).fill('建议保持简洁的下载入口');page.get_by_role('button',name='保存反馈',exact=True).click()
    expect(page.locator('.feedback-item')).to_have_count(2);expect(page.get_by_label('具体内容',exact=True)).to_have_value('')
    page.screenshot(path=str(out/'feedback-desktop.png'),full_page=True)
    state=page.request.get(BASE+'/api/dashboard').json();assert state['stats']['level']==1 and state['stats']['exp']==0
    page.goto(BASE+'/#settings');page.wait_for_load_state('networkidle')
    with page.expect_download() as info: page.get_by_role('link',name='导出 JSON',exact=True).click()
    download=info.value;assert download.suggested_filename=='earth-online-export.json';download.save_as(str(out/'download.json'))
    exported=json.loads((out/'download.json').read_text(encoding='utf-8'));assert exported['version']==1 and exported['format']=='earth-online-export'
    assert len(exported['tables']['feedback'])==2 and exported['tables']['feedback'][0]['content']==text
    assert set(exported['user'])=={'id','nickname','timezone','created_at'}
    assert 'sessions' not in exported['tables'] and 'users' not in exported['tables']
    assert 'password_hash' not in json.dumps(exported) and 'token_hash' not in json.dumps(exported)
    assert exported['tables']['ledger']==[] and len(exported['tables']['observations'])==1
    page.goto(BASE+'/#feedback');page.wait_for_load_state('networkidle');page.reload();page.wait_for_load_state('networkidle');expect(page.locator('.feedback-item')).to_have_count(2)
    page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth');page.screenshot(path=str(out/'feedback-mobile.png'),full_page=True)
    assert page.request.post(BASE+'/api/auth/logout',data={}).ok;page.reload();page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Personal-data-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();page.goto(BASE+'/#feedback');page.wait_for_load_state('networkidle');expect(page.locator('.feedback-item')).to_have_count(2)
    assert not errors,errors
    result={'status':'passed','checks':['level-one-access','empty-state','local-only-description','bug-and-suggestion-submit','multiline-preserved','form-reset','attachment-download','credential-exclusion','reload-and-relogin','mobile-layout'],'pageErrors':errors,'source':'independent memory database; no formal login or real model'}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
