import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3108'
out=Path('artifacts/m012-08/report-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE+'/#reports');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Report-preview-2026')
    page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.goto(BASE+'/#reports');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='停下来，看看走过的路。',exact=True)).to_be_visible()
    before=page.request.get(BASE+'/api/dashboard').json()
    assert before['today']=='2026-03-01' and before['stats']['totalCompleted']==34 and before['stats']['exp']==510
    assert len(before['tasks'])==1 and len(before['activity'])==30
    def check(label,start,count,exp,active,period):
        page.get_by_role('button',name=label,exact=True).click()
        expect(page.locator('.report-summary .eyebrow')).to_have_text(start+' — 2026-03-01')
        stats=page.locator('.report-stats > div')
        expect(stats.nth(0).locator('strong')).to_have_text(str(count)+' 次')
        expect(stats.nth(1).locator('strong')).to_have_text(str(exp)+' EXP')
        expect(stats.nth(2).locator('strong')).to_have_text(str(active)+' / '+str(period)+' 天')
        expect(page.locator('.bar-column')).to_have_count(period)
        expect(page.locator('.report-notes')).to_contain_text('学习能力累计练习经验最多：510 EXP')
    check('日报','2026-03-01',1,15,1,1)
    check('周报','2026-02-23',6,90,6,7)
    check('月报','2026-01-31',29,435,29,30)
    page.screenshot(path=str(out/'monthly-desktop.png'),full_page=True)
    page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='完成：报表验收行动',exact=True).click()
    expect(page.get_by_role('button',name='撤销：报表验收行动',exact=True)).to_be_visible()
    page.goto(BASE+'/#reports');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='日报',exact=True).click()
    expect(page.locator('.report-stats > div').nth(0).locator('strong')).to_have_text('2 次')
    expect(page.locator('.report-stats > div').nth(1).locator('strong')).to_have_text('45 EXP')
    page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='撤销：报表验收行动',exact=True).click()
    expect(page.get_by_role('button',name='完成：报表验收行动',exact=True)).to_be_visible()
    page.goto(BASE+'/#reports');page.wait_for_load_state('networkidle')
    check('月报','2026-01-31',29,435,29,30)
    page.reload();page.wait_for_load_state('networkidle')
    check('周报','2026-02-23',6,90,6,7)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.screenshot(path=str(out/'weekly-mobile.png'),full_page=True)
    assert page.request.post(BASE+'/api/auth/logout',data={}).ok
    page.reload();page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Report-preview-2026')
    page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.goto(BASE+'/#reports');page.wait_for_load_state('networkidle')
    check('日报','2026-03-01',1,15,1,1)
    final=page.request.get(BASE+'/api/dashboard').json()
    assert final['stats']==before['stats'] and final['activity']==before['activity']
    assert not errors,errors
    result={'status':'passed','checks':['daily-window','rolling-seven-days','rolling-thirty-days','archived-history','reversed-day-excluded','cumulative-practice-label','complete-refresh','undo-net-values','reload-and-relogin','mobile-layout'],'pageErrors':errors,'source':'isolated memory history, no real model'}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
