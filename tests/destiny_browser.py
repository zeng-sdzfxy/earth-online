import ast,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
OUT=Path('artifacts/destiny');OUT.mkdir(exist_ok=True,parents=True)
module=ast.parse(Path('tests/system_lab_browser.py').read_text(encoding='utf-8'));AUDIT=next(ast.literal_eval(n.value) for n in module.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='AUDIT' for t in n.targets))
errors=[]; rows=[]
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);page=b.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:3184/#dashboard');page.get_by_label('访问密码',exact=True).fill('CommandCenter-preview-2026');page.get_by_role('button',name='进入个人面板',exact=True).click();page.wait_for_selector('.commander-profile');page.wait_for_load_state('networkidle')
 assert page.locator('canvas').count()==0
 for width in [1440,390,360]:
  page.set_viewport_size({'width':width,'height':1000 if width>700 else 844})
  for route in ['dashboard','system','tasks','goals','growth','directions','interests','personality','skills','careers','achievements','rewards','reports','decision','research','expenses','feedback','settings']:
   page.goto('http://127.0.0.1:3184/#'+route);page.wait_for_load_state('networkidle')
   assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),(route,width)
   audit=page.evaluate(AUDIT);rows.append({'route':route,'width':width,**audit})
   if route in ['dashboard','system','tasks','settings']:page.screenshot(path=str(OUT/f'{route}-{width}.png'),full_page=True)
 page.goto('http://127.0.0.1:3184/#dashboard');page.wait_for_load_state('networkidle')
 from PIL import Image
 import io
 data=io.BytesIO();Image.new('RGB',(40,60),'purple').save(data,format='PNG')
 upload=page.get_by_label('选择本机展示照片');upload.set_input_files({'name':'test.png','mimeType':'image/png','buffer':data.getvalue()})
 expect(page.get_by_alt_text('本人选择的本机展示照片')).to_be_visible()
 page.get_by_role('button',name='恢复命盘',exact=True).click();expect(page.get_by_alt_text('本人选择的本机展示照片')).to_have_count(0)
 upload.set_input_files({'name':'test.svg','mimeType':'image/svg+xml','buffer':b'<svg/>'});expect(page.get_by_role('alert')).to_contain_text('JPG')
 assert not errors,errors
 assert not any(x["bad"] for x in rows), "low contrast"
 (OUT/'result.json').write_text(json.dumps({'rows':rows,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8')
 b.close()
print(json.dumps({'layouts':len(rows),'lowContrast':sum(len(x['bad']) for x in rows),'errors':errors}))
