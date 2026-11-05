import argparse,ast,json,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
parser=argparse.ArgumentParser();parser.add_argument('--phase',choices=['before','after'],required=True);args=parser.parse_args()
OUT=Path('artifacts/ui-density');OUT.mkdir(parents=True,exist_ok=True)
module=ast.parse(Path('tests/ui_refresh_readability.py').read_text(encoding='utf-8'));AUDIT=next(ast.literal_eval(n.value) for n in module.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='AUDIT' for t in n.targets))
fingerprint=None
CORE=['dashboard','tasks','hidden-tasks','rewards','random-events'];OTHER=['system','goals','growth','directions','interests','personality','skills','careers','achievements','reports','decision','research','feedback','settings'];metrics=[];errors=[];console=[]
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);page=b.new_page(reduced_motion='reduce',viewport={'width':1440,'height':900});page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console.append(m.text) if m.type=='error' else None)
 if args.phase=='before':
  def old_spacing(route):
   response=route.fetch();css=response.text();marker='html[data-theme=calm]{--compact-gap:';index=css.find(marker)
   route.fulfill(response=response,body=css[:index] if index>=0 else css)
  page.route('**/*.css',old_spacing)
 page.goto('http://127.0.0.1:3180/?density-route=login#dashboard');page.wait_for_load_state('networkidle');page.get_by_label('访问密码',exact=True).fill('GreenUI-preview-2026');page.get_by_role('button',name='进入个人面板',exact=True).click();page.wait_for_selector('.basic-attribute-grid')
 tables=page.request.get('http://127.0.0.1:3180/api/export').json()['tables']
 stable={k:tables[k] for k in ['tasks','completions','ledger','personal_schedule_versions','personal_instances','action_preferences','action_proposals']}
 fingerprint=hashlib.sha256(json.dumps(stable,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
 if args.phase=='after':assert json.loads((OUT/'before.json').read_text(encoding='utf-8')).get('fixtureFingerprint')==fingerprint,'Fixture content changed; recapture before with the same isolated data'

 for width,height in [(1440,900),(1280,720),(390,844)]:
  page.set_viewport_size({'width':width,'height':height})
  for route in CORE+(OTHER if width!=1280 else []):
   page.goto('http://127.0.0.1:3180/?density-route='+route+'#'+route);page.wait_for_load_state('networkidle')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,route)
   if route=='dashboard':assert page.locator('.basic-attribute-grid > article').count()==9
   row=page.evaluate("""() => {const m=document.querySelector('main');return {height:Math.round(m.getBoundingClientRect().height),controls:[...m.querySelectorAll('button,input,select,textarea,a,summary')].filter(e=>e.getClientRects().length).length,controlNames:[...m.querySelectorAll('button,input,select,textarea,a,summary')].filter(e=>e.getClientRects().length).map(e=>e.getAttribute('aria-label')||e.textContent.trim().slice(0,30)),cardHeights:[...m.querySelectorAll('.panel,.basic-attribute')].filter(e=>e.getClientRects().length).map(e=>Math.round(e.getBoundingClientRect().height))}}""")
   row.update({'width':width,'route':route});metrics.append(row)
   if route in CORE:
    contrast=page.evaluate(AUDIT);row['lowContrast']=[r for r in contrast if r['ratio']<4.5]
    page.screenshot(path=str(OUT/(args.phase+'-'+route+'-'+str(width)+'.png')),full_page=True)
  # Inspect each task form, not only its default view.
  page.goto('http://127.0.0.1:3180/?density-route=forms#tasks');page.wait_for_load_state('networkidle')
  for label in ['个人安排','登记行动']:
   page.get_by_role('tab',name=label,exact=True).click()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,label)
   m=page.locator('main');metrics.append({'width':width,'route':'tasks-'+label,'height':round(m.bounding_box()['height']),'controls':m.locator('input:visible,select:visible,textarea:visible,button:visible,a:visible,summary:visible').count()})
   page.screenshot(path=str(OUT/(args.phase+'-task-'+('personal' if label=='个人安排' else 'action')+'-'+str(width)+'.png')),full_page=True)
 assert not errors and not console,(errors,console)
 b.close()
result={'metrics':metrics,'pageErrors':errors,'consoleErrors':console,'fixtureFingerprint':fingerprint}
(OUT/(args.phase+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
if args.phase=='after':
 before=json.loads((OUT/'before.json').read_text(encoding='utf-8'))['metrics'];lookup={(r['width'],r['route']):r for r in before};reductions=[]
 for row in metrics:
  prev=lookup[(row['width'],row['route'])];assert row['controls']==prev['controls'],(row['width'],row['route'],'visible controls changed',prev['controls'],row['controls'])
  if row['route'] in CORE:assert not row.get('lowContrast'),(row['width'],row['route'],row['lowContrast'])
  reductions.append({'width':row['width'],'route':row['route'],'before':prev['height'],'after':row['height'],'reductionPercent':round((1-row['height']/prev['height'])*100,1)})
 result['reductions']=reductions
 dashboard=next(r for r in reductions if r['width']==1440 and r['route']=='dashboard')
 assert dashboard['reductionPercent']>=15 and dashboard['before']-dashboard['after']>=300
 for route in ['rewards','tasks-个人安排','tasks-登记行动']:
  assert next(r for r in reductions if r['width']==1440 and r['route']==route)['reductionPercent']>=10,route
(OUT/(args.phase+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'phase':args.phase,'pages':len(metrics),'errors':errors,'coreReductions':result.get('reductions',[])[:5]},ensure_ascii=False))
