from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json
out=Path('artifacts/chat-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1050});errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    base='http://127.0.0.1:3103'
    page.goto(base+'/#dashboard');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Stream-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    expect(page.get_by_role('heading',name='今日行动清单')).to_be_visible()
    expect(page.get_by_role('heading',name='与系统对话')).not_to_be_visible()
    expect(page.get_by_role('heading',name='宿主初始化问答')).not_to_be_visible()
    page.screenshot(path=str(out/'dashboard.png'),full_page=True)
    page.get_by_role('link',name='进入系统核心').click()
    expect(page.get_by_role('heading',name='与系统对话')).to_be_visible()
    expect(page.get_by_role('heading',name='今日行动清单')).not_to_be_visible()
    before_reply_count=sum(m['role']=='system' for m in page.request.get(base+'/api/system/state').json()['messages'])
    message=page.get_by_role('textbox',name='发送给系统的消息')
    message.fill('我应该如何开始？');page.get_by_role('button',name='向系统发送消息').click()
    pending=page.locator('.streaming-message')
    expect(pending).to_contain_text('宿主，')
    assert '今天就从十分钟开始。' not in pending.inner_text()
    page.screenshot(path=str(out/'streaming.png'),full_page=True)
    expect(page.get_by_role('button',name='停止回复')).not_to_be_visible(timeout=10000)
    assert sum(m['role']=='system' for m in page.request.get(base+'/api/system/state').json()['messages'])==before_reply_count+1
    page.reload();page.wait_for_load_state('networkidle')
    assert sum(m['role']=='system' for m in page.request.get(base+'/api/system/state').json()['messages'])==before_reply_count+1
    message.fill('验证失败');page.get_by_role('button',name='向系统发送消息').click()
    expect(page.get_by_role('alert')).to_contain_text('连接中断')
    expect(page.locator('.streaming-message')).to_contain_text('宿主，')
    page.reload();page.wait_for_load_state('networkidle')
    message.fill('停止看看');page.get_by_role('button',name='向系统发送消息').click()
    expect(page.locator('.streaming-message')).to_contain_text('宿主，')
    page.get_by_role('button',name='停止回复').click()
    expect(page.get_by_role('alert')).to_contain_text('已停止接收')
    page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(350)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=str(out/'mobile.png'),full_page=True)
    assert not errors,errors
    (out/'result.json').write_text(json.dumps({'checks':['distinct pages','progressive text before completion','single persisted reply','refresh history','failure preserves visible partial','stop reply','mobile width'],'pageErrors':errors},ensure_ascii=False,indent=2),encoding='utf8')
    browser.close()
print('Chat browser: 7 scenarios passed; pageErrors=0')
