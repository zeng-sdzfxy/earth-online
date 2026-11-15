import ast,json,io,os
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('PREVIEW_BASE','http://127.0.0.1:3194');OUT=Path(os.environ.get('PREVIEW_OUT','artifacts/p009/browser'));OUT.mkdir(parents=True,exist_ok=True)
module=ast.parse(Path('tests/system_lab_browser.py').read_text(encoding='utf-8'));AUDIT=next(ast.literal_eval(n.value) for n in module.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='AUDIT' for t in n.targets))
checks=[];errors=[];console=[];rows=[];requests=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True);context=browser.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce');page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda e:console.append({'text':e.text,'url':e.location.get('url')}) if e.type=='error' else None);page.on('request',lambda r:requests.append(r.url))
 page.goto(BASE+'/#dashboard');page.get_by_label('访问密码',exact=True).fill('CommandCenter-preview-2026');page.get_by_role('button',name='进入个人面板',exact=True).click();page.locator('.character-banner').wait_for();page.wait_for_load_state('networkidle')
 for task in page.request.get(BASE+'/api/dashboard').json()['tasks']:
  if task['completed']:page.request.post(BASE+'/api/tasks/'+task['id']+'/undo',data={})
 page.reload();page.locator('.character-banner').wait_for();page.wait_for_load_state('networkidle')
 expect(page.locator('.character-ability')).to_have_count(9)
 assert page.locator('.commander-profile').count()==0
 page.locator('.character-ability').nth(2).locator('summary').click();expect(page.locator('.character-ability').nth(2)).to_contain_text('初始参考');page.locator('.character-ability').nth(2).locator('summary').click()
 checks.append('home role banner, nine concise abilities, expandable independent evidence')
 menu=page.get_by_role('button',name='打开个人菜单',exact=True);menu.click();expect(page.get_by_role('button',name='个人主页',exact=True)).to_be_visible();page.keyboard.press('Escape');expect(menu).to_be_focused();expect(menu).to_have_attribute('aria-expanded','false');menu.click();page.get_by_role('button',name='编辑资料',exact=True).click();page.get_by_label('昵称',exact=True).fill('天命测试者');page.get_by_label('个人简介',exact=True).fill('以行动写命途，隔离测试简介。');page.get_by_role('button',name='保存资料',exact=True).click();expect(page.locator('.profile-hero')).to_contain_text('天命测试者');expect(page.locator('.profile-hero')).to_contain_text('隔离测试简介');page.reload();expect(page.locator('.profile-hero')).to_contain_text('天命测试者')
 page.get_by_role('button',name='编辑资料',exact=True).click();page.get_by_label('昵称',exact=True).fill('未保存昵称');page.get_by_role('button',name='取消编辑',exact=True).click();expect(page.locator('.profile-hero')).to_contain_text('天命测试者')
 checks.append('header menu, keyboard Esc, edit initial values, server persistence, reload and cancel')
 page.get_by_role('button',name='编辑资料',exact=True).click();blob=io.BytesIO();Image.new('RGB',(50,70),'purple').save(blob,format='PNG');page.get_by_label('更换保存的头像',exact=True).set_input_files({'name':'portrait.png','mimeType':'image/png','buffer':blob.getvalue()});expect(page.locator('.profile-hero img')).to_be_visible();page.reload();expect(page.locator('.profile-hero img')).to_be_visible();assert page.locator('.topbar .profile-avatar img').count()==1
 page.get_by_role('button',name='编辑资料',exact=True).click();page.get_by_label('更换保存的头像',exact=True).set_input_files({'name':'invalid.svg','mimeType':'image/svg+xml','buffer':b'<svg/>'});expect(page.get_by_role('status')).to_contain_text('JPG');expect(page.locator('.profile-hero img')).to_be_visible()
 checks.append('saved avatar shared by menu and profile, reload persistence, SVG rejected without replacing image')
 page.screenshot(path=str(OUT/'before-conflict.png'),full_page=True)
 page.once('dialog',lambda d:d.dismiss());page.get_by_role('button',name='恢复昵称头像',exact=True).click();expect(page.locator('.profile-hero img')).to_be_visible()
 page.once('dialog',lambda d:d.accept());page.get_by_role('button',name='恢复昵称头像',exact=True).click();expect(page.locator('.profile-hero img')).to_have_count(0)
 page.get_by_label('更换保存的头像',exact=True).set_input_files({'name':'portrait.png','mimeType':'image/png','buffer':blob.getvalue()});expect(page.locator('.profile-hero img')).to_be_visible();expect(page.get_by_role('button',name='保存资料',exact=True)).to_be_enabled()
 checks.append('avatar removal cancellation and confirmation, followed by successful reupload')
 # Stale editor must retain draft and receive a conflict instead of overwriting.
 page.get_by_label('个人简介',exact=True).fill('保留冲突草稿');old=page.request.get(BASE+'/api/profile').json();response=page.request.patch(BASE+'/api/profile',data={'revision':old['revision'],'nickname':'其他页面更新','bio':'服务器新值'});assert response.ok
 page.get_by_role('button',name='保存资料',exact=True).click();expect(page.get_by_role('status')).to_contain_text('其他页面更新');expect(page.get_by_label('个人简介',exact=True)).to_have_value('保留冲突草稿');page.reload()
 checks.append('concurrent update refuses overwrite and keeps failed draft')
 page.goto(BASE+'/#dashboard');page.wait_for_load_state('networkidle');before=page.request.get(BASE+'/api/dashboard').json()['stats'];task=page.locator('.character-actions .compact-task').first;title=task.locator('strong').inner_text();task.get_by_role('checkbox').click();expect(task.get_by_role('checkbox')).to_be_checked();expect(task.get_by_role('checkbox')).to_be_enabled()
 assert page.request.get(BASE+'/api/dashboard').json()['stats']['coins']>before['coins']
 page.goto(BASE+'/#tasks');page.wait_for_load_state('networkidle');page.get_by_text('旧日任务与系统发布记录',exact=True).click();page.get_by_role('checkbox',name='撤销：'+title,exact=True).click();page.wait_for_function("async expected => (await (await fetch('/api/dashboard')).json()).stats.coins === expected",arg=before['coins'])
 checks.append('new home completion and original task undo keep exact server rewards')
 page.goto(BASE+'/#hidden-tasks');page.wait_for_load_state('networkidle');page.get_by_text('发现规则与数据使用说明',exact=True).click();page.get_by_text('记录授权与发现设置',exact=True).click();expect(page.get_by_label('启用隐藏任务发现',exact=True)).to_be_visible()
 page.goto(BASE+'/#random-events');page.wait_for_load_state('networkidle');page.get_by_text('启用状态与抽取频率',exact=True).click();expect(page.get_by_text('启用随机事件（保存后生效）',exact=True)).to_be_visible()
 checks.append('hidden and random settings remain available behind explicit disclosure')
 routes=['dashboard','profile','system','tasks','goals','growth','directions','interests','personality','skills','careers','achievements','rewards','reports','decision','research','expenses','feedback','settings']
 for width in [1440,1280,390,360]:
  page.set_viewport_size({'width':width,'height':1050 if width>700 else 844})
  for route in routes:
   page.goto(BASE+'/#'+route);page.wait_for_load_state('networkidle');assert page.locator('main').inner_text().strip(),route
   assert not page.evaluate('document.documentElement.scrollWidth>innerWidth'),(route,width)
   audit=page.evaluate(AUDIT);rows.append({'route':route,'width':width,**audit})
   if route in ['dashboard','profile','tasks','settings','rewards'] and width in [1440,390]:page.screenshot(path=str(OUT/f'{route}-{width}.png'),full_page=True)
 checks.append('19 routes at 1440/1280/390/360 pixels, text audit and desktop/mobile screenshots')
 page.set_viewport_size({'width':1440,'height':1050});page.goto(BASE+'/#settings');page.wait_for_load_state('networkidle');page.get_by_text('长期记忆与授权',exact=True).click();expect(page.locator('.memory-panel')).to_be_visible();page.get_by_text('账号重置与重新觉醒',exact=True).click();expect(page.locator('.reset-account-panel')).to_be_visible()
 checks.append('low frequency privacy and reset controls remain accessible in settings groups')
 page.goto(BASE+'/#system');page.wait_for_load_state('networkidle');page.screenshot(path=str(OUT/'system-desktop.png'),full_page=True)
 expected_console=[x for x in console if '409 (Conflict)' in x['text'] and x['url'].split('?')[0]==BASE+'/api/profile']
 unexpected_console=[x for x in console if x not in expected_console]
 current=page.request.get(BASE+'/api/profile').json()
 if current['avatarUrl']:
  current=page.request.delete(BASE+'/api/profile/avatar',data={'revision':current['revision']}).json()
 assert page.request.patch(BASE+'/api/profile',data={'revision':current['revision'],'nickname':'探索者 · 演示','bio':'独立演示账号，仅用于页面体验。'}).ok
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1050 if width>700 else 844})
  for route in ['dashboard','profile']:
   page.goto(BASE+'/#'+route);page.wait_for_load_state('networkidle');page.screenshot(path=str(OUT/f'{route}-{width}.png'),full_page=True)
 report={'expectedConflictConsole':expected_console,'checks':checks,'rows':rows,'pageErrors':errors,'consoleErrors':unexpected_console,'externalRequests':[r for r in requests if r.startswith('http') and not r.startswith(BASE)]}
 (OUT/'result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');browser.close()
 assert not errors,errors
 assert not unexpected_console,unexpected_console
 assert not any(r['bad'] for r in rows),[(r['route'],r['width'],r['bad']) for r in rows if r['bad']]
print(json.dumps({'checks':len(checks),'layouts':len(rows),'minimumContrast':min(r['minimum'] for r in rows),'pageErrors':errors},ensure_ascii=False))
