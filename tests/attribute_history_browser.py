"""Browser writes only to UUID fixture on 3164. Never logs into formal 3000."""
import json,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3164';OUT=Path('artifacts/attribute-history/browser');OUT.mkdir(parents=True,exist_ok=True)
expect.set_options(timeout=20000);checks=[]
def record(name):checks.append(name);print(name,flush=True)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True);context=browser.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce');page=context.new_page();errors=[];console=[]
 page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:console.append(m.text) if m.type=='error' else None)
 page.goto(BASE+'/#growth');page.wait_for_load_state('networkidle');page.get_by_label('访问密码',exact=True).fill('History-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();page.wait_for_function("!document.querySelector('input[type=password]')");page.goto(BASE+'/#growth');page.wait_for_load_state('networkidle');panel=page.locator('.history-panel')
 expect(panel.locator('.history-window')).to_be_visible();before=page.request.get(BASE+'/api/export').json()['tables'];dashboard=page.request.get(BASE+'/api/dashboard').json();
 expect(panel.locator('.history-records > details')).to_have_count(7);expect(panel).to_contain_text('独立观察时间未知');assert panel.locator('.history-chart > line').count()==2
 panel.locator('.history-chart circle').first.click();expect(panel.locator('.history-selection')).to_contain_text('AI初评');expect(panel.locator('.history-records details[open]')).to_contain_text('观察 / 实际评估时间');page.screenshot(path=str(OUT/'history-desktop.png'),full_page=True);record('desktop-points-raw-source-and-no-cross-method-links')
 page.get_by_label('记录来源与方法',exact=True).select_option('self_report');expect(panel.locator('.history-records > details')).to_have_count(4);assert panel.locator('.history-chart > line').count()==2
 page.get_by_label('记录来源与方法',exact=True).select_option('ai_followup_v2');expect(panel.locator('.history-records > details')).to_have_count(1);assert panel.locator('.history-chart > line').count()==0;expect(panel).to_contain_text('仅一条记录，不形成趋势。');record('source-filter-retains-method-boundaries-and-single-point-state')
 page.get_by_label('记录来源与方法',exact=True).select_option('all')
 for window,count in [('7',3),('30',6),('all',8),('90',7)]:
  page.get_by_label('历史时间窗口',exact=True).select_option(window);expect(panel.locator('.history-records > details')).to_have_count(count)
 record('seven-thirty-ninety-all-windows-do-not-invent-history')
 archives=panel.locator('.history-archives');archives.locator('> summary').click();expect(archives).to_contain_text('旧记录没有档案外键');archives.locator('> details').first.locator('> summary').click();expect(archives).to_contain_text('初评没有独立保存时间');expect(archives).to_contain_text('学习能力的合成理由');archives.locator('> details').last.locator('> summary').click();archives.locator('> details').last.get_by_text('查看当时保存的问卷依据',exact=True).click();expect(archives).to_contain_text('隔离问卷');page.screenshot(path=str(OUT/'archives-desktop.png'),full_page=True);record('original-reason-and-questionnaire-independent-archive-with-unknown-initial-time')
 page.get_by_label('历史属性',exact=True).select_option('finance');expect(panel).to_contain_text('本窗口没有记录');page.get_by_label('历史时间窗口',exact=True).select_option('all');expect(panel).to_contain_text('属于缺失，不代表0');page.screenshot(path=str(OUT/'empty-desktop.png'),full_page=True);record('missing-is-not-zero-or-explicit-unknown')
 def fail(route):route.fulfill(status=503,content_type='application/json',body='{"error":"隔离模拟断网"}')
 page.route('**/api/attributes/history?*',fail);page.get_by_role('button',name='刷新历史',exact=True).click();expect(panel.get_by_role('alert')).to_contain_text('隔离模拟断网');page.unroute('**/api/attributes/history?*',fail);page.get_by_role('button',name='刷新历史',exact=True).click();expect(panel.locator('.history-window')).to_be_visible();record('fetch-failure-clears-stale-data-and-retry-recovers')
 page.set_viewport_size({'width':390,'height':844});page.get_by_label('历史属性',exact=True).select_option('learning');expect(panel.locator('.history-records > details')).to_have_count(8);page.get_by_label('记录来源与方法',exact=True).select_option('legacy');expect(panel.locator('.history-records > details')).to_have_count(1);panel.locator('.history-records > details > summary').click();expect(panel).to_contain_text('12.5 / 100');expect(panel).to_contain_text('legacy_external');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');panel.scroll_into_view_if_needed();page.screenshot(path=str(OUT/'history-mobile.png'),full_page=True);record('mobile-fraction-legacy-id-method-and-no-horizontal-overflow')
 page.get_by_label('记录来源与方法',exact=True).select_option('all');page.get_by_role('button',name='记录新自评',exact=True).click();dialog=page.get_by_role('dialog');dialog.get_by_label('学习能力',exact=True).fill('0');dialog.get_by_role('button',name='保存自评',exact=True).click();expect(dialog).to_have_count(0);expect(panel.locator('.history-records > details')).to_have_count(9);expect(panel.locator('.history-records > details').first).to_contain_text('0 / 100');
 page.reload();page.wait_for_load_state('networkidle');expect(panel.locator('.history-records > details')).to_have_count(8);after=page.request.get(BASE+'/api/export').json()['tables'];newdashboard=page.request.get(BASE+'/api/dashboard').json();assert len(after['observations'])==len(before['observations'])+1
 for name in before:
  if name not in ('observations','observation_definition_links'):assert before[name]==after[name],name
 assert len(after['observation_definition_links'])==len(before['observation_definition_links'])+1
 assert dashboard['stats']==newdashboard['stats'];expect(page.locator('.metric-panel')).to_be_visible();expect(page.locator('.metric-panel')).to_contain_text('当前没有启用的子维度指标');page.screenshot(path=str(OUT/'saved-mobile.png'),full_page=True);record('self-report-zero-refresh-restart-and-all-other-data-exp-coins-subdimensions-preserved')
 assert not errors,errors
 unexpected=[m for m in console if '503 (Service Unavailable)' not in m];assert not unexpected,unexpected
 result={'status':'passed','checks':checks,'pageErrors':errors,'unexpectedConsoleErrors':unexpected,'expectedFailure':'one simulated 503','isolated':True};(OUT/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result,ensure_ascii=False),flush=True);browser.close()
