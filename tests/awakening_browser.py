from browser_ready import wait_for_isolated_server
import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE="http://127.0.0.1:3101"
scenario=sys.argv[1] if len(sys.argv)>1 else "NONE"
expected=scenario
out=Path("artifacts/ritual-browser")/scenario;out.mkdir(parents=True,exist_ok=True)
wait_for_isolated_server(BASE)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=["--use-angle=swiftshader","--enable-unsafe-swiftshader"])
 context=browser.new_context(viewport={"width":1440,"height":1000},reduced_motion="no-preference")
 page=context.new_page();errors=[]
 page.on("pageerror",lambda e:errors.append(str(e)))
 page.goto(BASE);page.wait_for_load_state("networkidle")
 assert not context.request.get(BASE+"/api/auth/status").json()["initialized"],"Restart isolated server before each scenario"
 page.get_by_label("宿主昵称").fill("混合评估验收")
 page.get_by_label("访问密码").fill("System-test-password-2026")
 page.get_by_label("确认密码").fill("System-test-password-2026")
 page.get_by_role("button",name="启动我的成长旅程").click()
 page.goto(BASE+"/#system");page.wait_for_load_state("networkidle")
 expect(page.get_by_role("heading",name="进入宿主初始化能力评估阶段")).to_be_visible()
 assert not any(word in page.locator('body').inner_text() for word in ['百炼','阿里云','API Key','deepseek'])
 assert context.request.get(BASE+'/api/system/state').json()['ai']=={'configured':True}
 page.get_by_role("button",name="保存草稿",exact=True).click()
 expect(page.get_by_text("问卷草稿已保存，下次登录可以继续。",exact=True)).to_be_visible()
 page.reload();page.wait_for_load_state("networkidle")
 expect(page.get_by_label("你当前的背景",exact=True)).to_be_visible()
 page.get_by_label("你当前的背景").fill("正在学习编程的学生，有两个小练习作品")
 page.get_by_label("你希望靠近的方向").fill("做出一个可以使用的软件项目")
 page.get_by_label("兴趣与愿意探索的领域").fill("编程、语言与数据")
 page.get_by_role("button",name="保存并继续问答",exact=True).click()
 page.wait_for_load_state("networkidle")
 page.get_by_label("math_1",exact=True).select_option("1")
 assert "比原价低 4%" in page.get_by_label("math_1",exact=True).inner_text()
 page.screenshot(path=str(out/"mixed-questionnaire.png"),full_page=True)
 stage_keys=[["learning","math","language"],["professional","execution","decision"],["fitness","social","emotional","finance","mindset"]]
 for stage,keys in enumerate(stage_keys):
  for key in keys:
   for i in range(1,4):page.get_by_label(f"{key}_{i}",exact=True).select_option("2")
   page.get_by_label(f"{key}_evidence",exact=True).fill("我最近完成了一次具体练习，先拆分步骤，再保存作品并核对结果，遇到困难后记录原因与改进。")
  if stage<2:
   page.get_by_role("button",name="保存并继续问答",exact=True).click()
   expect(page.get_by_label(stage_keys[stage+1][0]+"_1",exact=True)).to_be_visible()
   if stage==0:
    page.reload();page.wait_for_load_state("networkidle")
    expect(page.get_by_label("professional_1",exact=True)).to_be_visible()
  else:page.get_by_role("button",name="提交问答，开始系统分析",exact=True).click()
 expect(page.get_by_role("heading",name="进入天赋觉醒阶段")).to_be_visible()
 saved=context.request.get(BASE+"/api/system/state").json()["profile"]
 assert len(saved["answers"]["choices"])==33 and len(saved["answers"]["written"])==11
 page.screenshot(path=str(out/"natural-hologram.png"),full_page=True)
 page.route("**/api/system/awaken",lambda route:route.fulfill(status=503,content_type="application/json",body=json.dumps({"error":"隔离故障：请重试"})))
 page.get_by_role("button",name="开启天赋觉醒",exact=True).click()
 expect(page.get_by_role("heading",name="连接中断，觉醒尚未完成")).to_be_visible()
 assert context.request.get(BASE+"/api/system/state").json()["profile"]["talent"] is None
 page.get_by_role("button",name="返回并重试",exact=True).click()
 page.unroute("**/api/system/awaken")
 page.get_by_role("button",name="开启天赋觉醒",exact=True).click()
 expect(page.get_by_role("dialog")).to_be_visible()
 page.wait_for_timeout(4200)
 page.screenshot(path=str(out/"awakening-energy.png"))
 expect(page.get_by_role("button",name="收下结果，继续成长")).to_be_visible(timeout=15000)
 talent=context.request.get(BASE+"/api/system/state").json()["profile"]["talent"]
 assert talent["rank"]==expected
 page.wait_for_timeout(1200)
 page.screenshot(path=str(out/"awakening-result.png"))
 page.get_by_role('button',name='静音觉醒音效',exact=True).click()
 expect(page.get_by_role('button',name='开启觉醒音效',exact=True)).to_be_visible()
 page.get_by_role('button',name='开启觉醒音效',exact=True).click()
 page.get_by_role('button',name='静音觉醒音效',exact=True).focus()
 page.keyboard.press('Tab')
 assert page.evaluate("document.activeElement.getAttribute('aria-label')")=='觉醒音量'
 page.get_by_label('觉醒音量',exact=True).fill('20')
 audio=page.evaluate("""async()=>{const {synthesizeCue}=await import('/src/system/awakening-audio.ts');const context=new OfflineAudioContext(1,48000*5,48000);const gain=context.createGain();gain.gain.value=.2;gain.connect(context.destination);synthesizeCue(context,gain,'S',0);const rendered=await context.startRendering();const data=rendered.getChannelData(0);let peak=0,energy=0;for(const v of data){peak=Math.max(peak,Math.abs(v));energy+=v*v;}return {peak,rms:Math.sqrt(energy/data.length)};}""")
 assert audio['rms']>.001 and 0<audio['peak']<1,audio
 page.get_by_role("button",name="收下结果，继续成长").click()
 page.goto(BASE+"/#goals");page.wait_for_load_state("networkidle")
 page.get_by_role("button",name="我确认这条主线",exact=True).click()
 expect(page.get_by_text("宿主已确认",exact=True)).to_be_visible()
 page.goto(BASE+"/#system");page.wait_for_load_state("networkidle")
 if expected!="S":
  page.get_by_role("button",name="开始觉醒挑战" if expected=="NONE" else "开始晋升挑战",exact=True).click()
  for i in range(3 if expected=="NONE" else 5):
   expect(page.get_by_label("今日挑战行动记录",exact=True)).to_be_visible()
   page.get_by_label("今日挑战行动记录",exact=True).fill("我完成了一个二十分钟的专业小练习，保存具体作品并记录了过程、困难与下一步改进。")
   page.get_by_role("button",name="记录行动并推进挑战",exact=True).click()
   if i<(2 if expected=="NONE" else 4):
    expect(page.get_by_role("button",name="今日已记录，明天继续")).to_be_disabled()
    context.request.post(BASE+"/__test/advance-day",data={})
    page.reload();page.wait_for_load_state("networkidle")
  upgraded=context.request.get(BASE+"/api/system/state").json()["profile"]
  assert upgraded["talent"]["rank"]==("D" if expected=="NONE" else "C")
  assert upgraded["talentGrowth"]["status"]=="completed"
  page.screenshot(path=str(out/"challenge-completed.png"),full_page=True)
 else:assert page.get_by_role("button",name="开始晋升挑战").count()==0
 page.get_by_role("button",name="回看觉醒演出",exact=True).click()
 page.get_by_role("button",name="跳过动画，查看结果").click()
 expect(page.get_by_role("button",name="收下结果，继续成长")).to_be_visible()
 page.set_viewport_size({"width":390,"height":844})
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
 page.wait_for_timeout(1200)
 page.screenshot(path=str(out/"awakening-mobile.png"),full_page=False)
 page.get_by_role("button",name="收下结果，继续成长").click()
 page.get_by_role("button",name="补充能力评估",exact=True).click()
 page.get_by_role("button",name="保存并继续问答",exact=True).click()
 page.screenshot(path=str(out/"questionnaire-mobile.png"),full_page=True)
 assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
 page.get_by_role("button",name="保存并继续问答",exact=True).click()
 page.get_by_role("button",name="保存并继续问答",exact=True).click()
 page.get_by_role("button",name="提交问答，开始系统分析",exact=True).click()
 expect(page.get_by_role("button",name="回看觉醒演出",exact=True)).to_be_visible()
 export=context.request.get(BASE+"/api/export").json()["tables"]
 assert len(export["assessment_revisions"])==1 and len(export["goals"])==1
 assert json.loads(export["system_profiles"][0]["talent_json"])["rank"]==expected
 assert not errors,errors
 result={"status":"passed","scenario":scenario,"flows":["44-mixed-questions","draft-resumes-stage","continuous-anatomy","animated-reveal","failure-does-not-fabricate-result","fixed-grade","owner-model-hidden","audio-controls-and-nonclipping-waveform","no-reroll-replay",("challenge-growth" if expected!="S" else "highest-grade-boundary"),"mobile-scene-and-questionnaire","reassessment-preserves-talent-and-goal"],"pageErrors":errors}
 (out/"result.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8");print(json.dumps(result,ensure_ascii=False))
 browser.close()
