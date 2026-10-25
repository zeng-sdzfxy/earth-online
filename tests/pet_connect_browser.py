"""Dedicated pet login UI against tests/pet_reminder_server.ts only."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path('artifacts/p003')
errors = []
checks = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    try:
        for name, width, height in [('desktop', 700, 700), ('mobile', 390, 844)]:
            context = browser.new_context(viewport={'width': width, 'height': height})
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            external = []
            page.on('request', lambda request: external.append(request.url) if not request.url.startswith('http://127.0.0.1:3140/') else None)
            response = page.goto('http://127.0.0.1:3140/pet-connect')
            page.wait_for_load_state('networkidle')
            assert "default-src 'none'" in response.headers['content-security-policy']
            assert page.get_by_role('button').count() == 1
            assert page.locator('input').count() == 1
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert context.request.get('http://127.0.0.1:3140/api/pet/tasks/today').status == 401
            page.get_by_label('原账号密码').fill('wrong-preview-password')
            page.get_by_role('button', name='登录并连接今日任务').click()
            page.get_by_role('status').filter(has_text='密码不正确').wait_for()
            page.screenshot(path=str(out / f'connect-{name}.png'), full_page=True)
            page.get_by_label('原账号密码').fill('Pet-preview-2026')
            page.get_by_role('button', name='登录并连接今日任务').click()
            page.wait_for_url('**/pet-connected')
            data = context.request.get('http://127.0.0.1:3140/api/pet/tasks/today')
            assert data.status == 200
            snapshot = data.json()
            assert sorted(snapshot) == ['asOf', 'pending', 'timezone', 'today']
            assert len(snapshot['pending']) == 3
            assert all(sorted(task) == ['id', 'title'] for task in snapshot['pending'])
            assert context.request.get('http://127.0.0.1:3140/api/pet/tasks/today?days=30').status == 400
            assert context.request.post('http://127.0.0.1:3140/api/auth/logout', data={}, headers={'Content-Type': 'application/json'}).status == 200
            assert context.request.get('http://127.0.0.1:3140/api/pet/tasks/today').status == 401
            assert not external
            checks.append({'viewport': name, 'login': True, 'scope': True, 'logout': True, 'externalRequests': 0})
            context.close()
        assert not errors, errors
    finally:
        browser.close()
(out / 'browser-result.json').write_text(json.dumps({'checks': checks, 'errors': errors}, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'checks': checks, 'errors': errors}, ensure_ascii=False))
