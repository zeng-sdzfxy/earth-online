import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
OUT=Path('artifacts/ui-refresh');checks=[];errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True)
 page=browser.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce')
 page.on('pageerror',lambda e:errors.append(str(e)))
 for theme in ['blue','green','dark','mist']:
  page.goto('http://127.0.0.1:3177/?theme='+theme+'#dashboard');page.wait_for_load_state('networkidle')
  expect(page.get_by_role('heading',name='今天，也向前一点。')).to_be_visible()
  assert page.locator('nav button').count()==5
  assert page.locator('body').get_attribute('data-theme')==theme
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.screenshot(path=str(OUT/(theme+'-desktop.png')),full_page=True)
  for label in ['任务系统','隐藏任务','奖励商店','随机事件','个人面板']:
   page.get_by_role('navigation').get_by_role('button',name=label).click()
   expect(page.locator('#crumb')).to_have_text(label)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  checks.append(theme+': five desktop pages and overflow')
  page.set_viewport_size({'width':390,'height':844})
  for label in ['个人面板','任务系统','隐藏任务','奖励商店','随机事件']:
   page.get_by_role('navigation').get_by_role('button',name=label).click()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (theme,label)
   if label=='个人面板':page.screenshot(path=str(OUT/(theme+'-mobile.png')),full_page=True)
  checks.append(theme+': five mobile pages and overflow')
  page.set_viewport_size({'width':1440,'height':1050})
 page.get_by_role('navigation').get_by_role('button',name='任务系统').click()
 first=page.get_by_role('button',name='完成：阅读专业书籍，整理一页笔记',exact=True)
 first.click();expect(page.locator('#coins')).to_have_text('190')
 page.get_by_role('button',name='撤销：阅读专业书籍，整理一页笔记',exact=True).click();expect(page.locator('#coins')).to_have_text('180')
 checks.append('demo completion and undo balance')
 page.get_by_role('tab',name='个人安排',exact=True).click();page.get_by_role('button',name='新建个人安排').click();expect(page.get_by_role('dialog')).to_be_visible();page.keyboard.press('Escape')
 page.get_by_role('tab',name='登记行动',exact=True).click();page.get_by_role('button',name='登记已完成行动').click();page.get_by_label('行动名称',exact=True).fill('示例行动');page.get_by_label('完成结果',exact=True).fill('已经完成示例行动');page.get_by_role('button',name='预览奖励建议').click();expect(page.get_by_role('dialog')).not_to_be_visible()
 checks.append('progressive task tabs and sample form')
 page.get_by_role('navigation').get_by_role('button',name='奖励商店').click();page.get_by_role('button',name='兑换',exact=True).first.click();page.get_by_role('button',name='确认兑换（仅示例）').click();expect(page.locator('#coins')).to_have_text('130');checks.append('demo shop explicit confirmation')
 page.get_by_role('button',name='更多功能',exact=True).click();assert page.locator('.more-grid button').count()==14;page.keyboard.press('Escape');checks.append('fourteen secondary feature entries retained in preview')
 page.get_by_role('navigation').get_by_role('button',name='随机事件').click();page.get_by_role('button',name='抽取一个事件').click();expect(page.get_by_role('heading',name='换一条熟悉的路')).to_be_visible();page.keyboard.press('Escape');checks.append('random event preview')
 page.get_by_role('navigation').get_by_role('button',name='隐藏任务').click();page.get_by_role('button',name='查看任务建议').click();expect(page.get_by_role('heading',name='观察一个好奇心')).to_be_visible();page.keyboard.press('Escape');checks.append('hidden task preview')
 for label,theme in [('A 清爽蓝白','blue'),('B 自然青绿','green'),('C 石墨深蓝','dark'),('D 雾蓝舒适','mist')]:
  page.get_by_role('button',name=label,exact=True).click();assert page.locator('body').get_attribute('data-theme')==theme
 checks.append('four theme controls and shareable query links')
 assert errors==[],errors
 (OUT/'result.json').write_text(json.dumps({'checks':checks,'pageErrors':errors,'formalDatabaseTouched':False},ensure_ascii=False,indent=2),encoding='utf-8')
 browser.close()
print(json.dumps({'passed':len(checks),'pageErrors':errors},ensure_ascii=False))
