"""G005-02: only isolated 3158 receives test writes."""
import json,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3158';OUT=Path('artifacts/careers/browser');OUT.mkdir(parents=True,exist_ok=True)
for attempt in range(100):
    try:urllib.request.urlopen(BASE+'/api/health',timeout=1).close();break
    except OSError:
        if attempt==99:raise
        time.sleep(.4)
expect.set_options(timeout=30000)
checks=[]
def record(value):checks.append(value);print(value,flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True);context=browser.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce');page=context.new_page()
    errors=[];console_errors=[];bad_responses=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:console_errors.append(m.text) if m.type=='error' else None)
    page.on('response',lambda r:bad_responses.append({'url':r.url,'status':r.status}) if r.status>=400 else None)
    page.goto(BASE+'/#careers');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Career-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.wait_for_function("!document.querySelector('input[type=password]')");page.goto(BASE+'/#careers');page.reload();page.wait_for_load_state('networkidle')
    expect(page.locator('.career-card')).to_have_count(4)
    expect(page.locator('.career-intro')).to_contain_text('还没有关注的路线')
    expect(page.locator('.career-notice')).to_contain_text('不代表就业能力、专业认证或执业资格')
    page.get_by_role('button',name='路线历史',exact=True).click();expect(page.get_by_role('dialog')).to_contain_text('还没有保存记录');page.get_by_role('button',name='关闭弹窗',exact=True).click()
    initial=page.request.get(BASE+'/api/dashboard').json()['stats']
    page.screenshot(path=str(OUT/'empty-desktop.png'),full_page=True)
    record('four-templates-empty-state-and-professional-boundary')
    for name in ['程序员','教师','工程师']:
        page.get_by_role('button',name='关注路线：'+name,exact=True).click();expect(page.get_by_role('button',name='取消关注：'+name,exact=True)).to_be_visible()
    expect(page.get_by_role('button',name='关注路线：医生',exact=True)).to_be_disabled()
    page.get_by_role('button',name='取消关注：程序员',exact=True).click();expect(page.get_by_role('button',name='关注路线：程序员',exact=True)).to_be_visible()
    page.get_by_role('button',name='关注路线：医生',exact=True).click();expect(page.get_by_role('button',name='取消关注：医生',exact=True)).to_be_visible()
    for name in ['教师','工程师','医生']:
        page.get_by_role('button',name='取消关注：'+name,exact=True).click();expect(page.get_by_role('button',name='关注路线：'+name,exact=True)).to_be_visible()
    expect(page.locator('.career-intro')).to_contain_text('还没有关注的路线')
    record('multi-select-cap-switch-and-clear')
    teacher=page.locator('.career-card').filter(has=page.get_by_role('heading',name='教师',exact=True))
    expect(teacher).to_contain_text('待关联技能')
    page.get_by_role('button',name='配置路线：教师',exact=True).click();dialog=page.get_by_role('dialog')
    dialog.get_by_label('关联技能 1',exact=True).select_option('computer');dialog.get_by_label('关联技能 2',exact=True).select_option('python')
    dialog.get_by_role('button',name='保存路线',exact=True).click();expect(dialog).to_have_count(0)
    expect(teacher).to_contain_text('学习要求已达标 0 / 2 项')
    page.goto(BASE+'/#skills');page.reload();page.wait_for_load_state('networkidle')
    page.get_by_label('计算机基础自评等级',exact=True).select_option('1');expect(page.get_by_label('Python自评等级',exact=True)).to_be_enabled()
    page.get_by_label('Python自评等级',exact=True).select_option('1');expect(page.get_by_label('Python自评等级',exact=True)).to_have_value('1')
    page.goto(BASE+'/#careers');page.reload();page.wait_for_load_state('networkidle');expect(teacher).to_contain_text('学习要求已达标 2 / 2 项')
    record('explicit-binding-and-live-self-reported-progress')
    page.get_by_role('button',name='自定义路线',exact=True).click();dialog=page.get_by_role('dialog')
    dialog.get_by_label('路线名称',exact=True).fill('产品设计探索');dialog.get_by_label('方向说明',exact=True).fill('探索需求表达与小型实践')
    dialog.get_by_label('探索建议',exact=True).fill('记录一个使用问题\n画出一个草图')
    dialog.get_by_label('关联技能 1',exact=True).select_option('computer');dialog.get_by_label('目标等级 1',exact=True).select_option('2')
    dialog.get_by_role('button',name='添加学习要求',exact=True).click();dialog.get_by_label('要求名称 2',exact=True).fill('需求记录')
    dialog.get_by_label('关联技能 2',exact=True).select_option('python')
    dialog.get_by_role('button',name='保存路线',exact=True).click();expect(dialog).to_have_count(0)
    custom=page.locator('.career-card').filter(has=page.get_by_role('heading',name='产品设计探索',exact=True));expect(custom).to_contain_text('学习要求已达标 1 / 2 项')
    page.get_by_role('button',name='关注路线：产品设计探索',exact=True).click();expect(page.get_by_role('button',name='取消关注：产品设计探索',exact=True)).to_be_visible()
    page.get_by_role('button',name='配置路线：产品设计探索',exact=True).click();dialog=page.get_by_role('dialog')
    dialog.get_by_label('路线名称',exact=True).fill('产品实践路线');dialog.get_by_label('目标等级 1',exact=True).select_option('1')
    dialog.get_by_role('button',name='保存路线',exact=True).click();expect(dialog).to_have_count(0)
    custom=page.locator('.career-card').filter(has=page.get_by_role('heading',name='产品实践路线',exact=True));expect(custom).to_contain_text('学习要求已达标 2 / 2 项')
    record('custom-route-edit-and-learning-requirements')
    page.get_by_role('button',name='配置路线：产品实践路线',exact=True).click();dialog=page.get_by_role('dialog');dialog.get_by_label('方向说明',exact=True).fill('旧页未保存说明')
    second=context.new_page();second.goto(BASE+'/#careers');second.wait_for_load_state('networkidle')
    second.get_by_role('button',name='配置路线：产品实践路线',exact=True).click();second.get_by_role('dialog').get_by_label('方向说明',exact=True).fill('另一页面的新说明')
    second.get_by_role('dialog').get_by_role('button',name='保存路线',exact=True).click();expect(second.get_by_role('dialog')).to_have_count(0);second.close()
    dialog.get_by_role('button',name='保存路线',exact=True).click();expect(dialog.get_by_role('alert')).to_contain_text('其他页面更新');expect(dialog.get_by_label('方向说明',exact=True)).to_have_value('旧页未保存说明')
    page.screenshot(path=str(OUT/'conflict-desktop.png'),full_page=True);dialog.get_by_role('button',name='取消',exact=True).click()
    page.reload();page.wait_for_load_state('networkidle');expect(custom).to_contain_text('另一页面的新说明')
    record('two-tab-conflict-keeps-input-and-new-version')
    page.get_by_role('button',name='路线历史',exact=True).click();dialog=page.get_by_role('dialog')
    expect(dialog).to_be_visible()
    history_count=len(page.request.get(BASE+'/api/careers/history').json())
    assert history_count>3
    expect(dialog.locator('.career-version')).to_have_count(history_count)
    dialog.locator('.career-version').first.locator('summary').click();expect(dialog).to_contain_text('当时关注：产品实践路线')
    page.screenshot(path=str(OUT/'history-desktop.png'),full_page=True);page.get_by_role('button',name='关闭弹窗',exact=True).click()
    export=page.request.get(BASE+'/api/export').json();assert len(export['tables']['career_versions'])>3
    current=page.request.get(BASE+'/api/dashboard').json()['stats'];assert current['exp']==initial['exp'] and current['coins']==initial['coins']
    page.screenshot(path=str(OUT/'routes-desktop.png'),full_page=True);record('history-export-and-no-extra-rewards')
    page.set_viewport_size({'width':390,'height':844});page.reload();page.wait_for_load_state('networkidle')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(OUT/'routes-mobile.png'),full_page=True)
    page.get_by_role('button',name='配置路线：教师',exact=True).click();dialog=page.get_by_role('dialog');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    dialog.get_by_role('button',name='保存路线',exact=True).scroll_into_view_if_needed();expect(dialog.get_by_role('button',name='保存路线',exact=True)).to_be_visible();page.screenshot(path=str(OUT/'binding-mobile.png'),full_page=True)
    page.keyboard.press('Escape');expect(dialog).to_have_count(0);record('mobile-routes-editor-and-keyboard')
    assert not errors,errors
    assert bad_responses==[{'url':BASE+'/api/careers','status':409}],bad_responses
    assert console_errors==['Failed to load resource: the server responded with a status of 409 (Conflict)'],console_errors
    result={'status':'passed','checks':checks,'pageErrors':errors,'expectedRejectedRequests':bad_responses,'consoleErrors':console_errors,'unexpectedConsoleErrors':[],'source':'isolated SQLite, no formal writes or external model'}
    (OUT/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False));browser.close()
