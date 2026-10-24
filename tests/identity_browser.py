import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3112';PASSWORD='Identity-preview-2026';out=Path('artifacts/m012-12/identity-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True);context=browser.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce');page=context.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE);page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='建立你的初始档案',exact=True)).to_be_visible()
    page.get_by_label('宿主昵称',exact=True).fill('身份隔离验收');page.get_by_label('访问密码',exact=True).fill(PASSWORD);page.get_by_label('确认密码',exact=True).fill('Different-password')
    page.get_by_role('button',name='显示密码',exact=True).click();expect(page.get_by_label('访问密码',exact=True)).to_have_attribute('type','text');page.get_by_role('button',name='隐藏密码',exact=True).click()
    page.get_by_role('button',name='启动我的成长旅程',exact=True).click();expect(page.get_by_role('alert')).to_contain_text('两次输入的密码不一致')
    assert not page.request.get(BASE+'/api/auth/status').json()['initialized']
    page.get_by_label('确认密码',exact=True).fill(PASSWORD);page.get_by_role('button',name='启动我的成长旅程',exact=True).click();expect(page.get_by_label('访问密码',exact=True)).to_have_count(0)
    page.goto(BASE+'/#settings');page.wait_for_load_state('networkidle');expect(page.get_by_role('heading',name='宿主档案',exact=True)).to_be_visible()
    status=page.request.get(BASE+'/api/auth/status').json();assert status['initialized'] and status['user']['nickname']=='身份隔离验收';assert 'password_hash' not in status['user']
    before=page.request.get(BASE+'/api/export').json()['tables']
    page.reload();page.wait_for_load_state('networkidle');expect(page.get_by_role('heading',name='宿主档案',exact=True)).to_be_visible()
    other=browser.new_context(viewport={'width':390,'height':844},reduced_motion='reduce');second=other.new_page();second.on('pageerror',lambda e:errors.append(str(e)))
    second.goto(BASE);second.wait_for_load_state('networkidle');expect(second.get_by_label('宿主昵称',exact=True)).to_have_count(0)
    second.get_by_label('访问密码',exact=True).fill('Wrong-password');second.get_by_role('button',name='进入指挥中心',exact=True).click();expect(second.get_by_role('alert')).to_contain_text('密码不正确')
    second.get_by_label('访问密码',exact=True).fill(PASSWORD);second.get_by_role('button',name='进入指挥中心',exact=True).click();expect(second.get_by_label('访问密码',exact=True)).to_have_count(0)
    second.goto(BASE+'/#settings');second.wait_for_load_state('networkidle');expect(second.get_by_role('heading',name='宿主档案',exact=True)).to_be_visible()
    page.get_by_role('button',name='退出登录',exact=True).click();expect(page.get_by_label('访问密码',exact=True)).to_be_visible();assert page.request.get(BASE+'/api/dashboard').status==401
    second.reload();second.wait_for_load_state('networkidle');expect(second.get_by_role('heading',name='宿主档案',exact=True)).to_be_visible()
    assert second.request.post(BASE+'/__test/expire').ok
    second.reload();second.wait_for_load_state('networkidle');expect(second.get_by_label('访问密码',exact=True)).to_be_visible();assert second.request.get(BASE+'/api/dashboard').status==401
    assert second.evaluate('document.documentElement.scrollWidth <= window.innerWidth');second.screenshot(path=str(out/'expired-login-mobile.png'),full_page=True)
    second.get_by_label('访问密码',exact=True).fill(PASSWORD);second.get_by_role('button',name='进入指挥中心',exact=True).click();expect(second.get_by_label('访问密码',exact=True)).to_have_count(0)
    second.goto(BASE+'/#settings');second.wait_for_load_state('networkidle');expect(second.get_by_role('heading',name='宿主档案',exact=True)).to_be_visible()
    assert second.request.get(BASE+'/api/export').json()['tables']==before
    second.set_viewport_size({'width':1440,'height':1050});second.screenshot(path=str(out/'restored-settings-desktop.png'),full_page=True)
    assert not errors,errors
    result={'status':'passed','checks':['empty-registration','show-hide-password','mismatch-no-account','single-host-setup','safe-user-fields','refresh-session','existing-host-login-only','wrong-password','independent-logout','expiry-login','relogin-retains-records','mobile-layout'],'pageErrors':errors,'source':'independent memory database with test-only clock; no formal account or real model'}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
