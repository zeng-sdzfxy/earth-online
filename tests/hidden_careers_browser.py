"""Only isolated 3159 receives writes; no formal or external model data."""
import json,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3159';OUT=Path('artifacts/hidden-careers/browser');OUT.mkdir(parents=True,exist_ok=True)
for attempt in range(100):
    try:urllib.request.urlopen(BASE+'/api/health',timeout=1).close();break
    except OSError:
        if attempt==99:raise
        time.sleep(.4)
expect.set_options(timeout=30000)
checks=[]
def record(text):checks.append(text);print(text,flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True);context=browser.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce');page=context.new_page()
    errors=[];console_errors=[];rejected=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console_errors.append(m.text) if m.type=='error' else None)
    page.on('response',lambda r:rejected.append({'url':r.url,'status':r.status}) if r.status>=400 else None)
    page.goto(BASE+'/#careers');page.wait_for_load_state('networkidle');page.get_by_label('访问密码',exact=True).fill('Hidden-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();page.wait_for_function("!document.querySelector('input[type=password]')")
    page.goto(BASE+'/#careers');page.reload();page.wait_for_load_state('networkidle')
    for name in ['程序员','教师']:
        page.get_by_role('button',name='关注路线：'+name,exact=True).click();expect(page.get_by_role('button',name='取消关注：'+name,exact=True)).to_be_visible()
    ordinary=page.request.get(BASE+'/api/careers').json();initial=page.request.get(BASE+'/api/dashboard').json()['stats']
    def hidden(reload=False):
        if reload:page.goto(BASE+'/#careers');page.reload();page.wait_for_load_state('networkidle')
        page.get_by_role('tab',name='隐藏探索',exact=True).click();expect(page.locator('.hidden-career-card')).to_have_count(3)
    def card(name):return page.locator('.hidden-career-card').filter(has=page.get_by_role('heading',name=name,exact=True))
    hidden()
    assert page.get_by_role('button',name='自定义路线',exact=True).count()==0
    expect(page.locator('.hidden-current')).to_contain_text('尚未选择')
    for name in ['AI 架构师','科研探索者','创业者']:expect(page.get_by_role('button',name='探索方向：'+name,exact=True)).to_be_disabled()
    expect(card('创业者')).to_contain_text('待明确关联技能')
    page.get_by_role('button',name='隐藏探索历史',exact=True).click();expect(page.get_by_role('dialog')).to_contain_text('还没有检查或偏好记录');page.get_by_role('button',name='关闭弹窗',exact=True).click()
    page.get_by_role('button',name='检查并记录发现',exact=True).click();expect(page.locator('.hidden-notice')).to_contain_text('没有新的首次发现')
    page.screenshot(path=str(OUT/'empty-desktop.png'),full_page=True);record('transparent-three-clues-empty-state-read-only-before-check')
    page.goto(BASE+'/#skills');page.reload();page.wait_for_load_state('networkidle')
    for name in ['计算机基础','Python','数据结构与算法','人工智能','科研实践']:
        control=page.get_by_label(name+'自评等级',exact=True);expect(control).to_be_enabled();control.select_option('1');expect(control).to_have_value('1')
    hidden(True);expect(card('AI 架构师')).to_contain_text('当前线索满足 2 / 3 项')
    page.get_by_role('button',name='检查并记录发现',exact=True).click();expect(page.locator('.hidden-notice')).to_contain_text('1 个首次发现')
    expect(card('科研探索者')).to_contain_text('已记录首次发现')
    card('科研探索者').locator('.hidden-evidence summary').click();expect(card('科研探索者').locator('.hidden-evidence')).to_contain_text('research')
    page.get_by_role('button',name='探索方向：科研探索者',exact=True).click();expect(page.locator('.hidden-current')).to_contain_text('科研探索者')
    page.goto(BASE+'/#skills');page.reload();page.wait_for_load_state('networkidle');page.get_by_label('Python自评等级',exact=True).select_option('2');expect(page.get_by_label('Python自评等级',exact=True)).to_have_value('2')
    hidden(True);expect(card('AI 架构师')).to_contain_text('条件满足，尚未记录');expect(page.get_by_role('button',name='探索方向：AI 架构师',exact=True)).to_be_disabled()
    page.get_by_role('button',name='检查并记录发现',exact=True).click();expect(page.locator('.hidden-notice')).to_contain_text('1 个首次发现')
    evidence=page.request.get(BASE+'/api/hidden-careers').json()['items'][0]['discovery']
    page.get_by_role('button',name='探索方向：AI 架构师',exact=True).click();expect(page.locator('.hidden-current')).to_contain_text('AI 架构师')
    record('thresholds-recorded-evidence-and-explicit-switch')
    page.get_by_role('button',name='拒绝方向：AI 架构师',exact=True).click();expect(page.locator('.hidden-current')).to_contain_text('尚未选择')
    expect(card('AI 架构师')).to_contain_text('已拒绝')
    page.get_by_role('button',name='检查并记录发现',exact=True).click();expect(page.locator('.hidden-notice')).to_contain_text('没有新的首次发现');expect(card('AI 架构师')).to_contain_text('已拒绝')
    page.reload();page.wait_for_load_state('networkidle');hidden();expect(card('AI 架构师')).to_contain_text('已拒绝')
    page.get_by_role('button',name='恢复方向：AI 架构师',exact=True).click();expect(page.get_by_role('button',name='探索方向：AI 架构师',exact=True)).to_be_enabled()
    page.get_by_role('button',name='探索方向：AI 架构师',exact=True).click();expect(page.locator('.hidden-current')).to_contain_text('AI 架构师')
    record('reject-persists-across-check-and-reload-explicit-reopen')
    page.get_by_role('button',name='关联隐藏技能：创业者',exact=True).click();dialog=page.get_by_role('dialog');dialog.get_by_label('隐藏关联技能 1',exact=True).select_option('computer');dialog.get_by_label('隐藏关联技能 2',exact=True).select_option('python');dialog.get_by_role('button',name='保存隐藏关联',exact=True).click();expect(dialog).to_have_count(0)
    page.get_by_role('button',name='检查并记录发现',exact=True).click();expect(page.locator('.hidden-notice')).to_contain_text('1 个首次发现')
    page.get_by_role('button',name='探索方向：创业者',exact=True).click();expect(page.locator('.hidden-current')).to_contain_text('创业者')
    page.get_by_role('button',name='关联隐藏技能：AI 架构师',exact=True).click();dialog=page.get_by_role('dialog');dialog.get_by_label('隐藏关联技能 1',exact=True).select_option('computer');dialog.get_by_role('button',name='保存隐藏关联',exact=True).click();expect(dialog).to_have_count(0)
    assert page.request.get(BASE+'/api/hidden-careers').json()['items'][0]['discovery']==evidence
    page.screenshot(path=str(OUT/'discovered-desktop.png'),full_page=True);record('explicit-entrepreneur-binding-and-immutable-first-evidence')
    page.goto(BASE+'/#skills');page.reload();page.wait_for_load_state('networkidle')
    for name in ['科研实践','人工智能','数据结构与算法','Python','计算机基础']:
        control=page.get_by_label(name+'自评等级',exact=True);control.select_option('0');expect(control).to_have_value('0')
    hidden(True);expect(page.locator('.hidden-current')).to_contain_text('创业者 · 当前条件已变化');expect(card('AI 架构师')).to_contain_text('历史发现仍保留')
    page.get_by_role('button',name='停止探索：创业者',exact=True).click();expect(page.locator('.hidden-current')).to_contain_text('尚未选择');expect(page.get_by_role('button',name='探索方向：创业者',exact=True)).to_be_disabled()
    state=page.request.get(BASE+'/api/hidden-careers').json();assert state['items'][0]['discovery']==evidence
    ordinary_after=page.request.get(BASE+'/api/careers').json();assert ordinary_after['activeKeys']==ordinary['activeKeys'];assert ordinary_after['revision']==ordinary['revision']
    current=page.request.get(BASE+'/api/dashboard').json()['stats'];assert current['exp']==initial['exp'] and current['coins']==initial['coins']
    record('level-regression-keeps-history-no-invalid-reactivation-and-no-ordinary-side-effects')
    page.get_by_role('button',name='关联隐藏技能：AI 架构师',exact=True).click();dialog=page.get_by_role('dialog');dialog.get_by_label('隐藏关联技能 1',exact=True).select_option('research')
    second=context.new_page();second.goto(BASE+'/#careers');second.wait_for_load_state('networkidle');second.get_by_role('tab',name='隐藏探索',exact=True).click();second.get_by_role('button',name='关联隐藏技能：创业者',exact=True).click();second.get_by_role('dialog').get_by_label('隐藏关联技能 2',exact=True).select_option('');second.get_by_role('dialog').get_by_role('button',name='保存隐藏关联',exact=True).click();expect(second.get_by_role('dialog')).to_have_count(0);second.close()
    dialog.get_by_role('button',name='保存隐藏关联',exact=True).click();expect(dialog.get_by_role('alert')).to_contain_text('其他页面更新');expect(dialog.get_by_label('隐藏关联技能 1',exact=True)).to_have_value('research');page.screenshot(path=str(OUT/'conflict-desktop.png'),full_page=True);dialog.get_by_role('button',name='取消',exact=True).click()
    page.reload();page.wait_for_load_state('networkidle');hidden()
    page.get_by_role('button',name='隐藏探索历史',exact=True).click();dialog=page.get_by_role('dialog');expect(dialog).to_be_visible();expect(dialog).to_contain_text('首次发现证据共 3 条');dialog.locator('.hidden-version').first.locator('summary').click();page.screenshot(path=str(OUT/'history-desktop.png'),full_page=True);page.get_by_role('button',name='关闭弹窗',exact=True).click()
    exported=page.request.get(BASE+'/api/export').json();assert len(exported['tables']['hidden_career_records'])==3
    page.screenshot(path=str(OUT/'regressed-desktop.png'),full_page=True);record('version-conflict-audit-history-and-export')
    page.set_viewport_size({'width':390,'height':844});page.reload();page.wait_for_load_state('networkidle');hidden();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(OUT/'clues-mobile.png'),full_page=True)
    card('AI 架构师').locator('.hidden-evidence summary').click();page.screenshot(path=str(OUT/'evidence-mobile.png'),full_page=True)
    page.get_by_role('button',name='关联隐藏技能：创业者',exact=True).click();dialog=page.get_by_role('dialog');dialog.get_by_role('button',name='保存隐藏关联',exact=True).scroll_into_view_if_needed();expect(dialog.get_by_role('button',name='保存隐藏关联',exact=True)).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(OUT/'binding-mobile.png'),full_page=True);page.keyboard.press('Escape');expect(dialog).to_have_count(0)
    record('mobile-clues-evidence-binding-and-keyboard')
    assert not errors,errors
    assert rejected==[{'url':BASE+'/api/hidden-careers/preferences','status':409}],rejected
    assert console_errors==['Failed to load resource: the server responded with a status of 409 (Conflict)'],console_errors
    result={'status':'passed','checks':checks,'pageErrors':errors,'expectedRejectedRequests':rejected,'consoleErrors':console_errors,'unexpectedConsoleErrors':[],'source':'isolated SQLite, no formal writes or model calls'}
    (OUT/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False));browser.close()
