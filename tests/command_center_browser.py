import ast,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3184';OUT=Path('artifacts/command-center');checks=[];errors=[];console=[]
module=ast.parse(Path('tests/ui_refresh_readability.py').read_text(encoding='utf-8'));AUDIT=next(ast.literal_eval(n.value) for n in module.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='AUDIT' for t in n.targets))
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);page=b.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console.append(m.text) if m.type=='error' else None)
 page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle');page.get_by_label('访问密码',exact=True).fill('CommandCenter-preview-2026');page.get_by_role('button',name='进入个人面板',exact=True).click();page.wait_for_selector('.commander-profile');page.wait_for_load_state('networkidle')
 def snapshot():
  t=page.request.get(BASE+'/api/export').json()['tables'];return {k:t[k] for k in ['tasks','goals','ledger','completions','observations','system_profiles','assessment_revisions']}
 before=snapshot()
 assert page.locator('.commander-profile').count()==1 and page.locator('.commander-metric').count()==4
 assert page.get_by_role('navigation',name='核心功能').get_by_role('button',name='指挥中心',exact=True).count()==1
 assert page.locator('aside').get_by_role('button',name='系统核心',exact=True).count()==0
 assert page.locator('.basic-attribute-grid > article').count()==9
 positions=page.locator('.basic-attribute-grid > article').evaluate_all('(els)=>els.map(e=>({x:Math.round(e.getBoundingClientRect().x),y:Math.round(e.getBoundingClientRect().y)}))');assert len(set(e['x'] for e in positions))==3 and len(set(e['y'] for e in positions))==3
 checks.append('one command center, four framed metrics and complete three-by-three abilities')
 learning=page.locator('[data-attribute="learning"]');learning.locator('summary').click();expect(learning).to_contain_text('经历问答');expect(learning).to_contain_text('方法迁移');assert not re.search(r'written|learning_[23]',learning.inner_text());expect(learning).to_contain_text('Web');learning.locator('summary').click();checks.append('stored English field references display as Chinese while Web/AI remain')
 page.get_by_role('tab',name='系统成长与对话',exact=True).click();expect(page.locator('.embedded-system')).to_be_visible();assert page.locator('.commander-profile').count()==1
 page.get_by_role('button',name='补充能力评估',exact=True).click();background=page.get_by_label('你当前的背景',exact=True);background.fill('切换分区仍保留的未提交草稿');page.get_by_role('tab',name='个人概览',exact=True).click();page.get_by_role('tab',name='系统成长与对话',exact=True).click();expect(background).to_have_value('切换分区仍保留的未提交草稿');expect(page.get_by_label('发送给系统的消息',exact=True)).to_be_visible();checks.append('system interview and chat integrated, tab switching preserves draft')
 page.goto(BASE+'/?direct=1#system');page.wait_for_load_state('networkidle');expect(page.get_by_role('tab',name='系统成长与对话',exact=True)).to_have_attribute('aria-selected','true');expect(page.get_by_role('navigation',name='核心功能').get_by_role('button',name='指挥中心')).to_have_attribute('aria-current','page');assert snapshot()==before;checks.append('legacy system link selects command-center section without business mutation')
 page.get_by_label('发送给系统的消息',exact=True).fill('隔离问候，仅验证整合后的系统对话');page.get_by_role('button',name='向系统发送消息',exact=True).click();expect(page.get_by_text('隔离演示，不调用外部模型',exact=True).first).to_be_visible();assert snapshot()==before;checks.append('embedded system chat sends and receives using mock model without changing scores or economy')
 contrast=[]
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1000 if width==1440 else 844})
  for route in ['dashboard','tasks','hidden-tasks','rewards','random-events','system','growth','achievements','settings']:
   page.goto(BASE+'/?view='+str(width)+route+'#'+route);page.wait_for_load_state('networkidle');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,route)
   if route in ['dashboard','tasks','hidden-tasks','rewards','random-events']:
    rows=page.evaluate(AUDIT);bad=[r for r in rows if r['ratio']<4.5];contrast.append({'width':width,'route':route,'bad':bad,'minimum':min(r['ratio'] for r in rows)});assert not bad,(width,route,bad)
   if route in ['dashboard','system']:page.screenshot(path=str(OUT/(route+'-'+str(width)+'.png')),full_page=True)
  checks.append(str(width)+'px: core, legacy system, archives and settings render without overflow')
 assert not errors and not console,(errors,console)
 (OUT/'result.json').write_text(json.dumps({'checks':checks,'contrast':contrast,'pageErrors':errors,'console':console,'businessSnapshotUnchanged':True},ensure_ascii=False,indent=2),encoding='utf-8');b.close()
print(json.dumps({'checks':len(checks),'pageErrors':errors,'console':console},ensure_ascii=False))
