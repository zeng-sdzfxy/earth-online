"""Browser layout only. Native smoke covers real IPC/login/model contracts."""
import functools
import json
import threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass
server = ThreadingHTTPServer(('127.0.0.1', 3141), functools.partial(QuietHandler, directory=str(root / 'desktop/pet')))
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
results = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            for name, width, height in [('desktop', 520, 720), ('narrow', 390, 720)]:
                page = browser.new_page(viewport={'width': width, 'height': height})
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.add_init_script("""window.petChat={onEvent:()=>{},act:async action=>{
                  if(action==='state')return {connected:true,preferences:{generation:0,revision:1,personality:'companion'},aiReady:true,usage:{available:false}};
                  if(action==='archives')return {items:[],nextCursor:null};
                  if(action==='history')return {items:Array.from({length:8},(_,i)=>({role:i%2?'system':'user',source:i%2?'pet-ai':'pet-user',content:'合成布局文字，只有版式验证。'.repeat(4),personality:'companion'})),nextCursor:null};
                }};""")
                page.goto('http://127.0.0.1:3141/chat.html')
                page.wait_for_load_state('networkidle')
                page.wait_for_selector('body[data-ready=true]')
                page.screenshot(path=str(root / f'artifacts/p004/chat-{name}.png'), full_page=True)
                metrics = page.evaluate("""({sendBottom:document.querySelector('#send').getBoundingClientRect().bottom,height:innerHeight,width:innerWidth,scrollWidth:document.documentElement.scrollWidth})""")
                assert metrics['sendBottom'] <= metrics['height'], metrics
                assert metrics['scrollWidth'] <= metrics['width'], metrics
                assert not errors, errors
                page.evaluate("""document.querySelector('#live').hidden=false;document.querySelector('#reply').textContent='合成未完成片段。'.repeat(30);document.querySelector('#error').hidden=false;document.querySelector('#error').textContent='合成错误提示：回复未完成，请查看历史或重试。已发送内容与可能的费用无法撤回。';""")
                pending_metrics = page.evaluate("""({sendBottom:document.querySelector('#send').getBoundingClientRect().bottom,height:innerHeight})""")
                assert pending_metrics['sendBottom'] <= pending_metrics['height'], pending_metrics
                page.screenshot(path=str(root / f'artifacts/p004/chat-{name}-partial.png'), full_page=True)
                results.append({'viewport':name,'sendVisible':True,'horizontalOverflow':False,'pageErrors':errors})
                page.close()
        finally:
            browser.close()
finally:
    server.shutdown()
    server.server_close()
(root / 'artifacts/p004/layout-result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(results,ensure_ascii=False))
