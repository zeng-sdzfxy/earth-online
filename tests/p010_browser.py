"""Isolated UI acceptance; never connects to the formal service."""
import json
from uuid import uuid4
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:3196'
OUT = Path('artifacts/p010/browser')
OUT.mkdir(parents=True, exist_ok=True)
checks, errors, layouts = [], [], []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width':1440, 'height':1000}, reduced_motion='reduce')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '/#dashboard')
    page.get_by_label('访问密码', exact=True).fill('CommandCenter-preview-2026')
    page.get_by_role('button', name='进入个人面板', exact=True).click()
    page.locator('.character-banner').wait_for()
    page.wait_for_load_state('networkidle')
    def stats(): return page.request.get(BASE+'/api/dashboard').json()['stats']
    row = page.locator('.character-actions .compact-task').first
    box = row.get_by_role('checkbox')
    for task in page.request.get(BASE+'/api/dashboard').json()['tasks']:
        if task['completed']: page.request.post(BASE+'/api/tasks/'+task['id']+'/undo', data={})
    page.reload()
    expect(box).not_to_be_checked()
    before = stats()
    box.click()
    expect(box).to_be_checked()
    expect(box).to_be_enabled()
    after = stats()
    assert after['coins'] > before['coins']
    page.reload()
    row = page.locator('.character-actions .compact-task').first
    box = row.get_by_role('checkbox')
    expect(box).to_be_checked()
    box.click()
    expect(box).not_to_be_checked()
    expect(box).to_be_enabled()
    assert stats()['coins'] == before['coins'] and stats()['exp'] == before['exp']
    checks.append('complete/reload/undo retains row and reverses exact rewards')
    page.route('**/api/tasks/*/complete', lambda r: r.fulfill(status=409, content_type='application/json', body=json.dumps({'error':'隔离模拟：任务暂不可完成'})))
    box.click()
    expect(page.get_by_role('alert')).to_contain_text('隔离模拟')
    expect(box).not_to_be_checked()
    assert stats()['coins'] == before['coins']
    page.unroute('**/api/tasks/*/complete')
    checks.append('failed request keeps unchecked state and unchanged rewards')
    requests = []
    def counted(route):
        requests.append(route.request.url)
        route.continue_()
    page.route('**/api/tasks/*/complete', counted)
    box.evaluate("e => { e.dispatchEvent(new MouseEvent('click', {bubbles:true})); e.dispatchEvent(new MouseEvent('click', {bubbles:true})); }")
    expect(box).to_be_checked()
    expect(box).to_be_enabled()
    assert len(requests) == 1, requests
    page.unroute('**/api/tasks/*/complete')
    page.route('**/api/tasks/*/undo', lambda r: r.fulfill(status=409, content_type='application/json', body=json.dumps({'error':'余额不足，无法撤销'})))
    box.click()
    expect(page.get_by_role('alert')).to_contain_text('余额不足')
    expect(box).to_be_checked()
    assert stats()['coins'] > before['coins']
    page.unroute('**/api/tasks/*/undo')
    box.click()
    expect(box).not_to_be_checked()
    expect(box).to_be_enabled()
    assert stats()['coins'] == before['coins']
    checks.append('same-frame repeated click sends one request; refused undo retains check and rewards')
    page.get_by_role('tab', name='系统成长与对话', exact=True).click()
    expect(page.locator('#center-overview')).to_be_hidden()
    expect(page.locator('.embedded-system .system-dialogue')).to_be_visible()
    expect(page.locator('.talent-disclosure')).not_to_have_attribute('open', '')
    assert page.locator('.embedded-system .commander-profile').count() == 0
    assert page.locator('.embedded-system .system-notice h2').filter(has_text='下一步行动').count() == 0
    page.get_by_role('button', name='补充能力评估', exact=True).click()
    background = page.get_by_label('你当前的背景', exact=True)
    background.fill('切换后保留的隔离问答草稿')
    page.get_by_role('tab', name='个人概览', exact=True).click()
    page.get_by_role('tab', name='系统成长与对话', exact=True).click()
    expect(background).to_have_value('切换后保留的隔离问答草稿')
    checks.append('conversation first, folded talent, no duplicate overview, interview draft survives tabs')
    page.goto(BASE+'/#system')
    page.reload()
    page.wait_for_load_state('networkidle')
    page.get_by_label('发送给系统的消息', exact=True).fill('隔离测试流式对话')
    page.get_by_role('button', name='向系统发送消息', exact=True).click()
    expect(page.get_by_text('隔离演示，不调用外部模型', exact=True).first).to_be_visible()
    page.locator('.talent-disclosure > summary').click()
    expect(page.get_by_role('button', name='回看觉醒演出', exact=True)).to_be_visible()
    checks.append('mock streaming reply and folded awakening replay remain accessible')
    assert page.request.post(BASE+'/api/actions/preferences',data={'minutes':120,'enabled':True}).ok
    assert page.request.post(BASE+'/api/actions/publish-week',data={}).ok
    page.goto(BASE+'/#tasks')
    page.wait_for_load_state('networkidle')
    weekly=page.locator('.weekly-actions .compact-task').first
    if not weekly.count(): weekly=page.locator('.weekly-view-week .compact-task').first
    expect(weekly).to_be_visible()
    wbox=weekly.get_by_role('checkbox')
    wbox.click(); expect(wbox).to_be_checked(); expect(wbox).to_be_enabled()
    wbox.click(); expect(wbox).not_to_be_checked(); expect(wbox).to_be_enabled()
    weekly.locator('.compact-task-details > summary').click()
    expect(weekly.get_by_text('查看/调整成长方向',exact=False)).to_be_visible()
    assert weekly.locator('.compact-task-line').bounding_box()['height'] <= 76
    weekly.locator('.compact-task-details > summary').click()
    checks.append('weekly row complete/undo, compact height and growth details')
    personal=page.request.get(BASE+'/api/personal-schedules').json()
    personal_title='隔离个人安排'+str(uuid4())[:6]
    config={'title':personal_title,'type':'side','difficulty':'easy','attribute':'learning','minutes':10,'goalId':None,'weekdays':[],'dates':[personal['today']],'paused':False}
    assert page.request.post(BASE+'/api/personal-schedules',data={'revision':personal['revision'],'requestKey':str(uuid4()),'operation':{'kind':'save','id':str(uuid4()),'config':config}}).ok
    assert page.request.post(BASE+'/api/personal-schedules/sync',data={}).ok
    page.reload(); page.wait_for_load_state('networkidle')
    page.get_by_role('tab',name='个人安排',exact=True).click()
    personalrow=page.locator('.personal-schedules .compact-task').filter(has=page.get_by_text(personal_title,exact=True))
    pbox=personalrow.get_by_role('checkbox')
    pbox.click(); expect(pbox).to_be_checked(); expect(pbox).to_be_enabled()
    pbox.click(); expect(pbox).not_to_be_checked(); expect(pbox).to_be_enabled()
    personalrow.locator('.compact-task-details > summary').click()
    expect(personalrow.get_by_role('button',name='归档：'+personal_title)).to_be_visible()
    checks.append('personal row complete/undo and archive retained under details')
    original=page.request.get(BASE+'/api/dashboard').json()
    long_data=json.loads(json.dumps(original))
    long_data['goals'][0]['title']='四级冲刺执行落地路线与复盘调整候选' * 8
    long_data['goals'][0]['description']='隔离示例主线全文，检查长文不再撑高首页。' * 120
    long_data['tasks'][0]['title']='完成英语听力与阅读限时训练并整理错题，记录本次练习结果与复盘要点。' * 4
    page.route('**/api/dashboard',lambda r:r.fulfill(json=long_data))
    for width in [2560,1440,1280,390,360]:
        page.set_viewport_size({'width':width,'height':1000 if width>700 else 844})
        for route in ['dashboard','system','tasks']:
            page.goto(BASE+'/#'+route)
            page.reload()
            page.wait_for_load_state('networkidle')
            if route == 'system': expect(page.locator('#center-overview')).to_be_hidden()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,route)
            if route == 'dashboard':
                expect(page.locator('#center-system')).to_be_hidden()
                assert page.locator('.current-mainline > p').evaluate('e => e.clientHeight < e.scrollHeight'), page.locator('.current-mainline > p').evaluate('e => ({text:e.textContent,height:e.clientHeight,scroll:e.scrollHeight,display:getComputedStyle(e).display,clamp:getComputedStyle(e).webkitLineClamp})')
                a=page.locator('.character-abilities').bounding_box()
                t=page.locator('.character-actions').bounding_box()
                assert t['y'] >= a['y']+a['height'] and t['y']-(a['y']+a['height']) < 30
            layouts.append({'width':width,'route':route})
            page.screenshot(path=str(OUT/f'{route}-{width}.png'),full_page=True)
    for tasks, label in [([], 'empty'), ([dict(t,completed=True) for t in original['tasks']], 'all-complete')]:
        long_data['tasks']=tasks
        page.goto(BASE+'/#dashboard'); page.reload(); page.wait_for_load_state('networkidle')
        if tasks:
            for box in page.locator('.character-actions input[type=checkbox]').all(): expect(box).to_be_checked()
        else: expect(page.get_by_text('当前没有任务，前往任务系统查看本周安排。',exact=True)).to_be_visible()
        page.screenshot(path=str(OUT/f'{label}.png'),full_page=True)
    checks.append('long mainline/title, empty and all-complete states across five widths')
    assert not errors, errors
    (OUT/'result.json').write_text(json.dumps({'checks':checks,'layouts':layouts,'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf-8')
    browser.close()
print(json.dumps({'checks':checks,'layouts':len(layouts),'pageErrors':errors},ensure_ascii=False))
