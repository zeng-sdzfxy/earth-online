from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json

out=Path('artifacts/a003/browser');out.mkdir(parents=True,exist_ok=True)
base='http://127.0.0.1:3117'
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1050});errors=[];checks=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'/#decision');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Decision-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    expect(page.get_by_role('heading',name='功能封印中')).to_be_visible();assert page.request.get(base+'/api/decisions').status==403;checks.append('lv-one-sealed-in-ui-and-http')
    assert page.request.post(base+'/_test/unlock').status==200
    page.reload();page.wait_for_load_state('networkidle');expect(page.get_by_role('heading',name='把选择看清，再决定。')).to_be_visible();checks.append('lv20-unlock')
    expect(page.get_by_text('还没有保存的分析。',exact=False)).to_be_visible()
    def fill(question):
        page.get_by_label('选择问题',exact=True).fill(question)
        page.get_by_label('方案1名称',exact=True).fill('项目实践');page.get_by_label('方案1说明',exact=True).fill('完成一个小项目，按问题补基础')
        page.get_by_label('方案2名称',exact=True).fill('系统课程');page.get_by_label('方案2说明',exact=True).fill('按课程结构学习，每周做练习')
        page.get_by_label('现实约束',exact=True).fill('每周五小时')
        page.get_by_label('考虑的时间范围',exact=True).fill('三个月学习，兼顾一年后的基础')
        page.get_by_label('你更看重什么',exact=True).fill('能坚持，能展示成果，保持选择余地')
    fill('接下来三个月如何学习？')
    for _ in range(3):page.get_by_role('button',name='添加候选方案',exact=True).click()
    expect(page.get_by_role('button',name='添加候选方案',exact=True)).not_to_be_visible()
    for n in [5,4,3]:page.get_by_role('button',name=f'移除方案 {n}',exact=True).click()
    checks.append('two-to-five-editable-options')
    page.get_by_role('button',name='开始比较方案',exact=True).click()
    expect(page.get_by_label('选择问题',exact=True)).to_be_disabled()
    expect(page.get_by_role('heading',name='方案比较',exact=True)).to_be_visible(timeout=15000)
    for label in ['优势','劣势','风险','长期影响']:expect(page.get_by_role('rowheader',name=label,exact=True)).to_be_visible()
    expect(page.get_by_role('heading',name='仍然不知道的事')).to_be_visible();expect(page.get_by_role('heading',name='建议成立的前提')).to_be_visible();checks.append('four-axes-assumptions-unknowns-conditions')
    listing=page.request.get(base+'/api/decisions').json()['items'];assert len(listing)==1
    decision_id=listing[0]['id'];first=page.request.get(base+'/api/decisions/'+decision_id).json()['versions'][0]
    repeated=page.request.post(base+'/api/decisions/analyze',data={**first['input'],'requestKey':first['requestKey']}).json();assert repeated['id']==first['id'];checks.append('cached-retry-no-duplicate')
    page.get_by_label('现实约束',exact=True).fill('每周两小时');page.get_by_role('button',name='按修改条件生成新版本').click()
    expect(page.get_by_role('status')).to_contain_text('V2 分析已保存');expect(page.locator('.decision-summary')).to_contain_text('每周两小时')
    page.get_by_label('查看分析版本',exact=True).select_option('1');expect(page.get_by_label('现实约束',exact=True)).to_have_value('每周五小时');expect(page.locator('.decision-summary')).to_contain_text('每周五小时');checks.append('version-input-and-result-retained')
    page.get_by_label('查看分析版本',exact=True).select_option('2')
    page.locator('.decision-result').screenshot(path=str(out/'desktop-result.png'))
    page.reload();page.wait_for_load_state('networkidle');page.locator('.decision-history-list button').first.click();expect(page.get_by_label('查看分析版本',exact=True)).to_have_value('2');checks.append('refresh-history')
    page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(350)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.locator('.decision-table-scroll').evaluate('(e)=>e.scrollWidth>e.clientWidth')
    page.locator('.decision-result').screenshot(path=str(out/'mobile-result.png'));checks.append('mobile-table-local-scroll')
    page.set_viewport_size({'width':1440,'height':1050});page.get_by_role('button',name='新建分析',exact=True).click();fill('模型故障时也应保留输入')
    page.get_by_role('button',name='开始比较方案',exact=True).click();expect(page.get_by_role('alert')).to_contain_text('暂时无法完成');expect(page.get_by_label('选择问题',exact=True)).to_have_value('模型故障时也应保留输入');assert len(page.request.get(base+'/api/decisions').json()['items'])==1;checks.append('failure-keeps-form-no-partial-history')
    page.get_by_label('选择问题',exact=True).fill('证据不足无法推荐时怎么办？');page.get_by_role('button',name='开始比较方案',exact=True).click();expect(page.get_by_role('heading',name='目前不足以推荐某个方案')).to_be_visible(timeout=15000);checks.append('no-forced-recommendation')
    state=page.request.get(base+'/api/dashboard').json();assert state['stats']['exp']==19000 and state['stats']['coins']==0 and not state['tasks'];checks.append('no-task-award-or-plan-write')
    export=page.request.get(base+'/api/export').json();assert len(export['tables']['decision_versions'])==3;assert not any(k in json.dumps(export) for k in ['password_hash','token_hash']);checks.append('versioned-export-no-auth')
    page.request.post(base+'/_test/model/off');page.reload();page.wait_for_load_state('networkidle');expect(page.get_by_text('系统模型未连接',exact=False)).to_be_visible();expect(page.get_by_role('button',name='开始比较方案',exact=True)).to_be_disabled();page.locator('.decision-history-list button').first.click();expect(page.get_by_role('heading',name='方案比较',exact=True)).to_be_visible();checks.append('offline-history-readable-generation-disabled')
    page.goto(base+'/#settings');page.wait_for_load_state('networkidle');page.get_by_role('textbox',name='新增记忆',exact=True).fill('希望长期保留的真实偏好（隔离示例）');page.get_by_role('button',name='添加待确认记忆').click()
    memory=page.get_by_role('article',name='记忆：希望长期保留的真实偏好（隔离示例）',exact=True);memory.locator('summary').click();memory.get_by_label('系统对话',exact=True).check();memory.get_by_label('有效期',exact=True).select_option('forever');memory.get_by_role('button',name='确认内容与用途').click();expect(memory).to_contain_text('已确认');expect(memory).to_contain_text('永久')
    page.reload();page.wait_for_load_state('networkidle');assert page.request.get(base+'/api/memories').json()['items'][0]['expires_at'] is None;expect(memory).to_contain_text('永久');checks.append('permanent-memory-confirm-and-reload')
    assert not errors,errors
    (out/'result.json').write_text(json.dumps({'status':'passed','checks':checks,'pageErrors':errors,'source':'isolated database and mock model; no formal writes'},ensure_ascii=False,indent=2),encoding='utf-8');browser.close()
print('Decision browser: '+str(len(checks))+' checks passed; pageErrors=0')
