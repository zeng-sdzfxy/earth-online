import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3105'
out=Path('artifacts/m012-07/achievement-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Achievement-preview-2026')
    page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='功能封印中',exact=True)).to_be_visible()
    before=page.request.get(BASE+'/api/dashboard').json()
    assert before['stats']['level']==2 and before['achievements']==[]
    page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='完成：成就边界行动',exact=True).click()
    expect(page.get_by_role('button',name='撤销：成就边界行动',exact=True)).to_be_visible()
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='每个突破，都值得被铭记。',exact=True)).to_be_visible()
    cards=page.locator('.achievement-card');expect(cards).to_have_count(4)
    honor=cards.filter(has=page.get_by_role('heading',name='行动派',exact=True))
    expect(honor).to_have_class('panel achievement-card unlocked')
    initial=page.request.get(BASE+'/api/dashboard').json()
    assert initial['stats']['exp']==330 and initial['stats']['coins']==110 and initial['stats']['totalCompleted']==10
    original_time=initial['achievements'][1]['unlockedAt'];assert original_time
    page.screenshot(path=str(out/'unlocked-desktop.png'),full_page=True)
    page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='撤销：隔离成就行动 0',exact=True).click()
    expect(page.get_by_role('button',name='完成：隔离成就行动 0',exact=True)).to_be_visible()
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    state=page.request.get(BASE+'/api/dashboard').json()
    assert state['stats']['exp']==300 and state['achievements'][1]['progress']==9
    assert state['achievements'][1]['unlocked'] and state['achievements'][1]['unlockedAt']==original_time
    expect(honor).to_have_class('panel achievement-card unlocked')
    page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='完成：隔离成就行动 0',exact=True).click()
    expect(page.get_by_role('button',name='撤销：隔离成就行动 0',exact=True)).to_be_visible()
    boundary=next(task for task in page.request.get(BASE+'/api/dashboard').json()['tasks'] if task['title']=='成就边界行动')
    assert page.request.post(BASE+'/api/tasks/'+boundary['id']+'/archive',data={}).ok
    page.reload();page.wait_for_load_state('networkidle')
    expect(page.get_by_role('button',name='撤销：成就边界行动',exact=True)).to_have_count(0)
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    page.reload();page.wait_for_load_state('networkidle')
    state=page.request.get(BASE+'/api/dashboard').json()
    assert state['stats']['exp']==330 and state['stats']['coins']==110 and state['stats']['totalCompleted']==10
    assert state['achievements'][1]['unlockedAt']==original_time
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.screenshot(path=str(out/'honor-mobile.png'),full_page=True)
    assert page.request.post(BASE+'/api/auth/logout',data={}).ok
    page.reload();page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Achievement-preview-2026')
    page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    expect(honor).to_have_class('panel achievement-card unlocked')
    assert page.request.get(BASE+'/api/dashboard').json()['achievements'][1]['unlockedAt']==original_time
    assert not errors,errors
    result={'status':'passed','checks':['lv2-sealed','ten-completion-unlock','no-achievement-currency','undo-retains-honor','recomplete-retains-time','archived-history','reload-and-relogin','mobile-layout'],'pageErrors':errors,'source':'isolated memory database, no real model'}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
