from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json
BASE='http://127.0.0.1:3152'
with sync_playwright() as p:
    b=p.chromium.launch(headless=True)
    page=b.new_page(viewport={'width':1440,'height':1000})
    page.add_init_script("const OriginalAudio=window.Audio;window.__voiceAudio=[];window.Audio=function(...args){const a=new OriginalAudio(...args);a.muted=true;window.__voiceAudio.push(a);return a};window.__localCalls=0;window.speechSynthesis.speak=()=>window.__localCalls++;")
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    assert page.request.post(BASE+'/api/auth/login',data={'password':'Voice-preview-2026'}).ok
    page.goto(BASE+'/#system');page.wait_for_load_state('networkidle');page.wait_for_timeout(6000)
    page.get_by_role('button',name='白龙少女任务助手',exact=True).click()
    panel=page.get_by_role('complementary',name='白龙任务面板')
    expect(panel.get_by_label('桌宠声线',exact=True)).to_have_value('online')
    expect(panel).to_contain_text('未启用精细表达控制')
    assert page.request.get(BASE+'/_test/stats').json()['calls']==0
    toggle=panel.get_by_role('checkbox',name='语音播放',exact=True)
    toggle.check()
    page.wait_for_function('window.__voiceAudio.length===1 && !window.__voiceAudio[0].paused')
    expect(page.locator('.dragon-bubble')).to_contain_text('语音已开启')
    slider=panel.get_by_label('桌宠音量',exact=True)
    slider.focus();slider.press('Home')
    for _ in range(6): slider.press('ArrowRight')
    assert abs(page.evaluate('window.__voiceAudio[0].volume')-.3)<.001
    panel.get_by_role('button',name='停止',exact=True).click()
    assert page.evaluate('window.__voiceAudio[0].paused')
    toggle.uncheck();toggle.check();panel.get_by_role('button',name='停止',exact=True).click();page.wait_for_timeout(900)
    assert page.evaluate('window.__voiceAudio.every(a=>a.paused)')
    page.request.post(BASE+'/_test/fail');toggle.uncheck();toggle.check()
    expect(panel.get_by_role('alert')).to_contain_text('语音')
    assert page.evaluate('window.__localCalls')==0
    page.screenshot(path='artifacts/chelsie-browser-desktop.png',full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.screenshot(path='artifacts/chelsie-browser-mobile.png',full_page=True)
    assert not errors
    result={'checks':['online-default-no-startup-synthesis','actual-blob-audio-and-bubble','per-player-volume','stop-and-late-suppression','failure-text-no-mechanical-fallback','mobile-no-overflow'],'mockOnly':True,'realSynthesisCalls':0,'pageErrors':errors}
    Path('artifacts/chelsie-browser-result.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result));b.close()
