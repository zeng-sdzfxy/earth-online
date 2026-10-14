"""Run only against an isolated acceptance database; never the personal space."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BROWSER_TEST_URL', 'http://127.0.0.1:3101')
if ':3000' in BASE:
    raise RuntimeError('Do not run automated setup against the personal preview.')
OUTPUT = Path('artifacts/browser')
OUTPUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 1050}, reduced_motion='reduce')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(BASE)
    page.wait_for_load_state('networkidle')
    page.screenshot(path=str(OUTPUT / 'initialization.png'), full_page=True)
    status = context.request.get(f'{BASE}/api/auth/status').json()
    if not status['initialized']:
        expect(page.get_by_role('heading', name='建立你的初始档案')).to_be_visible()
        page.get_by_label('宿主昵称').fill('验收探索者')
        page.get_by_label('访问密码').fill('Browser-test-passphrase-2026')
        page.get_by_label('确认密码').fill('Browser-test-passphrase-2026')
        page.get_by_role('button', name='启动我的成长旅程').click()
    else:
        page.get_by_label('访问密码').fill('Browser-test-passphrase-2026')
        page.get_by_role('button', name='进入指挥中心').click()
    expect(page.get_by_role('heading', name='欢迎回来，验收探索者。')).to_be_visible(timeout=15000)
    page.wait_for_load_state('networkidle')
    page.screenshot(path=str(OUTPUT / 'dashboard-empty.png'), full_page=True)

    def navigate(name):
        page.locator('.sidebar nav').get_by_role('button', name=name).click()

    def modal():
        return page.get_by_role('dialog')

    # Every run uses unique labels so a retained test database remains safe to reuse.
    import time
    suffix = str(int(time.time()))
    goal_title = f'完成一个可运行项目 {suffix}'
    task_title = f'学习 Python 30 分钟 {suffix}'
    reward_title = f'一杯验收饮品 {suffix}'
    navigate('人生主线')
    page.get_by_role('button', name='新建目标').click()
    modal().get_by_label('目标名称').fill(goal_title)
    modal().get_by_label('成功是什么样子？').fill('完成一个项目并记录使用反馈。')
    modal().get_by_role('button', name='保存目标').click()
    expect(page.get_by_role('heading', name=goal_title)).to_be_visible()

    navigate('任务日志')
    page.get_by_role('button', name='新建任务').click()
    modal().get_by_label('任务名称').fill(task_title)
    modal().get_by_label('任务类型').select_option('daily')
    modal().get_by_label('投入难度').select_option('normal')
    modal().get_by_label('成长方向').select_option('professional')
    modal().get_by_label('关联目标').select_option(label=goal_title)
    modal().get_by_role('button', name='保存任务').click()
    expect(page.get_by_text(task_title, exact=True)).to_be_visible()
    before = context.request.get(f'{BASE}/api/dashboard').json()
    page.get_by_role('button', name=f'完成：{task_title}', exact=True).click()
    expect(page.get_by_role('button', name=f'撤销：{task_title}', exact=True)).to_be_visible()
    after = context.request.get(f'{BASE}/api/dashboard').json()
    assert after['stats']['exp'] == before['stats']['exp'] + 30
    assert after['stats']['coins'] == before['stats']['coins'] + 10
    page.get_by_role('button', name=f'撤销：{task_title}', exact=True).click()
    expect(page.get_by_role('button', name=f'完成：{task_title}', exact=True)).to_be_visible()
    assert context.request.get(f'{BASE}/api/dashboard').json()['stats']['exp'] == before['stats']['exp']
    page.get_by_role('button', name=f'完成：{task_title}', exact=True).click()
    expect(page.get_by_role('button', name=f'撤销：{task_title}', exact=True)).to_be_visible()

    navigate('成长档案')
    page.get_by_role('button', name='记录新自评').click()
    modal().get_by_label('语言能力').fill('55')
    modal().get_by_label('专业能力').fill('60')
    modal().get_by_role('button', name='保存自评').click()
    expect(page.get_by_role('dialog')).not_to_be_visible()
    current = context.request.get(f'{BASE}/api/dashboard').json()
    assert next(a for a in current['attributes'] if a['key'] == 'language')['score'] == 55
    page.screenshot(path=str(OUTPUT / 'growth.png'), full_page=True)

    navigate('技能树')
    first = page.locator('.skill-card').first
    first.get_by_label('自评等级').select_option('1')
    expect(page.locator('.skill-card').nth(1).get_by_label('自评等级')).to_be_enabled()

    navigate('奖励商店')
    page.get_by_role('button', name='添加奖励').click()
    modal().get_by_label('奖励名称').fill(reward_title)
    modal().get_by_label('所需系统币').fill('10')
    modal().get_by_role('button', name='保存奖励').click()
    reward = page.locator('.reward-card').filter(has=page.get_by_role('heading', name=reward_title))
    expect(reward).to_be_visible()
    reward.get_by_role('button', name='兑换奖励').click()
    expect(page.locator('.history-row').filter(has_text=reward_title)).to_be_visible()

    for name in ['成就殿堂', '成长报告']:
        navigate(name)
        page.wait_for_load_state('networkidle')
    for label in ['日报', '周报', '月报']:
        page.get_by_role('button', name=label, exact=True).click()
        expect(page.locator('.report-summary')).to_be_visible()
    page.screenshot(path=str(OUTPUT / 'report.png'), full_page=True)

    page.locator('.sidebar').get_by_role('button', name='建议与反馈').click()
    page.get_by_label('具体内容').fill(f'浏览器验收反馈 {suffix}：希望长期保持文档更新。')
    page.get_by_role('button', name='保存反馈').click()
    expect(page.locator('.feedback-item').filter(has_text=suffix)).to_be_visible()
    exported = context.request.get(f'{BASE}/api/export').text()
    assert goal_title in exported and reward_title in exported
    assert 'password_hash' not in exported and 'token_hash' not in exported

    navigate('指挥中心')
    page.screenshot(path=str(OUTPUT / 'dashboard-desktop.png'), full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Desktop overflow'
    page.set_viewport_size({'width': 390, 'height': 844})
    page.screenshot(path=str(OUTPUT / 'dashboard-mobile.png'), full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Mobile overflow'
    page.get_by_role('button', name='打开导航').click()
    navigate('任务日志')
    page.get_by_role('button', name='新建任务').click()
    expect(modal()).to_be_visible()
    page.screenshot(path=str(OUTPUT / 'mobile-task-form.png'), full_page=True)
    page.keyboard.press('Escape')
    expect(modal()).not_to_be_visible()
    page.reload()
    page.wait_for_load_state('networkidle')
    expect(page.get_by_text(task_title, exact=True)).to_be_visible()

    page.get_by_role('button', name='打开导航').click()
    page.locator('.sidebar').get_by_role('button', name='系统设置').click()
    page.get_by_role('button', name='退出登录').click()
    expect(page.get_by_role('heading', name='欢迎回来，探索者')).to_be_visible()
    page.get_by_label('访问密码').fill('Browser-test-passphrase-2026')
    page.get_by_role('button', name='进入指挥中心').click()
    expect(page.locator('.app-shell')).to_be_visible()
    assert not errors, errors
    result = {'status': 'passed', 'base': BASE, 'desktop': '1440x1050', 'mobile': '390x844', 'consoleErrors': errors, 'flows': ['setup-login', 'goal', 'task-complete-undo', 'self-assessment', 'skill-prerequisite', 'reward-redemption', 'reports', 'feedback', 'private-export', 'mobile-dialog', 'reload', 'logout-login']}
    (OUTPUT / 'result.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(result, ensure_ascii=False))
    browser.close()
