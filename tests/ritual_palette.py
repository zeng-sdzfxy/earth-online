from browser_ready import wait_for_isolated_server
import json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:3101'
out=Path('artifacts/ritual-palette');out.mkdir(parents=True,exist_ok=True)
colors={'NONE':'#c0ced9','D':'#68e5a0','C':'#55baff','B':'#ad79ff','A':'#ff983d','S':'#ffd467'}
wait_for_isolated_server(BASE)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 context=browser.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce')
 assert context.request.post(BASE+'/api/auth/login',data={'password':'System-test-password-2026'}).ok
 source=context.request.get(BASE+'/api/system/state').json()
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));results={}
 for grade,color in colors.items():
  state=json.loads(json.dumps(source));state['profile']['talent'].update({'rank':grade,'name':'未觉醒的潜能' if grade=='NONE' else '循序探索者'});state['profile']['talentGrowth']=None
  page.unroute('**/api/system/state')
  page.route('**/api/system/state',lambda route,request:route.fulfill(status=200,content_type='application/json',body=json.dumps(state)))
  page.goto(BASE+'/#system');page.reload();page.wait_for_load_state('networkidle')
  page.get_by_role('button',name='回看觉醒演出',exact=True).click()
  expect(page.get_by_role('button',name='收下结果，继续成长')).to_be_visible()
  actual=page.get_by_role('dialog').evaluate("element=>getComputedStyle(element).getPropertyValue('--grade-color').trim()")
  assert actual==color,(grade,actual)
  samples=page.evaluate("""async(grade)=>{const {synthesizeCue}=await import('/src/system/awakening-audio.ts');const c=new OfflineAudioContext(1,48000*5,48000);const g=c.createGain();g.gain.value=.2;g.connect(c.destination);synthesizeCue(c,g,grade,0);const rendered=await c.startRendering();const data=rendered.getChannelData(0);let peak=0,sum=0;for(const v of data){peak=Math.max(peak,Math.abs(v));sum+=v*v;}return{peak,rms:Math.sqrt(sum/data.length)};}""",grade)
  assert samples['rms']>.001 and samples['peak']<1
  page.screenshot(path=str(out/(grade+'.png')))
  results[grade]={'color':actual,'audio':samples}
  page.get_by_role('button',name='收下结果，继续成长').click()
 assert not errors,errors
 result={'status':'passed','gradeFixtures':'isolated-visual-only-not-saved','grades':results,'pageErrors':errors}
 (out/'result.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
