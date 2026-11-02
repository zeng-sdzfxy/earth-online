"""G005 acceptance: every write uses the isolated 3157 account."""
import json, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3157'
OUT=Path('artifacts/g005/browser');OUT.mkdir(parents=True,exist_ok=True)
for attempt in range(100):
    try: urllib.request.urlopen(BASE+'/api/health',timeout=1).close();break
    except OSError:
        if attempt==99:raise
        time.sleep(.4)
expect.set_options(timeout=30000)
checks=[]
def record(value):
    checks.append(value)
    print(value,flush=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    context=browser.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce')
    page=context.new_page();errors=[];console_errors=[];rejected_responses=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:rejected_responses.append({'url':r.url,'status':r.status}) if r.status>=400 else None)
    page.on('console',lambda m:console_errors.append(m.text) if m.type=='error' else None)
    page.goto(BASE+'/#skills');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Skill-tree-preview-2026')
    page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.wait_for_function("!document.querySelector('input[type=password]')")
    page.goto(BASE+'/#skills');page.reload();page.wait_for_load_state('networkidle')
    expect(page.locator('.skill-card')).to_have_count(5)
    initial=page.request.get(BASE+'/api/dashboard').json()
    assert initial['stats']['level']==10 and initial['skillTreeRevision']==0
    page.get_by_role('button',name='配置历史',exact=True).click()
    expect(page.get_by_role('dialog')).to_contain_text('还没有编辑记录')
    page.get_by_role('button',name='关闭弹窗',exact=True).click()
    record('original-five-nodes-and-empty-history')
    def add(name,key,dependencies=()):
        page.get_by_role('button',name='新增技能',exact=True).click()
        dialog=page.get_by_role('dialog')
        dialog.get_by_label('技能名称',exact=True).fill(name)
        dialog.get_by_label('技能标识',exact=True).fill(key)
        dialog.get_by_label('学习说明',exact=True).fill('只用于隔离浏览器验收')
        for text in dependencies:dialog.get_by_role('checkbox',name=text).check()
        dialog.get_by_role('button',name='保存技能',exact=True).click()
        expect(dialog).to_have_count(0)
    add('写作','writing')
    add('研究笔记','research_notes',['计算机基础','写作'])
    expect(page.locator('.skill-card')).to_have_count(7)
    notes=page.locator('.skill-card').filter(has=page.get_by_role('heading',name='研究笔记',exact=True))
    expect(notes).to_contain_text('前置：计算机基础、写作')
    expect(page.get_by_label('研究笔记自评等级',exact=True)).to_be_disabled()
    record('create-independent-branch-and-multiple-prerequisites')
    page.get_by_label('计算机基础自评等级',exact=True).select_option('1')
    expect(page.get_by_label('Python自评等级',exact=True)).to_be_enabled()
    page.get_by_label('写作自评等级',exact=True).select_option('1')
    expect(page.get_by_label('研究笔记自评等级',exact=True)).to_be_enabled()
    page.get_by_label('研究笔记自评等级',exact=True).select_option('2')
    expect(page.get_by_label('研究笔记自评等级',exact=True)).to_have_value('2')
    page.get_by_role('button',name='编辑技能：计算机基础',exact=True).click()
    dialog=page.get_by_role('dialog')
    assert dialog.get_by_label('技能标识',exact=True).get_attribute('readonly') is not None
    dialog.get_by_role('checkbox',name='科研实践').check()
    dialog.get_by_role('button',name='保存技能',exact=True).click()
    expect(dialog.get_by_role('alert')).to_contain_text('循环')
    assert dialog.get_by_role('checkbox',name='科研实践').is_checked()
    page.screenshot(path=str(OUT/'cycle-desktop.png'),full_page=True)
    dialog.get_by_role('button',name='取消',exact=True).click()
    record('cycle-rejected-and-input-retained')
    page.get_by_role('button',name='编辑技能：写作',exact=True).click()
    dialog=page.get_by_role('dialog')
    dialog.get_by_role('checkbox',name='人工智能').check()
    dialog.get_by_role('button',name='保存技能',exact=True).click()
    expect(dialog.get_by_role('alert')).to_contain_text('已有熟练度')
    dialog.get_by_role('checkbox',name='人工智能').uncheck()
    dialog.get_by_label('技能名称',exact=True).fill('实践写作')
    dialog.get_by_role('button',name='保存技能',exact=True).click()
    expect(dialog).to_have_count(0)
    expect(page.get_by_label('实践写作自评等级',exact=True)).to_have_value('1')
    expect(page.get_by_label('研究笔记自评等级',exact=True)).to_have_value('2')
    record('edit-protects-progress-and-preserves-stable-key')
    page.get_by_role('button',name='配置历史',exact=True).click()
    dialog=page.get_by_role('dialog');expect(dialog.locator('.skill-version')).to_have_count(3)
    dialog.locator('.skill-version').last.locator('summary').click()
    expect(dialog.locator('.skill-version').last).to_contain_text('写作')
    page.screenshot(path=str(OUT/'history-desktop.png'),full_page=True)
    dialog.get_by_role('button',name='关闭弹窗',exact=True).click()
    record('immutable-history-snapshots')
    # Two real tabs edit the same base version. Later stale save must not overwrite.
    page.get_by_role('button',name='编辑技能：计算机基础',exact=True).click()
    page.get_by_role('dialog').get_by_label('学习说明',exact=True).fill('旧页面的未保存输入')
    second=context.new_page();second.goto(BASE+'/#skills');second.wait_for_load_state('networkidle')
    second.get_by_role('button',name='编辑技能：实践写作',exact=True).click()
    second.get_by_role('dialog').get_by_label('学习说明',exact=True).fill('来自另一页面的新版本')
    second.get_by_role('dialog').get_by_role('button',name='保存技能',exact=True).click()
    expect(second.get_by_role('dialog')).to_have_count(0)
    second.close()
    page.get_by_role('dialog').get_by_role('button',name='保存技能',exact=True).click()
    expect(page.get_by_role('dialog').get_by_role('alert')).to_contain_text('其他页面更新')
    expect(page.get_by_role('dialog').get_by_label('学习说明',exact=True)).to_have_value('旧页面的未保存输入')
    page.screenshot(path=str(OUT/'conflict-desktop.png'),full_page=True)
    page.get_by_role('dialog').get_by_role('button',name='取消',exact=True).click()
    page.reload();page.wait_for_load_state('networkidle')
    state=page.request.get(BASE+'/api/dashboard').json()
    assert state['skillTreeRevision']==4
    assert next(s for s in state['skills'] if s['key']=='writing')['description']=='来自另一页面的新版本'
    assert state['stats']['exp']==initial['stats']['exp'] and state['stats']['coins']==initial['stats']['coins']
    export=page.request.get(BASE+'/api/export').json()
    assert len(export['tables']['skill_tree_versions'])==4
    record('two-tab-conflict-refresh-export-and-no-rewards')
    page.screenshot(path=str(OUT/'tree-desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.reload();page.wait_for_load_state('networkidle')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(OUT/'tree-mobile.png'),full_page=True)
    page.get_by_role('button',name='新增技能',exact=True).click()
    page.get_by_role('dialog').get_by_label('技能名称',exact=True).fill('摄影练习')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(OUT/'editor-mobile.png'),full_page=True)
    page.get_by_role('dialog').get_by_role('button',name='保存技能',exact=True).scroll_into_view_if_needed()
    expect(page.get_by_role('dialog').get_by_role('button',name='保存技能',exact=True)).to_be_visible()
    page.screenshot(path=str(OUT/'editor-actions-mobile.png'),full_page=True)
    page.keyboard.press('Escape');expect(page.get_by_role('dialog')).to_have_count(0)
    record('mobile-tree-editor-and-keyboard-close')
    assert not errors,errors
    assert rejected_responses==[{'url':BASE+'/api/skills/tree/configuration','status':status} for status in [400,400,409]],rejected_responses
    expected_console=['Failed to load resource: the server responded with a status of 400 (Bad Request)']*2+['Failed to load resource: the server responded with a status of 409 (Conflict)']
    assert console_errors==expected_console,console_errors
    result={'status':'passed','checks':checks,'pageErrors':errors,'consoleErrors':console_errors,'expectedRejectedRequests':rejected_responses,'unexpectedConsoleErrors':[],'source':'isolated SQLite, no formal writes or external model'}
    (OUT/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False));browser.close()
