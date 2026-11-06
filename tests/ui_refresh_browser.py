import ast,json,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3180';OUT=Path('artifacts/ui-refresh');checks=[];errors=[];console=[]
module=ast.parse(Path('tests/ui_refresh_readability.py').read_text(encoding='utf-8'))
AUDIT=next(ast.literal_eval(n.value) for n in module.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='AUDIT' for t in n.targets))
expect.set_options(timeout=10000)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);page=b.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console.append(m.text) if m.type=='error' else None)
 page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle');page.get_by_label('访问密码',exact=True).fill('GreenUI-preview-2026');page.get_by_role('button',name='进入个人面板',exact=True).click();page.wait_for_selector('.basic-attribute-grid');page.wait_for_load_state('networkidle')
 before=page.request.get(BASE+'/api/export').json()['tables']
 assert page.get_by_role('navigation',name='核心功能').get_by_role('button').count()==5
 region=page.get_by_role('region',name='个人基础数值');assert region.locator('[data-attribute]').count()==9
 math=region.locator('[data-attribute="math"]');expect(math.locator('.current-score strong')).to_have_text('0');expect(math.locator('.attribute-baseline')).to_contain_text('42')
 expect(page.get_by_role('region',name='个人荣誉与天赋')).to_contain_text('长期主义者');assert page.locator('.personal-honors details').count()==0
 expect(page.locator('.summary-balance strong')).to_have_text(str(page.request.get(BASE+'/api/dashboard').json()['stats']['coins']));checks.append('nine main cards with grouped language and resilience, zero, initial/current/practice separation, balance and honor names')
 page.screenshot(path=str(OUT/'live-dashboard.png'),full_page=True)
 page.get_by_role('navigation',name='核心功能').get_by_role('button',name=re.compile('任务系统')).click();expect(page.get_by_role('tab',name='本周任务')).to_have_attribute('aria-selected','true')
 page.get_by_role('tab',name='登记行动').click();page.get_by_label('自主行动名称',exact=True).fill('草稿保留验证');page.get_by_role('tab',name='个人安排').click();page.get_by_role('tab',name='登记行动').click();expect(page.get_by_label('自主行动名称',exact=True)).to_have_value('草稿保留验证');checks.append('task tabs preserve action draft')
 page.get_by_role('tab',name='个人安排').click();personal=page.get_by_role('region',name='个人任务日程');title='青绿安排'+str(time.time_ns())[-6:];personal.get_by_label('行动名称',exact=True).fill(title);personal.get_by_role('button',name='保存新安排',exact=True).click();expect(personal.get_by_role('status')).to_contain_text('安排已保存');personal.get_by_role('button',name='核对今日安排').click();expect(personal.get_by_role('status')).to_contain_text('已核对当天安排')
 stats=page.request.get(BASE+'/api/dashboard').json()['stats'];personal.get_by_role('button',name='完成：'+title,exact=True).click();expect(personal.get_by_role('status')).to_contain_text('任务记录已更新');after=page.request.get(BASE+'/api/dashboard').json()['stats'];assert after['exp']>stats['exp'] and after['coins']>stats['coins'];personal.get_by_role('button',name='撤销：'+title,exact=True).click();expect(personal.get_by_role('status')).to_contain_text('任务记录已更新');assert page.request.get(BASE+'/api/dashboard').json()['stats']['coins']==stats['coins'];checks.append('personal schedule save, sync, completion and undo with real isolated ledger')
 page.get_by_role('navigation',name='核心功能').get_by_role('button',name='奖励商店',exact=True).click();coins=page.request.get(BASE+'/api/dashboard').json()['stats']['coins'];page.once('dialog',lambda d:d.dismiss());page.get_by_role('button',name='兑换奖励',exact=True).first.click();assert page.request.get(BASE+'/api/dashboard').json()['stats']['coins']==coins;page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='兑换奖励',exact=True).first.click();expect(page.get_by_role('status')).to_contain_text('兑换成功');assert page.request.get(BASE+'/api/dashboard').json()['stats']['coins']==coins-50;checks.append('shop cancellation and confirmed redemption')
 page.screenshot(path=str(OUT/'live-shop.png'),full_page=True)
 page.locator('.more-navigation > summary').click();assert page.get_by_role('navigation',name='更多功能').get_by_role('button').count()==11
 for route in ['system','goals','growth','directions','interests','personality','skills','careers','achievements','reports','decision','research','feedback','settings']:
  page.goto(BASE+'/#'+route);page.wait_for_load_state('networkidle');assert page.locator('main').inner_text().strip();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),route
 checks.append('all original routes remain available including integrated system alias and level gates')
 contrast=[]
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1050 if width==1440 else 844})
  for route in ['dashboard','tasks','hidden-tasks','rewards','random-events']:
   page.goto(BASE+'/#'+route);page.wait_for_load_state('networkidle');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,route)
   rows=page.evaluate(AUDIT);bad=[r for r in rows if r['ratio']<4.5];contrast.append({'width':width,'route':route,'lowContrast':bad,'minimum':min(r['ratio'] for r in rows)})
   if width==390:page.screenshot(path=str(OUT/('live-'+route+'-mobile.png')),full_page=True)
  checks.append(str(width)+': five core pages, overflow and text contrast inspected')
 assert errors==[],errors
 (OUT/'live-result.json').write_text(json.dumps({'checks':checks,'contrast':contrast,'pageErrors':errors,'console':console},ensure_ascii=False,indent=2),encoding='utf-8')
 b.close()
print(json.dumps({'checks':len(checks),'lowContrast':sum(len(c['lowContrast']) for c in contrast),'pageErrors':errors,'console':console},ensure_ascii=False))
