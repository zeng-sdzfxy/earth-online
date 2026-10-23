import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:3110';out=Path('artifacts/m012-10/observation-browser');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1440,'height':1050},reduced_motion='reduce');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE+'/#growth');page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Observation-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click()
    page.goto(BASE+'/#growth');page.wait_for_load_state('networkidle')
    expect(page.get_by_role('heading',name='成长，有迹可循。',exact=True)).to_be_visible()
    rows=page.locator('.attribute-row');learning=rows.filter(has=page.locator('strong',has_text='学习能力'));math=rows.filter(has=page.locator('strong',has_text='数理能力'))
    expect(learning.locator('.attribute-score')).to_have_text('0');expect(math.locator('.attribute-score')).to_have_text('—')
    before=page.request.get(BASE+'/api/export').json();assert len(before['tables']['observations'])==1
    page.get_by_role('button',name='记录新自评',exact=True).click()
    dialog=page.get_by_role('dialog');expect(dialog.get_by_role('button',name='保存自评',exact=True)).to_be_disabled()
    dialog.get_by_label('学习能力',exact=True).fill('75');dialog.get_by_role('button',name='保存自评',exact=True).click();expect(dialog).to_have_count(0)
    expect(learning.locator('.attribute-score')).to_have_text('75+75');expect(math.locator('.attribute-score')).to_have_text('—')
    state=page.request.get(BASE+'/api/dashboard').json();assert state['stats']['exp']==300 and state['attributes'][0]['practice']==300
    exported=page.request.get(BASE+'/api/export').json();assert len(exported['tables']['observations'])==2
    assert all(r['source']=='self_report' for r in exported['tables']['observations'])
    page.get_by_role('button',name='记录新自评',exact=True).click();dialog.get_by_label('数理能力',exact=True).fill('0');dialog.get_by_role('button',name='保存自评',exact=True).click();expect(dialog).to_have_count(0)
    expect(math.locator('.attribute-score')).to_have_text('0');expect(learning.locator('.attribute-score')).to_have_text('75+75')
    page.reload();page.wait_for_load_state('networkidle');expect(learning.locator('.attribute-score')).to_have_text('75+75')
    page.screenshot(path=str(out/'assessment-desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth');page.screenshot(path=str(out/'assessment-mobile.png'),full_page=True)
    assert page.request.post(BASE+'/api/auth/logout',data={}).ok;page.reload();page.wait_for_load_state('networkidle')
    page.get_by_label('访问密码',exact=True).fill('Observation-preview-2026');page.get_by_role('button',name='进入指挥中心',exact=True).click();page.goto(BASE+'/#growth');page.wait_for_load_state('networkidle')
    expect(learning.locator('.attribute-score')).to_have_text('75+75');expect(math.locator('.attribute-score')).to_have_text('0')
    final=page.request.get(BASE+'/api/export').json();assert len(final['tables']['observations'])==3 and final['tables']['ledger']==before['tables']['ledger']
    assert not errors,errors
    result={'status':'passed','checks':['zero-versus-unknown','empty-save-disabled','partial-self-report','adjacent-score-change','unchanged-dimensions','provenance-export','practice-and-wallet-unchanged','reload-and-relogin','mobile-layout'],'pageErrors':errors,'source':'isolated in-memory database; no real model'}
    (out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(result));browser.close()
