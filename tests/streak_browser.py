"""G006 browser acceptance. All mutations target the isolated 3156 fixture."""
import json
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:3156'
OUT = Path('artifacts/g006/browser')
OUT.mkdir(parents=True, exist_ok=True)
checks = []
for attempt in range(90):
    try:
        urllib.request.urlopen(BASE+'/api/health', timeout=1).close()
        break
    except OSError:
        if attempt == 89: raise
        time.sleep(0.5)
expect.set_options(timeout=30000)
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width':1440,'height':1050}, reduced_motion='reduce')
    page.set_default_timeout(30000)
    errors, console_errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
    page.goto(BASE+'/#achievements'); page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码', exact=True).fill('Streak-preview-2026')
    page.get_by_role('button', name='进入指挥中心', exact=True).click()
    page.wait_for_function("!document.querySelector('input[type=password]')")
    page.goto(BASE+'/#achievements'); page.wait_for_load_state('networkidle')
    expect(page.locator('.achievement-card')).to_have_count(6)
    expect(page.locator('.streak-numbers')).to_contain_text('29')
    expect(page.locator('.streak-status')).to_contain_text('今天尚未行动')
    state = page.request.get(BASE+'/api/dashboard').json()
    assert state['stats']['streak'] == state['stats']['longestStreak'] == 29
    initial_stats = state['stats'].copy()
    reward_exp = sum(t['exp'] for t in state['tasks'])
    reward_coins = sum(t['coins'] for t in state['tasks'])
    honors = {a['key']: a for a in state['achievements']}
    assert honors['streak_7']['unlocked'] and not honors['streak_30']['unlocked']
    checks.append('29-day-pending-and-6-real-achievements')
    page.locator('.action-streak summary').click()
    expect(page.locator('.action-streak details')).to_contain_text('历史沿用完成时记录的当地日期')
    page.screenshot(path=str(OUT/'pending-desktop.png'),full_page=True)
    checks.append('rules-and-history-disclosure')
    page.goto(BASE+'/#system');page.wait_for_load_state('networkidle')
    expect(page.locator('.host-identity')).to_contain_text('个人称号 · 行动派')
    expect(page.locator('.action-streak.compact')).to_contain_text('历史最长')
    page.screenshot(path=str(OUT/'host-desktop.png'),full_page=True)
    checks.append('personal-panel-summary-and-original-title')
    page.goto(BASE+'/#tasks');page.wait_for_load_state('networkidle')
    first = page.get_by_role('button',name='完成：实现一个小函数',exact=True)
    first.click()
    expect(page.get_by_role('button',name='撤销：实现一个小函数',exact=True)).to_be_visible()
    page.get_by_role('button',name='完成：记录一个知识点',exact=True).click()
    expect(page.get_by_role('button',name='撤销：记录一个知识点',exact=True)).to_be_visible()
    state = page.request.get(BASE+'/api/dashboard').json()
    assert state['stats']['streak'] == state['stats']['longestStreak'] == 30
    assert state['stats']['exp'] == initial_stats['exp'] + reward_exp
    assert state['stats']['coins'] == initial_stats['coins'] + reward_coins
    honor_time = next(a for a in state['achievements'] if a['key']=='streak_30')['unlockedAt']
    assert honor_time
    checks.append('30th-day-unlock-same-day-dedup-no-extra-rewards')
    page.goto(BASE+'/#achievements');page.wait_for_load_state('networkidle')
    thirty = page.locator('.achievement-card').filter(has=page.get_by_role('heading',name='三十日不辍',exact=True))
    expect(thirty).to_contain_text('当前进度 30 / 30 天')
    expect(thirty).to_contain_text('永久保留')
    page.screenshot(path=str(OUT/'unlocked-desktop.png'),full_page=True)
    page.goto(BASE+'/#tasks');page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='撤销：实现一个小函数',exact=True).click()
    expect(page.get_by_role('button',name='完成：实现一个小函数',exact=True)).to_be_visible()
    assert page.request.get(BASE+'/api/dashboard').json()['stats']['streak']==30
    page.get_by_role('button',name='撤销：记录一个知识点',exact=True).click()
    expect(page.get_by_role('button',name='完成：记录一个知识点',exact=True)).to_be_visible()
    state=page.request.get(BASE+'/api/dashboard').json()
    assert state['stats']['streak']==state['stats']['longestStreak']==29
    assert state['stats']['exp']==initial_stats['exp'] and state['stats']['coins']==initial_stats['coins']
    checks.append('partial-and-full-day-undo-recomputes')
    assert page.request.post(BASE+'/__test__/skip-days').ok
    assert page.request.get(BASE+'/api/dashboard').json()['stats']['streak'] == 0
    page.goto(BASE+'/#achievements');page.reload();page.wait_for_load_state('networkidle')
    expect(page.locator('.streak-status')).to_contain_text('连续已中断')
    expect(thirty).to_contain_text('当前进度 0 / 30 天')
    expect(thirty).to_contain_text('永久荣誉 · 已解锁')
    state=page.request.get(BASE+'/api/dashboard').json()
    assert next(a for a in state['achievements'] if a['key']=='streak_30')['unlockedAt']==honor_time
    checks.append('gap-resets-progress-but-keeps-permanent-honor')
    page.set_viewport_size({'width':390,'height':844})
    page.reload();page.wait_for_load_state('networkidle')
    expect(thirty).to_contain_text('永久保留')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(OUT/'honor-mobile.png'),full_page=True)
    page.goto(BASE+'/#system');page.wait_for_load_state('networkidle')
    expect(page.locator('.action-streak.compact')).to_contain_text('历史最长')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(OUT/'host-mobile.png'),full_page=True)
    checks.append('mobile-hall-and-personal-panel-no-overflow')
    # Simulate a read-only empty-state response to verify guidance without touching any database.
    empty = page.request.get(BASE+'/api/dashboard').json()
    empty['stats'].update(streak=0,longestStreak=0,lastActionDate=None,todayCompleted=0)
    for a in empty['achievements']: a.update(progress=0,unlocked=False,unlockedAt=None)
    page.route('**/api/dashboard', lambda route: route.fulfill(json=empty))
    page.goto(BASE+'/#achievements');page.reload();page.wait_for_load_state('networkidle')
    expect(page.locator('.streak-status')).to_contain_text('从完成第一个任务开始')
    page.screenshot(path=str(OUT/'empty-mobile.png'),full_page=True)
    checks.append('empty-state-next-action')
    assert not errors, errors
    assert not console_errors, console_errors
    result={'status':'passed','checks':checks,'pageErrors':errors,'consoleErrors':console_errors,'source':'isolated SQLite and mocked empty GET; no formal writes or external model'}
    (OUT/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False))
    browser.close()
