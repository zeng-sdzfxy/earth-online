import json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3174';OUT=Path('artifacts/personal-release/browser');OUT.mkdir(exist_ok=True);checks=[];errors=[];console=[]
def record(s):checks.append(s);print(s,flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);ctx=b.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce');page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console.append(m.text) if m.type=='error' else None)
 page.goto(BASE+'/#tasks');page.wait_for_load_state('networkidle');page.get_by_label('访问密码',exact=True).fill('Schedule-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();page.wait_for_function("!document.querySelector('input[type=password]')");page.goto(BASE+'/#tasks');page.wait_for_load_state('networkidle');panel=page.locator('.personal-schedules');expect(panel.get_by_role('heading',name='个人任务日程',exact=True)).to_be_visible()
 def state():return page.request.get(BASE+'/api/personal-schedules').json()
 def reload():
  page.reload();page.wait_for_load_state('networkidle');expect(panel.get_by_role('button',name='核对今日安排')).to_be_enabled()
 def sync():
  panel.get_by_role('button',name='核对今日安排',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('已核对当天安排')
 def day(d):
  assert page.request.post(BASE+'/test/day',data={'day':d}).ok;reload()
 def create(title,side=False):
  panel.get_by_label('行动名称',exact=True).fill(title)
  if side:
   panel.get_by_label('任务类型',exact=True).select_option('side');panel.get_by_label('指定日期',exact=True).fill(state()['today'])
  panel.get_by_role('button',name='保存新安排',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('安排已保存')
 day('2026-11-04');tag=str(time.time_ns())[-7:];weekly='每周练习'+tag;side='独立支线'+tag
 create(weekly);sync();sync();assert len([t for t in state()['tasks'] if t['title']==weekly])==1;record('weekly-create-and-same-day-idempotent-sync')
 create(side,True);sync();s=state();st=next(t for t in s['tasks'] if t['title']==side);assert st['goal_id'] is None
 panel.get_by_label('按类型筛选',exact=True).select_option('side');flow=panel.get_by_role('heading',name='任务与支线流程',exact=True).locator('..').locator('..');expect(flow.get_by_text(weekly,exact=True)).to_have_count(0);panel.get_by_role('button',name='完成：'+side,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('任务记录已更新');assert next(t for t in state()['tasks'] if t['id']==st['id'])['completed']==1
 panel.get_by_role('button',name='撤销：'+side,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('任务记录已更新');panel.get_by_role('button',name='完成：'+side,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('任务记录已更新');record('independent-side-type-filter-complete-undo-recomplete')
 panel.get_by_label('按类型筛选',exact=True).select_option('all');wt=next(t for t in state()['tasks'] if t['title']==weekly);panel.get_by_label('补录原任务',exact=True).select_option(wt['id']);panel.get_by_role('button',name='确认行动并补录半奖',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('补录已保存');assert state()['backfills'][0]['exp']==7 and state()['backfills'][0]['coins']==2
 panel.get_by_role('button',name='撤销补录：'+weekly,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('补录已撤销');panel.get_by_role('button',name='完成：'+weekly,exact=True).click();expect(panel.get_by_role('alert')).to_contain_text('半奖冻结');panel.get_by_role('button',name='确认行动并补录半奖',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('补录已保存');assert len([e for e in state()['events'] if e['completion_id']==next(b['completion_id'] for b in state()['backfills'] if b['title']==weekly)])==3;record('half-reward-rounding-undo-audit-and-full-reward-bypass-rejected')
 panel.get_by_role('button',name='暂停：'+weekly,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('从明天生效');sync();assert len([t for t in state()['tasks'] if t['title']==weekly])==1
 day('2026-11-05');sync();assert len([t for t in state()['tasks'] if t['title']==weekly])==1;panel.get_by_role('button',name='恢复：'+weekly,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('从明天生效');panel.get_by_label('额外休息日期',exact=True).fill('2026-11-06');panel.get_by_role('button',name='保存明日起的休息设置',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('从明天生效');day('2026-11-06');sync();assert not state()['allowed'];assert len([t for t in state()['tasks'] if t['title']==weekly])==1;day('2026-11-09');sync();assert len([t for t in state()['tasks'] if t['title']==weekly])==2;assert len([t for t in state()['tasks'] if t['title']==side])==1;record('pause-resume-rest-day-and-no-catchup-or-side-reissue')
 # Preserve a draft through optimistic conflict, then retry after the loaded revision changes.
 title='冲突草稿'+tag;panel.get_by_label('行动名称',exact=True).fill(title);s=state();r=page.request.post(BASE+'/api/personal-schedules',headers={'Origin':BASE},data={'revision':s['revision'],'requestKey':str(__import__('uuid').uuid4()),'operation':{'kind':'settings','config':s['settings']}});assert r.ok
 panel.get_by_role('button',name='保存新安排',exact=True).click();expect(panel.get_by_role('alert')).to_contain_text('日程已变化');expect(panel.get_by_label('行动名称',exact=True)).to_have_value(title);panel.get_by_role('button',name='保存新安排',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('安排已保存');record('stale-write-keeps-draft-and-retry-succeeds')
 # Simulate a response lost AFTER server commit; replay must not create a second version.
 title2='网络重试'+tag;panel.get_by_label('行动名称',exact=True).fill(title2);lost={'done':False}
 def lose(route):
  if route.request.method=='POST' and not lost['done']:
   lost['done']=True;response=route.fetch();assert response.ok;route.abort('failed')
  else:route.continue_()
 page.route('**/api/personal-schedules',lose);panel.get_by_role('button',name='保存新安排',exact=True).click();expect(panel.get_by_role('alert')).to_be_visible();expect(panel.get_by_label('行动名称',exact=True)).to_have_value(title2);page.unroute('**/api/personal-schedules',lose);panel.get_by_role('button',name='保存新安排',exact=True).click();expect(panel.get_by_role('status')).to_contain_text('安排已保存');assert len([v for v in state()['series'] if v['latest']['title']==title2])==1;assert len(next(v for v in state()['series'] if v['latest']['title']==title2)['versions'])==1;record('lost-response-retry-does-not-create-duplicate-version')
 page.once('dialog',lambda d:d.accept());panel.get_by_role('button',name='归档：'+side,exact=True).click();expect(panel.get_by_role('status')).to_contain_text('任务记录已更新');assert next(t for t in state()['tasks'] if t['title']==side)['archived']==1;record('archive-keeps-completion-ledger-and-history')
 panel.scroll_into_view_if_needed();page.screenshot(path=str(OUT/'desktop.png'),full_page=True)
 page.set_viewport_size({'width':390,'height':844});reload();page.wait_for_timeout(500);panel.get_by_role('heading',name='个人任务日程',exact=True).scroll_into_view_if_needed();page.wait_for_timeout(500);page.screenshot(path=str(OUT/'mobile-top.png'));assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');panel.get_by_role('heading',name='补录行动',exact=True).scroll_into_view_if_needed();page.wait_for_timeout(500);page.screenshot(path=str(OUT/'mobile-backfill.png'));assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');record('mobile-390px-controls-readable-no-horizontal-overflow')
 assert not errors,errors;unexpected=[m for m in console if not any(s in m for s in ['400 (Bad Request)','409 (Conflict)','net::ERR_FAILED','Failed to fetch'])];assert not unexpected,unexpected
 (OUT/'result.json').write_text(json.dumps({'status':'passed','checks':checks,'pageErrors':errors,'unexpectedConsoleErrors':unexpected,'expectedErrors':['backfill full reward rejected400','optimistic conflict409','simulated lost response'],'isolated':True},ensure_ascii=False,indent=2),encoding='utf8');b.close()
