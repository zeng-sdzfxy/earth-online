from browser_ready import wait_for_isolated_server
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3101'
out=Path('artifacts/system-browser');out.mkdir(parents=True,exist_ok=True)
wait_for_isolated_server(BASE)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    context=browser.new_context(viewport={'width':1440,'height':1100},reduced_motion='reduce')
    page=context.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept('今天时间减少，请调整任务') if d.type=='prompt' else d.accept())
    page.goto(BASE);page.wait_for_load_state('networkidle')
    status=context.request.get(BASE+'/api/auth/status').json()
    if not status['initialized']:
        page.get_by_label('宿主昵称').fill('金手指验收宿主')
        page.get_by_label('访问密码').fill('System-test-password-2026')
        page.get_by_label('确认密码').fill('System-test-password-2026')
        page.get_by_role('button',name='启动我的成长旅程').click()
    else:
        page.get_by_label('访问密码').fill('System-test-password-2026')
        page.get_by_role('button',name='进入指挥中心').click()
    page.goto(BASE+'/#system');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='宿主，欢迎进入系统。')).to_be_visible(timeout=15000)
    page.wait_for_load_state('networkidle')
    state=context.request.get(BASE+'/api/system/state').json()
    if not state['profile']['assessment']:
        expect(page.get_by_role('heading',name='进入宿主初始化能力评估阶段')).to_be_visible()
        expect(page.get_by_role('heading',name='宿主初始化问答')).to_be_visible()
        page.screenshot(path=str(out/'questionnaire.png'),full_page=True)
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        page.screenshot(path=str(out/'questionnaire-mobile.png'),full_page=True)
        page.set_viewport_size({'width':1440,'height':1100})
        page.get_by_label('你当前的背景').fill('正在学习编程的初学者')
        page.get_by_label('你希望靠近的方向').fill('完成一个软件项目')
        page.get_by_label('兴趣与愿意探索的领域').fill('编程和人工智能')
        page.get_by_role('button',name='保存并继续问答').click()
        for stage in [['learning','math','language'],['professional','execution','decision'],['fitness','social','emotional','finance','mindset']]:
            for key in stage:
                for index in range(1,4): page.get_by_label(f'{key}_{index}',exact=True).select_option('2')
                page.get_by_label(f'{key}_evidence',exact=True).fill('我最近完成了一次具体练习，先拆分步骤，再保存作品并核对结果，遇到困难后记录原因与改进。')
            if stage[-1]!='mindset': page.get_by_role('button',name='保存并继续问答',exact=True).click()
            else: page.get_by_role('button',name='提交问答，开始系统分析',exact=True).click()
    expect(page.get_by_role('heading',name='进入天赋觉醒阶段')).to_be_visible(timeout=15000)
    expect(page.get_by_role('heading',name='【基础天赋面板】')).to_be_visible(timeout=15000)
    page.wait_for_load_state('networkidle')
    page.screenshot(path=str(out/'awakening-stage.png'),full_page=True)
    canvas=page.get_by_role('img',name='T站姿全息人体，可拖动旋转与滚轮缩放')
    expect(canvas).to_be_visible()
    box=canvas.bounding_box();page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);page.mouse.down();page.mouse.move(box['x']+box['width']/2+110,box['y']+box['height']/2,steps=15);page.mouse.up()
    page.get_by_role('button',name='复位人体视角').click()
    page.get_by_role('button',name='开始自转').click()
    page.get_by_role('button',name='暂停自转').click()
    if page.get_by_role('button',name='开启天赋觉醒').count():
        page.get_by_role('button',name='开启天赋觉醒').click()
    expect(page.get_by_role('dialog')).to_be_visible()
    page.get_by_role('button',name='收下结果，继续成长').click(timeout=15000)
    expect(page.locator('.talent-panel h2')).to_be_visible()
    talent=context.request.get(BASE+'/api/system/state').json()['profile']['talent']
    context.request.post(BASE+'/api/system/awaken',data={})
    assert context.request.get(BASE+'/api/system/state').json()['profile']['talent']==talent
    page.goto(BASE+'/#goals');page.wait_for_load_state('networkidle')
    if page.get_by_role('button',name='我确认这条主线').count():page.get_by_role('button',name='我确认这条主线').click()
    expect(page.get_by_text('宿主已确认',exact=True)).to_be_visible()
    page.goto(BASE+'/#tasks');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='系统，发布今日任务',exact=True).click()
    expect(page.locator('.system-quest-panel .task-row').first).to_be_visible()
    count=page.locator('.system-quest-panel .task-row').count()
    page.get_by_role('button',name='系统，发布今日任务',exact=True).click()
    expect(page.locator('.system-quest-panel .task-row')).to_have_count(count)
    rows=page.locator('.system-quest-panel .task-row')
    if not rows.first.get_attribute('class').endswith('is-complete'):
        rows.first.locator('.task-check').click()
    expect(rows.first).to_have_class('task-row is-complete')
    done=context.request.get(BASE+'/api/dashboard').json()['stats']['exp']
    page.get_by_role('button',name='请求调整任务',exact=True).click()
    expect(page.locator('.system-quest-panel .task-row.is-complete')).to_have_count(1)
    assert context.request.get(BASE+'/api/dashboard').json()['stats']['exp']==done
    page.goto(BASE+'/#goals');page.wait_for_load_state('networkidle')
    original=context.request.get(BASE+'/api/system/state').json()['profile']
    old_goal=original['goalId']
    page.get_by_role('button',name='请求系统复盘主线',exact=True).click()
    expect(page.get_by_role('heading',name='调整后的项目路线')).to_be_visible(timeout=15000)
    proposal=context.request.get(BASE+'/api/system/state').json()['profile']
    assert proposal['routeStatus']=='pending' and proposal['goalId']==old_goal
    assert next(g for g in context.request.get(BASE+'/api/dashboard').json()['goals'] if g['id']==old_goal)['status']=='active'
    page.get_by_role('button',name='拒绝这次调整',exact=True).click()
    expect(page.get_by_text('宿主已确认',exact=True)).to_be_visible()
    assert context.request.get(BASE+'/api/system/state').json()['profile']['goalId']==old_goal
    page.get_by_role('button',name='请求系统复盘主线',exact=True).click()
    expect(page.get_by_role('button',name='拒绝这次调整',exact=True)).to_be_visible()
    replacement=context.request.get(BASE+'/api/system/state').json()['profile']
    assert replacement['routeProposalId']!=proposal['routeProposalId']
    assert context.request.post(BASE+'/api/system/route/approve',data={'proposalId':proposal['routeProposalId']}).status==409
    page.get_by_role('button',name='我确认这条主线',exact=True).click()
    expect(page.get_by_text('宿主已确认',exact=True)).to_be_visible()
    approved=context.request.get(BASE+'/api/system/state').json()['profile']
    assert approved['goalId']!=old_goal
    goals=context.request.get(BASE+'/api/dashboard').json()['goals']
    assert len(goals)==2
    assert next(g for g in goals if g['id']==old_goal)['status']=='paused'
    assert next(g for g in goals if g['id']==approved['goalId'])['status']=='active'
    assert context.request.post(BASE+'/api/system/route/approve',data={'proposalId':replacement['routeProposalId']}).ok
    assert len(context.request.get(BASE+'/api/dashboard').json()['goals'])==2
    exported=context.request.get(BASE+'/api/export').json()['tables']
    assert len(exported['route_proposals'])==2
    assert {r['status'] for r in exported['route_proposals']}=={'rejected','approved'}
    assert json.loads(exported['system_profiles'][0]['assessment_json'])['route']==original['assessment']['route']
    assert context.request.get(BASE+'/api/dashboard').json()['stats']['exp']==done
    page.screenshot(path=str(out/'host-awakening.png'),full_page=True)
    page.locator('.sidebar nav').get_by_role('button',name='奖励商店').click()
    expect(page.get_by_role('heading',name='功能封印中')).to_be_visible()
    assert context.request.post(BASE+'/api/rewards',data={'title':'越权','cost':1}).status==403
    page.screenshot(path=str(out/'sealed-shop.png'),full_page=True)
    page.locator('.sidebar nav').get_by_role('button',name='系统核心').click()
    page.goto(BASE+'/#system');page.wait_for_load_state('networkidle')
    page.locator('.system-dialogue input').fill('系统，发布今日任务')
    page.get_by_role('button',name='向系统发送消息').click()
    page.wait_for_timeout(500)
    assert context.request.get(BASE+'/api/dashboard').json()['stats']['exp']==done
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=str(out/'host-mobile.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),'mobile overflow'
    page.reload();page.wait_for_load_state('networkidle')
    expect(page.locator('.talent-panel h2')).to_be_visible()
    assert context.request.get(BASE+'/api/system/state').json()['profile']['goalId']==approved['goalId']
    assert context.request.post(BASE+'/api/auth/logout',data={}).ok
    page.reload();page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码').fill('System-test-password-2026')
    page.get_by_role('button',name='进入指挥中心').click()
    expect(page.locator('.talent-panel h2')).to_be_visible()
    assert page.get_by_role('heading',name='进入天赋觉醒阶段').count()==0
    assert context.request.get(BASE+'/api/system/state').json()['profile']['talent']==talent
    fallback=context.new_page()
    fallback.add_init_script("const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args)}")
    fallback.on('pageerror',lambda e:errors.append(str(e)))
    fallback.goto(BASE+'/#system');fallback.wait_for_load_state('networkidle')
    expect(fallback.get_by_role('img',name='T站姿人体二维兼容视图')).to_be_visible()
    expect(fallback.get_by_role('heading',name='【基础天赋面板】')).to_be_visible()
    fallback.screenshot(path=str(out/'fallback.png'),full_page=True)
    fallback.close()
    assert not errors,errors
    result={'status':'passed','transport':'isolated-test-not-real-model','flows':['questionnaire-draft','11-attribute-assessment','3d-drag-reset-pause','persistent-awakening','route-consent','daily-deduplication','completion','adjustment-retains-completed','sealed-shop-api','chat-publish','mobile-layout','reload','route-review-pending','route-reject','route-repropose','stale-route-rejected','route-approve-idempotent','old-goal-and-assessment-preserved','webgl-fallback','stage-guidance','login-restores-stage'],'pageErrors':errors}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False));browser.close()
