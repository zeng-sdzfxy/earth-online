from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright,expect
import json
out=Path('artifacts/rewards-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1050});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept());base='http://127.0.0.1:3104'
    page.goto(base+'/#rewards');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Reward-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    expect(page.get_by_role('heading',name='认真成长，也好好奖励自己。')).to_be_visible()
    before=page.request.get(base+'/api/dashboard').json();coins=before['stats']['coins'];history=len(before['redemptions'])
    title='隔离验收奖励-'+str(uuid4())[:6]
    page.get_by_role('button',name='添加奖励',exact=True).click();page.get_by_label('奖励名称',exact=True).fill(title);page.get_by_label('所需系统币',exact=True).fill('10')
    page.get_by_role('button',name='保存奖励',exact=True).click()
    card=page.locator('.reward-card').filter(has=page.get_by_role('heading',name=title,exact=True))
    expect(card).to_be_visible();card.get_by_role('button',name='兑换奖励',exact=True).click()
    expect(page.locator('.history-row').filter(has_text=title)).to_be_visible()
    data=page.request.get(base+'/api/dashboard').json();assert data['stats']['coins']==coins-10;assert len(data['redemptions'])==history+1
    expensive=page.locator('.reward-card').filter(has=page.get_by_role('heading',name='继续积累的愿望',exact=True));expect(expensive.get_by_role('button',name='继续积累')).to_be_disabled()
    page.reload();page.wait_for_load_state('networkidle');expect(page.locator('.history-row').filter(has_text=title)).to_be_visible()
    page.screenshot(path=str(out/'desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(350)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(out/'mobile.png'),full_page=True)
    assert not errors,errors
    (out/'result.json').write_text(json.dumps({'checks':['LV5 shop','create reward','redeem and debit','single history','insufficient balance disabled','refresh','mobile layout'],'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8');browser.close()
print('Rewards browser: 7 checks passed; pageErrors=0')
