import json
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT=Path('artifacts/ui-refresh')
AUDIT=r"""() => {
 const rgb=s=>{const m=s.match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0]};
 const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 const rows=[];
 for(const el of document.querySelectorAll('body *')) {
  if(['SCRIPT','STYLE','SVG','SYMBOL','USE'].includes(el.tagName.toUpperCase()))continue;
  const text=[...el.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent.trim()).join(' ').trim();
  if(!text||!el.getClientRects().length)continue;
  const fg=rgb(getComputedStyle(el).color);let bg=[255,255,255];let parent=el;
  while(parent){const v=rgb(getComputedStyle(parent).backgroundColor);if(v.length===3||v[3]===1){bg=v;break}parent=parent.parentElement;}
  const a=lum(fg),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  rows.push({text:text.slice(0,70),ratio:Math.round(ratio*100)/100,fontSize:getComputedStyle(el).fontSize});
 }
 return rows;
}"""
results=[];errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True)
 page=browser.new_page(reduced_motion='reduce')
 page.on('pageerror',lambda e:errors.append(str(e)))
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1050 if width==1440 else 844})
  for route in ['dashboard','tasks','hidden','shop','random']:
   page.goto('http://127.0.0.1:3177/?theme=mist#'+route);page.wait_for_load_state('networkidle')
   rows=page.evaluate(AUDIT);bad=[r for r in rows if r['ratio']<4.5]
   assert not bad,(width,route,bad)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   results.append({'width':width,'page':route,'textSamples':len(rows),'minimumContrast':min(r['ratio'] for r in rows)})
   if route in ['dashboard','shop']:page.screenshot(path=str(OUT/('mist-'+route+'-'+str(width)+'.png')),full_page=True)
  page.get_by_role('navigation').get_by_role('button',name='奖励商店').click();page.get_by_role('button',name='兑换',exact=True).first.click()
  rows=page.evaluate(AUDIT);assert not [r for r in rows if r['ratio']<4.5],rows
  results.append({'width':width,'page':'shop-confirm-dialog','textSamples':len(rows),'minimumContrast':min(r['ratio'] for r in rows)})
  page.keyboard.press('Escape')
 assert errors==[],errors
 browser.close()
OUT.joinpath('readability.json').write_text(json.dumps({'checks':results,'pageErrors':errors,'note':'Computed opaque foreground/background text contrast; screenshots reviewed separately.'},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'checks':len(results),'minimumContrast':min(r['minimumContrast'] for r in results),'pageErrors':errors},ensure_ascii=False))
