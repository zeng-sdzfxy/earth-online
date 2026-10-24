from pathlib import Path
import json
from playwright.sync_api import sync_playwright,expect
out=Path('artifacts/a001/browser');out.mkdir(parents=True,exist_ok=True)
base='http://localhost:3119'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1440,'height':1050});errors=[];checks=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base+'/#settings');page.wait_for_load_state('networkidle');expect(page.get_by_text('独立费用模拟',exact=False)).to_be_visible();assert page.request.get(base+'/api/ai/usage').status==401;checks.append('simulation-label-and-authentication')
 page.get_by_label('访问密码',exact=True).fill('Usage-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();panel=page.locator('section').filter(has=page.get_by_role('heading',name='AI 用量与费用',exact=True));expect(panel.get_by_role('heading',name='本月已知估算',exact=False)).to_be_visible();checks.append('settings-at-lv1')
 expect(panel).to_contain_text('¥ 0.006');expect(panel).to_contain_text('3 次调用');expect(panel).to_contain_text('2 次费用未知');expect(panel).to_contain_text('本月已知估算达到提醒金额');checks.append('known-unknown-and-nonblocking-reminder')
 assert page.request.post(base+'/_test/call').status==200;panel.get_by_role('button',name='刷新费用',exact=True).click();expect(panel).to_contain_text('¥ 0.012');checks.append('request-after-reminder-still-works')
 before=page.request.get(base+'/api/dashboard').json();assert page.request.post(base+'/_test/failure').ok;assert page.request.post(base+'/_test/call').status==502;panel.get_by_role('button',name='刷新费用',exact=True).click();expect(panel).to_contain_text('3 次费用未知');after=page.request.get(base+'/api/dashboard').json();assert before==after;checks.append('failure-unknown-and-business-data-unchanged')
 response=page.request.get(base+'/api/ai/usage');body=response.text();assert all(word not in body for word in ['simulation-only-no-real-key','deepseek','fixture','instruction']);checks.append('aggregate-response-without-credentials-or-content')
 page.reload();page.wait_for_load_state('networkidle');expect(panel).to_contain_text('5 次调用');checks.append('refresh-preserves-records')
 page.screenshot(path=str(out/'desktop.png'),full_page=True)
 page.set_viewport_size({'width':390,'height':844});page.wait_for_function("document.querySelector('.sidebar').getBoundingClientRect().right <= 0");expect(panel.get_by_role('button',name='刷新费用',exact=True)).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.screenshot(path=str(out/'mobile.png'),full_page=True);checks.append('mobile-no-page-overflow')
 assert page.request.post(base+'/_test/month').ok;panel.get_by_role('button',name='刷新费用',exact=True).click();expect(panel).to_contain_text('¥ 0.00 · 0 次调用');expect(panel).to_contain_text('5 次调用');checks.append('utc-new-month-keeps-total')
 page.route('**/api/ai/usage',lambda route:route.fulfill(status=503,content_type='application/json',body='{"error":"费用统计暂不可用，请稍后刷新。"}'));panel.get_by_role('button',name='刷新费用',exact=True).click();expect(panel.get_by_role('alert')).to_have_text('费用统计暂不可用，请稍后刷新。');checks.append('read-failure-visible')
 page.unroute('**/api/ai/usage');panel.get_by_role('button',name='刷新费用',exact=True).click();expect(panel.get_by_role('alert')).to_have_count(0);checks.append('read-recovery')
 assert not errors;result={'checks':checks,'pageErrors':errors};(out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result,ensure_ascii=False));browser.close()
