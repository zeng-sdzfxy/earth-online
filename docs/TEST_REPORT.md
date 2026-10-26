# 测试报告与证据

## UI010 按句同步与去爆音（2026-10-27，待人工验收）

最终343/343业务测试通过，live-voice-tests-final.log；新增6项包括当前首句先于整篇合成/取消丢队列、播放标记切句、240字与最多8段、波形首尾为0且中间保持。旧播放器测试按真实连续时钟验证尾样本保留、取消停止音源、上下文复用及退出关闭。类型构建live-voice-build.log与格式live-voice-format.log通过，原Three.js体积提示保留。

完整原生123/120项及启动/退出/重启退出0，live-voice-native-verified.log，artifacts/p001/native-1793050309008。新增真实Electron按句控制器→PCM→preload/renderer→音频时钟ACK→气泡链路：第一句在剩余答复尚不存在时已播放并显文，第二句后完成不重复朗读，音频排空再显示完整答复；另验证多次发声不重建AudioContext。使用静音PCM，不冒充用户音箱爆音、真实云端首包或声线质量通过。

失败记录保留：live-voice-native.log旧鼠标注入断言失败；live-voice-native-final.log测试返回构造函数导致Electron结果不能克隆，只改测试返回true后完整通过，未放宽产品断言。原红测live-voice-red.log/live-voice-pop-red.log。文档13必需/63需求与差异检查通过。

实际桌宠从51612重启为54748，正式服务44628/3120=17644保持，未改密码/正式业务数据，无新增真实TTS测试、push或部署。原生临时语音会话需本人重新连接。UI009的整篇完成后合成策略已被用户最新同步要求取代，生成中的完整短句明确未完成；历史保存规则仍由原服务端控制。

## UI009 流式首片验证（2026-10-26，待人工验收）

新红测speech-latency-red.log/native-red.log复现原实现缺少流式输出。初次完整原生在PCM首片start=[]断言失败（speech-latency-native.log），原因是preload旧事件白名单；speech-latency-preload-red.log复现后仅追加audio-pcm/audio-done，未放宽断言。

最终337/337业务测试通过（speech-latency-tests-final.log），其中新增7项验证服务端首片/截断、HTTP逐片flush/缓存/撤销、桥接首片转发、控制器停止抑制迟到、沙箱白名单、音频时钟连续排队与释放。专项speech-latency-focused-final.log。类型/构建通过speech-latency-build.log（原Three.js体积提示保留），格式speech-latency-format.log通过。

完整原生退出0，119/116项及启动/退出/重启通过（speech-latency-native-final.log，artifacts/p001/native-1793028243370）；真实Electron静音PCM首片在done前start，最终片段排空才end，旧Blob与严格ACK保留。文档13必需/63需求和差异检查通过。实际服务44628健康/schema9，桌宠51612可见online/置顶true，3120=17644保持。

未调用真实云端合成或写正式业务数据。模拟/原生证据不代表云端毫秒测量或主观体验验收；文字仍正常流出，完整回答验证后才合成，回答生成与云端首包等待仍存在。

## UI008 在线千雪最终接线验证（2026-10-26，当前）

从77a5ba2开始，本轮330/330业务测试通过，artifacts/chelsie-tests-verified.log；新增20项（固定试听4、后端6、网页播放器2、原生桥接/播放器7、陪伴措辞1）。类型与构建通过chelsie-build-verified.log，保留原Three.js体积提示；格式通过chelsie-format-check.log，差异检查0。没有把模拟调用计为真实模型质量或计费验收。

`python tests/voice_browser.py`最终在全新3152内存夹具通过6项：在线默认/启动不合成、真实Blob音频元素与气泡、音量、停止/迟到抑制、错误不机械回退、390手机无横溢。pageErrors=[]/realSynthesisCalls0，chelsie-browser-final.log及chelsie-browser-result.json，截图chelsie-browser-{desktop,mobile}.png。一次复跑误用仍保留fail=true/calls>0的旧夹具而启动计数断言失败，重建夹具后通过，未放宽业务断言。

原生新增与相关旧测试26/26；真实Electron静音PCM与严格ACK专项2/2通过。最终完整回归 `npm run pet:full-smoke` 退出0，首次117项、重启114项通过，日志 artifacts/chelsie-native-recheck.log，目录 artifacts/p001/native-1793027484251。初期置顶环境失败、音频专项提前创建隐藏投影导致窗口数失败、旧问候称谓断言失败均保留记录；已将专项放到原前置检查后、统一宿主称谓。一次原生鼠标注入未触发旧点击断言（chelsie-native-complete.log），保留严格断言复测后通过，未以放宽断言替代验证。音色质量仍待本人体验。

真实调用证据：原三次固定尝试0通过校验，首版诊断过粗无法确定根因；追加唯一qwen3-tts-instruct-flash试验HTTP404/InvalidParameter、无音频，记录voice-audition/2026-10-26-chelsie-one/result.json。只读模型列表200，仅可见基础flash/realtime；实际实现默认基础flash/Chelsie，不发送无效指令，状态expressionControl=false。没有额外固定合成，费用未知，用户已批准运行期当前朗读文字用途。未实际认证基础声线听感，不假报温柔/活泼调音成功。

正式服务32296/schema9/health ready、语音登录页200；真实桌宠38592可见/原偏好保留。无正式账号登录/测试写入、无密钥修改、push或部署。重启时曾因自动审批额度故障未执行，用户继续后成功。下一步本人连接并体验，实际状态与提交以HANDOFF和本轮工具为准。

## UI008 试听与失败记录（2026-10-26，开发中）

新增 `tests/voice-audition.test.ts`：缺模块红测后3项绿，HTTP200业务失败用例先红后绿，最终4/4；覆盖固定三文案、单请求不重试、音频下载不带Bearer/记录无签名URL、失败/无效WAV/非法host拒绝。`npm run check`通过。本轮不重跑上轮310业务/14浏览器/原生115与112，原数字仍为77a5ba2历史证据。

获准实际3次尝试，`artifacts/voice-audition/2026-10-26-three-samples/result.json`记录attemptedCalls3/completed0/livePetChangedfalse，voice-audition-run.log未含密钥/签名URL。由于首版诊断过粗，无法确定准确失败环节；没有真实样片/准确费用证据，不能报成功或0元。之后未追加合成，仅公共无鉴权GET查连通，官方Cherry WAV793004字节/16.52秒可解析；补安全分类与HTTP200错误识别不代表线上根因已修复。

3151官方播放器由真实浏览器验证3音频readyState4、16.52/13.8/17.78秒、静音播放互斥、390无横溢、pageErrors=[]、additionalSynthesisCalls0；证据artifacts/voice-audition-player-result.json及voice-audition-page.png。音频来自官方公开页面，非本次生成，未下载后冒充样片。运行中的桌宠与正式数据不改；风格/自然度等待本人听选。格式/文档与本地提交以本轮最后工具记录为准。

## UI001–UI007 最终验证（2026-10-26）

基线5dd71ae（上一轮方案提交）+本轮开发，起始未提交内容均为上次中断的本任务文件，未重置丢弃。用户已确认React19+Three.js。最终命令与证据：

- `npm test`：310/310，通过；artifacts/ui-refactor-tests-final.log。新增九项映射/空值/证据/扫描时序4、归档删除6、重置领域5+HTTP1、桌宠候选4、本机语音2、随机/改期4、原生控制1，共27项，相对283基线增加27。
- `npm run build`：类型与生产构建通过，artifacts/ui-refactor-build-final.log；Three.js原有大于500kB分包提示保留，不称性能验收。最后仅独立预览fixture增加身份横幅，与业务/构建包无关。
- `python tests/ui_refactor_browser.py`：14项通过，artifacts/ui-refactor-browser-verified.log和ui-refactor/browser-result.json，pageErrors=[]、consoleErrors=[]。真实Playwright浏览器+3150独立数据库/模拟模型：九项与真实字段、原评估依据、扫描重入、随机接受、重复完成只发一次、候选取消/批准、未来改期、单条取消/删除/详情清空、批量/全部删除、390手机无横溢、减少动画、WebGL失败保留数值、隔离账号取消重置再确认清除回新建入口。
- `npm run pet:full-smoke`：最终首次115/独立重启112，通过；artifacts/ui-refactor-native-final.log与artifacts/p001/native-1792982893835/{first,restore}.json。保留原P004输入/投影/任务提醒/语音/位置等回归，新增真实置顶、滚轮renderer→IPC→规范尺寸、固定鉴权网页任务入口；置顶同步回答投影。原生任务操作打开网页面板，不把主站Cookie/任务写权限给原聊天renderer。
- `npm run format:check`通过，artifacts/ui-refactor-format-check.log；`node scripts/check-docs.mjs`通过13份必需文档、63项覆盖与本地链接；Python AST通过；默认项目换行配置下`git diff --check`退出0，artifacts/ui-refactor-diff-check.log。一次临时禁用autocrlf的检查将现有CRLF误判尾空格，未改仓库配置或批量重写文件，按项目默认配置复核通过。下方中间测试与失败保留，不代替本节最终结果。

失败链：host-panel先缺模块红测再4项绿；companion-local先缺服务、后次日预算Missing expected exception红测，修复后4项绿；pet-extra-controls先缺stepScale红测再绿。浏览器首次扫描class冲突，修为scan-phase；后续失败是alertdialog/精确按钮/新增提示checkbox的选择器歧义，修正为实际可访问角色和标签后全部通过。原生首次点击偶发idle，第二轮旧偏好白名单缺alwaysOnTop；补实际缩放坐标与有界状态等待、更新新增字段契约，并新增窗口级检查后最终115/112。没有把失败输出换成假通过，也未把合成模型当真实语义验收。

截图artifacts/ui-refactor/desktop-system.png、desktop-pet-tasks.png、mobile-system.png、mobile-pet-tasks.png、fallback-system.png、settings-reset.png；桌面、手机和任务截图已查看。正式3000仅健康/ready只读检查，重启前后schema9、systemReady true；PID49484，3120 PID17644。最终3150 PID30880为新的可体验合成账号，非浏览器最后被重置的夹具；真实桌宠10108日志pet-ready/visible true/online。首次重启自动审批额度报错未执行，用户继续后成功重启。无正式登录/业务写测试/密钥修改/模型调用/生产部署。

限制：未本人确认音色与输入手感、多屏/物理DPI、低配GPU或长期运行性能；浏览器语音仅已安装本机中文声线，第三方TTS只有接口、道具库存尚无，因此不承诺道具到账。任务候选10分钟/进程内缓存，重启须重申请；改期网络结果不明时先刷新，重复原请求安全拒绝，不新建第二份；归档删除重启后的旧revision拒绝，不承诺持久回放成功。所有状态待人工验收。

## UI001 重构设计与基线核对（2026-10-25）

本轮仅需求/设计文档：开始基线 `7b77778`，Git 干净，分支 master；Node v22.19.0、npm 10.9.3 和 Git/PowerShell 在 `D:\地球online` 成功执行，未发现必须改英文目录的证据。正式 3000 与模拟 3120 只读 `/api/health` 均 status=ok/systemReady=true；正式 `/api/ready` 返回 ready/schemaVersion=9。PID47036/17644 保留，不重启服务，不登录正式账号或运行重置脚本。

范围为 [UI001 设计](FRONTEND_REFACTOR.md)，尚无新功能实现；历史 283 项/原生112与109项不是本轮重跑结果。`node scripts/check-docs.mjs` 已退出 0：13 份必需文档、63 项需求覆盖和本地链接通过；`git diff --check` 已退出 0。框架选择待回复，未运行新界面的类型/构建/业务/浏览器/原生测试，不声称视觉或功能验收通过。

## P004 直接输入与全息回答（2026-10-25，最新）

从fa0263b干净恢复，先核对全部必需文档/Git/3000/3120。新增8项：pet-reply-layout 3（右上优先/靠右翻左、负坐标/多屏DIP/小工作区、200次规范尺寸不累积）、pet-inline-chat 4（无需辅助窗可完成、owner关闭与迟到抑制、跨入口单次锁/真实生命周期、固定IPC不能扩大权限）、pet-inline-view 1（执行实际客户端脚本，模拟元数据延迟，Escape后不能发AI且保留草稿）。layout-red缺模块、owner-red四项失败后实现；cancel-prepare-red模型调用1本应0，增加发送epoch失效后green调用0。最终283/283（tests-verified.log），类型/构建/格式通过，旧Three.js体积提示保留。没有业务API/数据库/模型配置变更。

原生pet:smoke首次61/重启64，native-first.log；首次完整native-full-first.log111/108。随后加强实际键盘验证的native-final.log失败，Contextual inline answer missing：只靠默认表单行为没有从Return事件提交；补明确keydown处理，组合态/isComposing或229不提交后，native-enter.log最终112/109通过。不是把失败换成脚本提交掩盖。真实IME选词仍须本人确认，未冒称物理手工验收。

最终增加预发送取消修复后native-verified.log仍112/109通过，证据artifacts/p001/native-1792935028752/{first,restore}.json；inline-input/reply-right/reply-left/reply-projection截图已查看。覆盖初次原密码合成登录保留草稿不补发、无强制辅助窗、快速两次提交仅1次模型、严格输入焦点保持、真实Return事件、单次上下文复位、右上/左上钳制、只读投影API/纯文本防HTML、关闭历史不误停角色owner、停止/隐藏不补播；原P003提醒、SAPI合成WAV、尺寸/拖动/位置/故障恢复、沙箱和跨进程偏好均保留。投影不可聚焦、鼠标穿透使用原生配置验证；多屏其他DPI仍单位模拟，不当作物理实测。

本轮所有AI为3140独立合成夹具，无新增真实模型调用、图像生成或正式登录/测试写入。P004原1次真实模型证据保持历史身份，未称重跑/质量或账单验收。实际预览改默认角色+输入，不打开辅助聊天窗；3000/3120原服务不重启、schema9及全部账号/密码/等级/聊天/记忆/历史/密钥保留。实际PID/清理/最终提交见PROGRESS最新节；待人工验收，无push部署。

## P004 白龙真实对话（2026-10-25，最新）

基线3417b82/Git干净，先读AGENTS/交接及必需文档。新增15项：pet-chat 9（默认最小text/空上下文、命令无业务执行、仅当前白龙上下文与归档历史、幂等/标识冲突、取消保留用户输入/显式重试、语气/归档竞态失效、额外权限/未知retry/旧revision拒绝、三语气与超长、并发与过期、105条分页），pet-chat-bridge 4（独立session网络白名单、断开迟到读取、缺done不能完成、输入限界），pet-chat-http 1（auth/Origin/query/严格body/幂等/流式done/归档历史/登录页），pet-chat-view 1（未知价不显示零，已知估算与提醒标注）。最终275/275（artifacts/p004/tests-verified.log），类型/生产构建build-verified.log与format-verified.log通过；保留既有Three.js体积提示。

红测与修复：service-red、bridge-red缺模块；service-first/http-first/bridge-first通过。native-first关闭后立即重开命中了旧窗口closing状态，末尾null.close失败；真实窗口管理增加closing/reopen/disposed机制，closed后才重建，native-second首次92/重启89通过。layout-red发现520×720发送按钮bottom748.375超出视口，改flex历史滚动区/输入固定，并清理归档后不相关的live片段；layout-verified两组520/390通过，含长片段/错误状态、无横向溢出/发送可见、pageErrors=[]。版式脚本使用stub桥接，不替代原生真实IPC/HTTP。usage-view-red先缺模块，提取同一实际显示函数，补无已知计价时费用待确认，275项全量通过。

最终npm run pet:full-smoke首次94项/独立重启91项（native-final.log；artifacts/p001/native-1792914968924/{first,restore}.json、chat-history/chat-narrow图）。覆盖真实原密码合成登录、独立非persist会话/无远程preload、发送主frame隔离、登录不调用模型、最小与单次上下文、流式显示/完整才朗读、HTML纯文本、失败手动重试不重复用户消息、停止/关闭抑制迟到AI、语气/确认归档/旧历史只读、关闭立即重开无重放、窄原生窗口布局；原P003提醒、四档大小/120次拖动/透明/托盘/位置/偏好写失败/语音WAV/沙箱回归保留。最终主界面仍无常驻面板。原生截图和最终窄版浏览器截图已查看，程序化输入不代替本人实际操作。

真实模型仅执行tests/pet_chat_real.ts一次：独立artifacts/p004/real-22255a6f-3e58-46a8-b024-dea6bc521483/synthetic.sqlite与usage.sqlite，复用现有密钥只读加载，无正式数据库。real.log/result.json记录1次调用/11段/完整30字、两条历史，unknown=1/priced=0；无记忆提取或其他AI调用，不作为语义质量/账单准确度验收。测试用SAPI写WAV未播放扬声器，音色仍待本人。

最后仅CLI --chat用于打开真实输入窗，并检查可运行预览；默认启动仍只有角色。正式3000使用原库重启新路由、health ok/systemReady true/ready schema9/initialized true，连接页200、未登录chat/state401；3120原模拟保留。新桌宠37380已打开「和白龙少女聊天」，PID/日志在artifacts/p004，正式PID47036；没有正式登录/造数据/改密钥。清理本轮独立临时库与已退出native缓存/重复WAV，保留必要usage/日志/截图/原件和有效预览，清单与提交见PROGRESS顶部。A001–A007及桌宠仍待人工验收，P005未交付，无push/部署。

## 移除常驻面板（2026-10-25，最新）

从7eff7b6干净恢复，用户截图明确要求移除下方整块控制区。先调整原生断言：待机section/nav/button数量0且气泡hidden，red.log实际controls=8/bubbleHidden=false失败。随后移除面板DOM及按钮事件/状态绑定，保留不可见状态文本用于错误/离线契约验证；角色占窗口，临时气泡独立叠放，不占常驻面板位置。大小、语音、任务连接等继续固定原生菜单，不改权限/API/业务数据库。

artifacts/pet-minimal/native-first.log首次60项/独立重启63项通过，artifacts/p001/native-1792912833116/{first,restore}.json与idle/speaking/size截图留证，idle/speaking已查看。覆盖无常驻控件、清除气泡立即隐藏、静音文字8.2秒后已隐藏，以及四档大小、120次拖动不增长、菜单/快捷键、语音口型/离线/偏好故障/独立重启与隔离安全。窗口仍透明；说话气泡小于原面板，待机完全消失。renderer语法/格式/diff和文档检查通过；本轮界面反馈未重复260项业务测试/构建或历史任务夹具，相关历史通过保持历史身份。

实际桌宠替换、临时文件清理和提交见PROGRESS顶部。3000/3120保留不重启，未读取/写入正式业务数据、未修改密码/模型密钥、未调用模型/注册启动项、无push/部署。临时任务会话随桌宠重启需原密码重新连接。实际桌面体验仍待本人验收。

## 拖动不放大与四档大小（2026-10-25，最新）

基线08aa523/Git干净；独立artifacts/pet-size/probe.cjs在真实Electron/150%DPI复现：初始261×441，40次setPosition回读301×481，40次明确260×440 setBounds回读261×441（probe.json）。根因是位置API重复使用原生舍入宽高。改为主进程从所选比例计算规范宽高，每次位置更新明确setBounds，绝不反馈原生尺寸；固定四档与WebContents zoom同步，偏好与位置分别保存，业务API/DB不变。

tests/pet-size.test.ts先缺模块失败（red.log），实现后3/3（green.log）：200次舍入模拟不增长、四档/工作区恢复/固定白名单、旧配置兼容与无界值回100%。最终全量260/260，tests-final.log；build-final.log和format-final.log通过，原有构建体积提示仍在。

原生native-red.log：120次拖动从261×441至380×560失败，已复现原bug；native-first.log修复后260/261的正常舍入被过严相等断言拒绝，改为相对设定尺寸±1DIP（不允许累计）。native-second.log首次57项/独立重启60项通过；artifacts/p001/native-1792911871429/{first,restore}.json记录120次移动/四档尺寸和内容zoom/控件无裁切/125%重启保存，以及原语音、动态、隔离、位置与故障回归。本轮pet:smoke未启用3140任务夹具，不把历史full-smoke61/57说成本轮重跑。size-75/150截图已查看。

未调用模型/生成素材/改启动项，未重启3000/3120、未登录或写正式业务库。尺寸只保存在本机pet偏好；正式桌宠替换后临时任务连接需本人重连。截图/日志/必要WAV保留，临时缓存按精确目标清理。真实鼠标手工/多屏不同物理DPI仍待人工验收。最终预览/清理/文档与本地提交见PROGRESS顶部。

## P003 语音/提醒与动态反馈（2026-10-25，最新）

从ba4d4cc干净恢复，新增26项测试：pet-tasks 3（今日/当地日期/只读HTTP）、pet-reminders 7（窗口/冷却/去重/新鲜度/抑制）、pet-motion 2（共用真实网格算法/停播/边界）、pet-speech 5（stdin/取消/故障/静音/已结束气泡清理）、pet-companion 6（异步撤回/保存失败/唤醒/空任务）、pet-bridge 3（退出/关闭与迟到读取）。最终npm test 257/257，tests-final.log；build-final.log类型及构建通过，原有Three.js体积提示仍在。

首败保留：red.log缺模块；core-first.log文案今日/今天断言差异后统一；companion-first.log过度间隔重置阻止正常每小时提醒，改由真实suspend/resume显式重置；speech-clear-red.log结束后气泡无法清理，保留lastId修复；bridge-red.log断开/关闭期间旧响应仍能恢复连接，加入generation失效。对应core-verified、companion-verified、speech-clear-green、bridge-verified、logic-verified通过。build-first.log合成provider缺source类型，补test来源后最终构建通过。

原生npm run pet:full-smoke通过首次61项/重启57项（native-first.log；artifacts/p001/native-1792910137891/{first,restore}.json）。验证真实mesh帧变化/焦点无外框、动作与口型/语音事件、真实SAPI合成、静音文字、非持久会话登录/最小投影、启动不补播、任务完成后挑下一项、免打扰/休息/唤醒冷却/日内去重/独立重启、断开401；开机启动API用stub断言2次固定path/args切换，没有改注册表/实际启动项。保留P001/P002透明/托盘/恢复/沙箱/IPC/路由/偏好写失败检查。speaking/greet截图已查看，voice-verified.wav实测22.05kHz单声道19.69秒、PCM峰值4428，测试写文件未播放音箱，不能称听感已验收。

tests/pet_connect_browser.py在3140独立合成库验证桌面700×700/手机390×844：仅原密码登录、错误密码、成功连接、投影只有规定字段、范围参数400、退出后401、无横向溢出、pageerror=[]/外部请求0。browser.log首败是测试退出请求缺JSON头，现有415保护正确拒绝；补测试Content-Type后browser-verified.log及browser-result.json两组通过，connect-mobile.png已查看。没有改生产退出规则。辅助with_server退出遗漏tsx子进程，随后核对命令/端口后清理本轮夹具。

未重复历史17组完整浏览器回归，本轮跑新连接页两组与全量257测试。所有注册/完成/时钟变化发生在artifacts独立库；正式仅health/ready/auth-status和未登录投影保护核验。正式3000原库重启加载路由，schema9/initialized true；3120保留。未修改正式账号/密码/等级/记忆/历史/模型密钥，无业务模型调用。一次内置imagegen口型编辑，提示词/来源见ADR002。Windows UI工具历史helper初始化失败仍不作为物理人工证据；实际听感/开机/多屏/真实睡眠和长期资源待人工验收。格式/文档/清理及提交收口见PROGRESS顶部。

## P002 动态/交互（2026-10-25，最新）

起点1eeeefc/Git干净，读交接与必需文档，正式3000/模拟3120及原静态预览16476在运行。新增tests/pet-interaction.test.ts十项：自动眨眼返回、旧deadline中断、拖动不点击/保留休息、暂停/系统减少动画、隐藏不补播、取消/非法动作、原生光标差/阈值、拖动超时/取消/非法点、偏好严格解码和固定路由。red.log缺模块首败，随后10项及连同位置19/19通过，最终全量231/231（artifacts/p002/tests-first.log），类型/构建build-first.log与format-verified.log通过，旧Three.js体积提示保留。

原生最终首次39项/独立重启41项通过（native-isolated.log；artifacts/p001/native-1792906821726/first.json、restore.json，idle/greet/rest/paused-interaction.png已查看）。真实渲染像素随动画变化、真实5秒眨眼/180ms恢复、表情PNG完整decode、点击和键盘、休息中断、暂停/隐藏/恢复、系统减少动画窗口媒体模拟、原生右键/Shift+F10菜单、6条菜单固定URL（拦截浏览器打开调用）、偏好新进程保持/写故障可见及恢复，原有透明/托盘/位置/沙箱/IPC白名单/弹窗拒绝与console error=[]均通过。拖动由光标夹具驱动实际窗口，未声称物理手工拖动验收。

首败如实保留：native-first.log休息状态异常未独立确定原因；native-diagnostic.log拖动测试在边缘，真实恢复正确钳制导致位移断言失败，改为屏幕内夹具。native-verified.log眨眼等待失败时诊断记录测试步骤外的真实指针输入/拖动，重置了待机时间；测试窗口专用鼠标穿透与等待不抢焦点后最终通过，正常预览保持可交互。未修改状态机掩盖输入干扰；Windows UI工具本轮仍helper初始化失败，不能把程序化原生事件写成物理手工体验。

本轮两次内置imagegen编辑原立绘，新增闭眼/招手PNG，均1024×1536RGBA，原件与原立绘保留；提示词在ADR002。Pillow只读检查透明通道，无图像编辑。主业务Web/API/schema v9与所有正式账号/密码/等级/记忆/历史/密钥未改，未调用业务AI、不push/部署、不整库哈希或旧checkout比较。未重复原17组浏览器回归，历史结果保持历史身份；新菜单不携身份/令牌、不绕过现有封印。最终预览/文档/清理和提交结果见PROGRESS最新节。

## P001 白龙少女外观反馈（2026-10-25，最新）

从11c4576干净工作区恢复，只改静态外观/窗口尺寸与相关验证，不扩P002/P004能力。先将位置测试改为260×440DIP验收，4项失败（artifacts/p001-visual/size-red.log），再调整policy/HTML/CSS/资源与拖动文案，9项通过（size-green.log）；旧业务断言未降低。

内置imagegen生成白龙成年女性全身图，复制进desktop/pet/assets/white-dragon-v1.png，保留生成原件；Pillow只读取检查RGBA/1024×1536/alpha含0，未用于编辑。原图有真实透明通道，最终原生截图也验证透明/可见像素。参考只用于识别常见白龙娘方向，未确认具体抖音视频，不把生成图说成原版或Live2D。

全量221/221、build-verified.log/format-verified.log通过，原Three.js体积提示仍在。原生首次20项/独立重启21项（native-first.log，artifacts/p001/native-1792905221321/{first,restore}.json、pet.png）通过；新增本地图decode/自然尺寸/角色与控制区无裁切遮挡断言，原透明、托盘、重复启动、工作区边界、位置写失败/恢复、离线/权限检查保留。截图已实际查看；仍只有单屏150%真机，物理多屏/休眠/鼠标级操作未补验。

核对原桌宠主PID40868后替换为白龙预览，最新PID/log在artifacts/p001-visual，旧缓存/位置文件保留。正式3000/3120未重启，无业务数据库/schema/API/账号/密钥改动，无业务模型调用、push或部署。图片生成使用内置图像工具，不等同于正式业务AI连通/费用验证。文档/清理/提交结果见PROGRESS最新节。

## P001 Windows 原生载体（2026-10-25，最新）

起点1e26a05、工作区初始干净；读取交接与必需文档，3000/3120和正式health/ready v9确认。新增tests/pet.test.ts九项：主屏任务栏/负坐标副屏/屏幕移除及间隙/100–200%合成DPI不重复缩放/小屏损坏文件/位置版本及数值边界/服务状态/动作白名单/原生DPI取整留量。首败red.log缺模块；原生发现288→289DIP后dpi-red.log新增失败，再修实现。最终221/221见artifacts/p001/tests-verified.log；未降低原业务测试断言，不运行正式数据测试。

`npm run pet:smoke`真实Electron首次19项/新进程重启20项通过：native-final.log，native-1792902898695/first.json、restore.json、pet.png。Windows真实单屏workArea=1707×1019DIP、scaleFactor=1.5；透明alpha和可见像素、置顶/固定尺寸、沙箱/Node隔离/固定IPC、真实托盘创建/菜单回调、隐藏/恢复、重复启动只恢复原窗口、独立位置文件/重启恢复/写故障提示恢复、离线和模型不可用区分/实际loopback健康恢复、弹窗拒绝、console error=[]。截图已实际查看，未用进程存在代替渲染证据。

首轮native-second.log是getBackgroundColor返回六位RGB导致测试断言失败，未通过该getter冒充alpha验证；native-third/diagnostic.log定位本机150%下窗口实际height=289而工作区边缘算法按288，先补失败测试再加2DIP留量，native-dpi.log与最终通过。禁止的exec动作拒绝为预期错误，不能将该审计错误当业务异常。显示器变化/resume通过事件注入，负坐标及其他DPI为合成数据，未声称物理多屏/真实睡眠/鼠标拖动实测通过。

Node默认运行时下载器卡在零字节，停止核实身份的本轮下载进程；PowerShell/curl整包下载超时留部分文件。分段命令第一次被自动审核服务额度限制而未执行；用户继续后才完成相同官方GitHub运行时分段合并及包内SHA256校验（ae53887a23bb640369c93dbd38c408a2af5c0deb86f2fa76c6c244cb444b7f47）。未降低TLS/关闭证书验证或替换未知来源二进制。native-first.log保留初次下载失败。Windows UI工具重试/重置后及备用通道均因helper初始化失败，鼠标级UI检查未完成。

类型构建build.log、最终format-verified.log通过；Three.js522.51kB原提示保留。本轮不改Web/API/SQLite/schema，因此未重复原17组浏览器回归；其上一轮通过仍为历史证据。新增Electron45.0.0精确锁定；audit.json的既有body-parser/zod两项high保留，未自动跨主版本升级，不把本轮当生产安全认证。最终文档/build/清理与预览只读结果见PROGRESS最新记录。不调用真实模型，不发送正式聊天/记忆，不改账号/密码/等级/密钥，不push/部署、不整库哈希或旧checkout比较。

更新：2026-10-14。此文档记录实际运行，不将测试计划视为通过。

## 1. 环境

- Windows / PowerShell，工作区 D:/地球online。
- Node v22.19.0，npm 10.9.3，Git 2.53.0.windows.1。
- 项目 TypeScript + tsx + Node test runner，SQLite 内存库。
- Node 输出 SQLite experimental 提示；当前测试未因该提示失败。

## 2. 最近实际结果

2026-10-14 R006：待人工验收。16/16 业务测试和 21 类隔离浏览器回归通过，页面异常 0；类型、构建、格式、文档检查通过。正式预览 3000 已升级 v4，16 张原业务表数据哈希一致。新增按进度阶段提示与 5 秒一圈旋转。完整证据和人工步骤见本文末尾 R006 记录及 HANDOFF.md。下方为历史记录。

| 命令 | 结果 | 范围 |
| --- | --- | --- |
| node --experimental-strip-types --test tests/domain.test.ts（实现前） | 失败 | 缺 store 模块，确认测试先于实现 |
| node --experimental-strip-types --test tests/domain.test.ts（实现后） | 通过 7/7 | 领域不变量 |
| npm run check | 通过 | TypeScript 无错误 |
| npm test | 通过 8/8，0 失败 | 7 领域 + 1 HTTP 集成 |
| npm run build（CSS 修正后） | 通过 | 类型检查及 Vite 构建，无 CSS 警告 |
| python tests/browser_smoke.py | 通过，重启后复跑也通过 | 独立 3101 验收库；12 类操作 |
| npm run format:check（格式化后） | 通过 | 全部匹配源码符合 Prettier 格式 |

最近 npm test 实际输出：tests 8、suites 0、pass 8、fail 0、cancelled 0、skipped 0、todo 0，耗时约 4.2 秒。运行日期 2026-10-14。不能据此宣称 63 个功能通过。

## 3. 已覆盖断言

### 领域测试

1. 重复完成同一任务只增加一次 EXP 和系统币；自评分不随练习经验变化。
2. 兑换同一请求不重复扣款；币不足拒绝，历史只写一次。
3. 撤销冲正、再完成不累积额外收益；首次成就不重复。
4. 奖励币已花费导致不足时不能撤销，完成状态不破坏。
5. 外部用户任务及目标关联被拒绝。
6. Asia/Shanghai 午夜前后日常任务重置，主线一次性任务保持完成。
7. 单用户初始化拒绝第二宿主，正确/错误密码验证。

### HTTP 集成测试

8. 未登录 dashboard 返回 401；初始化口令保护；成功设置 HttpOnly Cookie；输入校验 400；跨站 Origin 403；导出排除 password_hash/token_hash；退出后会话失效。

## 4. 尚未覆盖

R 系列新需求尚未实现或验证。此前 8 项测试和浏览器通过仅证明旧版功能，不能视为系统任务、等级封印、问答、百炼或 360°模型已通过。

R002 新证据：progression.test 实现前因缺模块失败；实现后 npm run check 通过，npm test 10/10。新断言覆盖 3/5/10/20 解锁边界、基础设置始终可用、用户和 EXP 保留、旧任务归档、迁移只执行一次；HTTP 增加 LV1 商店/技能拒绝及数据隐藏。

R003 awakening.test 实现前因 service 缺失失败；实现后类型检查通过，测试 12/12。评估用注入的测试传输，不进行收费模型调用。检查分析强度 80、抽奖 20 得品质 71；重复调用 draw 次数 1；路线确认和故障保存。真实百炼连接另行记录，不能把模拟传输写成真实连接成功。

- 用户本人手动验收、完整键盘可访问审计及正式天赋觉醒流程。
- 生产构建、静态资源、Secure Cookie 与 HTTPS 反向代理。
- 完整备份恢复与旧 schema 升级；独立验收库重启后登录与历史存在已检查，正式恢复演练尚未完成。
- 等级所有边界、技能前置、归档、无效自评、成就边界完整测试。
- 真正并发与大数据性能、夏令时、多时区复杂日程。
- 客户端兑换请求结果未知时原 key 重试。
- AI、桌宠、更新、社交和模拟器，均未实现。

## 5. 文档任务验证

已执行 `node scripts/check-docs.mjs`，退出 0：13 份必需文档存在，F001–F063 在需求章节、功能状态行和验收矩阵行全部匹配，本地 Markdown 链接有效。脚本另检查文档冲突标记。`git diff --check` 无报错；新文件提交前另执行 staged 检查，避免未跟踪文件未被该命令覆盖。

实际 staged diff 检查无报错；rg 检查源码/测试/文档没有冲突标记（无匹配返回 1 为正常结果）；提交范围排除 .data、artifacts、node_modules 和凭证。文档 commit 8df4809、核心 commit efc051e 后 git status --short 为空；正式 3000 health 返回 ok。

## 6. 后续测试计划

界面任务：type check → unit/API → build → 本地健康检查 → 独立测试数据库浏览器流程 → 桌面/移动截图 → 正式空库入口 → H01–H06 用户验收。

发布任务：使用旧数据迁移、生产模式、HTTPS、权限、持久化与恢复演练；记录硬件和样本数后再比较 P95/RPO/RTO 目标。

## 7. 本轮浏览器实际证据

Chromium headless，桌面 1440×1050、手机 390×844，减少动画开启。脚本测试初始化/登录、目标、任务完成与撤销再完成、自评、技能前置、兑换、三类报告、反馈、凭证排除导出、手机弹窗/Escape、刷新、退出再登录；页面错误数组为空。通过后修正截图发现的手机成就卡宽度，重启两个服务并重跑通过。

独立测试库文件 browser-acceptance-20261014.sqlite；截图：initialization.png、dashboard-empty.png、dashboard-desktop.png、dashboard-mobile.png、growth.png、report.png、mobile-task-form.png；结果 artifacts/browser/result.json。复跑会覆盖截图为最近状态。没有在正式空间初始化测试宿主。

两个预览服务现共享各自 HTTP 端口承载 HMR，启动不再报告 24678 冲突。格式化后再次执行构建、8 项测试和文档检查均通过；最终 Vite 构建约 1.5 秒，JS 279.11kB（gzip 86.04kB）、CSS 35.20kB（gzip 8.66kB），属于产物体积，不是运行性能基准。

## R006 当前交付记录（2026-10-14，优先于历史记录）

R006 已完成自动回归与本地预览交付，状态为待人工验收。16/16 业务测试、21 类隔离浏览器流程（页面异常 0）、类型、构建和格式检查通过；正式 3000 已加载 v4，16 张原业务表内容哈希一致。阶段提示与 5 秒一圈旋转已实现；真实模型质量和用户人工验收尚未完成。

命令：npm run check；npm test；npm run build；npm run format:check；python tests/system_browser.py。均退出 0。新浏览器运行覆盖问答、11 项数值、人体拖动/复位/暂停、一次觉醒、主线确认、今日去重、奖励、调整保留完成、商店封印、对话发布、手机布局、刷新、复盘待确认、拒绝、再次提议、过期确认 409、批准幂等、旧主线及初始评估保留、WebGL 降级、阶段提示、再次登录恢复进度。

证据在 artifacts/system-browser/result.json 和同目录桌面/手机/阶段/降级截图，已人工查看截图。正式数据对账 artifacts/r006-migration.json：16 张原表无变化、versions=[1,2,3,4]、integrity=ok。5 秒周期依据本地 OrbitControls 的 60/speed 算法设置 speed=12；浏览器验证开始/暂停，未作低性能设备帧率基准。

限制：全息延迟块 549.75 kB（gzip 138.43 kB）体积警告仍在；未验证真实模型评估质量、完整键盘无障碍、生产或备份恢复演练。浏览器仅使用模拟传输，无真实 API 消费。

## R007 当前交付（2026-10-14，优先于历史记录）

R007 已实现混合问卷、连续曲面人体、全屏觉醒、S/A/B/C/D 天赋与后天成长，状态待人工验收。23/23 业务测试、NONE/D/S 三组新浏览器场景及原 21 类系统流程通过，页面异常 0。正式预览已加载 v5，17 张原业务表哈希一致。

实际命令：`npm run check`、`npm test`、`npm run build`、`npm run format:check` 全部通过。23 项业务测试覆盖精确万分单位枚举概率、无天赋持久化与主线、不同日进度、请求重复与越权、D→S 全部阈值、原抽签与旧任务奖励、补充评估保留原始问答和天赋。

`python tests/awakening_browser.py NONE` / `D` / `S` 三次通过，分别验证无天赋→D、D→C、S 最高边界，均覆盖 44 混合题、刷新恢复、动画、故障不造结果、重看不重抽、手机问卷和演出、补充评估保留主线。测试推进日期仅通过隔离模拟服务的测试时钟，正式环境没有该入口。`python tests/system_browser.py` 完整 21 类原流程也通过，包含主线拒绝/批准、奖励、手机、WebGL 降级与减少动画。

证据：artifacts/awakening-browser/{NONE,D,S}/result.json 与同目录截图，已查看人体、能量阶段、结果、手机截图；原完整流程 artifacts/system-browser/result.json。迁移 artifacts/r007-migration.json 显示 v1–v5、17 张原表无变化、完整性 ok、新表空。

限制：模拟传输不验证真实问卷生成质量；尚未做标准化测量效度、完整无障碍、低端设备性能和生产验证。Three.js 延迟块约 567.29 kB（gzip 143.36 kB），构建仍有体积提示；并非构建失败。

## R008 当前交付（2026-10-15，优先于历史记录）

R008 已实现所有者共享模型、宿主免配置、分级觉醒音效与特效，状态待人工验收。27/27 业务测试、类型/构建/格式检查、NONE/D/S 三组觉醒流程、六档颜色与音频检查及原 21 类浏览器流程通过，页面异常 0。正式预览 systemReady=true；原账号已按授权清除，随后重新注册的新账号保留。

- 服务端默认北京 deepseek-v4.1-flash，Windows 当前用户 DPAPI 加密持久化并在重启后加载；未创建 .env，凭证不入源码、浏览器或 Git。已完成一次不带宿主资料的最小真实连接验证，不能据此认定真实评估质量已验收。
- 宿主界面移除供应商、地域、模型和密钥表单，注册即收到系统欢迎与初始化引导。系统不可用时提示恢复连接，问答仍可保存。
- 觉醒新增星阵、符文、光柱、聚合粒子、雷弧及阶段音效；无天赋银灰、D 绿、C 蓝、B 紫、A 橙、S 金。支持音量、静音、跳过、回看和减少动画；回看不重抽。概率与晋升规则沿用 R007。
- 原账号仅清除一次：1 用户、2 会话、11 观察记录、3 奖励、1 系统画像、11 消息。库版本 v1–v5 保留，完整性 ok。旧备份文件保留。用户之后重新注册，当前账号数 1，禁止重复清空。
- 新增静态文件访问保护：.data、artifacts、.git、.env 及编码/反斜杠变体拒绝，正式预览 HEAD 检查返回 404。
- 预览：http://127.0.0.1:3000/#system；登录新账号继续。3101 为独立模拟库，未将测试用户写入正式库。无 push、部署或文件删除，无额外工具下载。
- 待完成：用户人工体验、真实评估质量、低端设备性能、完整备份恢复及生产检查。当前仍单用户原型；共享模型不等于多用户已实现。全息块 567.29 kB（gzip 143.36 kB）构建体积提示保留。

R008 验证证据：

- npm test：27/27，artifacts/r008-unit.log；新增共享状态脱敏、旧配置接口 404、静态回退前拦截、账号依赖事务清理/其他账号保留、真实 Windows DPAPI 启动加载测试。
- npm run check、npm run build、npm run format:check 均退出 0；主包 307.58 kB（gzip 97.54 kB），全息块体积提示未消除。
- python tests/awakening_browser.py NONE / D / S：三次各 12 类检查通过，artifacts/ritual-browser/{NONE,D,S}/result.json；包含问卷/草稿、人体、动画、失败、隐藏供应商、声音控制及离线音频信号、回看、成长、手机、补充评估。
- python tests/ritual_palette.py：六档颜色与独立音频信号通过，peak 约 0.037–0.080、RMS 非零，页面错误空；artifacts/ritual-palette/result.json 和六张截图。颜色夹具只改浏览器响应、不入库。截图检查后修正透明背景透出旧页面文字问题，重跑通过。
- python tests/system_browser.py：原 21 类流程通过，artifacts/system-browser/result.json，pageErrors=[]。tests/browser_ready.py 仅等待隔离 3101 健康，避免启动竞态。
- artifacts/r008-model-check.json：真实最小连接成功，不传宿主资料；r008-reset.json 与 r008-reset-verification.json：一次清理回执；r008-final-state.json：原账号不存在、新账号数 1、完整性 ok、五个私有 URL 404。
- 自动音频验证不代替实体扬声器、听感与音量舒适度验收；模拟问卷不证明真实模型质量。旧报告的测试数字为历史版本。


## M012-01 技能成长模块（2026-10-15，优先于历史记录）

- 新增 tests/skills.test.ts：初次 2 项失败、1 项通过；业务校验实现后 3 项通过，追加 HTTP 测试后 4/4 通过。
- npm test：31/31 通过（含原 27 项）；npm run check、npm run build、npm run format:check 通过。
- python tests/skills_browser.py：6 项通过（前置封印、解锁、保存、后续约束、刷新持久化、手机布局）；pageErrors=[]，截图与结果在 artifacts/skills-browser。使用 3102 独立内存库，无真实模型请求。
- 正式库重启前后 23 表哈希一致，1 用户，完整性 ok；3000 /api/health 返回 status=ok、systemReady=true。
- 构建保留 Hologram 567.29 kB 提示；本次未重跑与技能无关的全部觉醒浏览器场景。用户技能操作验收尚待确认。


## R009 全息登录与入口辨识（2026-10-15，优先于历史记录）

- python tests/auth_browser.py：首次演示入口提示不存在，失败；实现后 11 项检查通过，pageErrors=[]。覆盖演示标识/正式链接、密码显隐、错误密码、正确演示登录、暂停、手机无横溢出、减少动画、正式入口无演示标识、注册密码不一致和 WebGL 降级。
- 注册测试通过浏览器路由模拟未初始化状态，仅验证前端，未创建正式账户。正式页只读访问，不提交用户密码。
- npm test：31/31；npm run build（含 tsc --noEmit）、npm run format:check 通过。
- artifacts/auth-browser：desktop.png、mobile.png、setup-fallback.png、formal-desktop.png、result.json。桌面与手机已目视检查。
- 正式 /api/health status=ok、systemReady=true；23 表哈希未变化，账号数 1，完整性 ok。
- Three.js 共享包 522.51 kB（gzip 130.83 kB）仍有体积提示；低端设备帧率及用户正式密码登录未由自动测试验证。


## R010 页面职责与流式对话（2026-10-15，优先于历史记录）

- npm test：35/35，通过原 31 项及新增 4 项流式测试；npm run build（含类型检查）、npm run format:check 通过。
- tests/chat-stream.test.ts：分片 UTF-8/CRLF SSE、上游结束前收到首段、HTTP 完成/错误脱敏/单次持久化、取消和并发、缺少 DONE 拒绝。初次缺失实现而失败，再实现通过。
- python tests/chat_browser.py：7 类场景通过（页面职责、首段早于完整回答、单次历史、刷新、中途失败、停止、手机宽度），pageErrors=[]；结果/截图在 artifacts/chat-browser。模拟传输延迟不代表真实模型速度。
- python tests/system_browser.py：原 21 类流程在新导航下通过，pageErrors=[]；主线确认、复盘、任务发布、奖励、重登和降级均回归。更新 awakening_browser.py 中受导航影响的两处路径，语法检查通过，本次未重跑该脚本的三档觉醒。
- 正式预览健康成功；23 表哈希一致，账号数 1，完整性 ok；未使用正式账号或真实模型做自动对话请求。
- Three.js 公共块 522.51 kB 体积提示仍存在；真实首字延迟、用户主观打字体验待确认。


## M012-02 奖励兑换模块（2026-10-15，优先于历史记录）

- 新增 tests/rewards.test.ts：先运行 2/4 失败，再实现领域校验后 4/4 通过；追加 HTTP 后新增 5 项通过。
- npm test：40/40；npm run check、npm run build、npm run format:check 通过。
- 覆盖非法价格/名称/身份、重复请求、跨奖励请求冲突、余额不足、跨重启重试和历史价格快照；注入扣款失败触发器验证历史与余额全部回滚。HTTP 覆盖 LV5 解锁、CSRF、校验、并发重试和余额不足。
- python tests/rewards_browser.py：7 项通过（LV5 商店、添加、兑换扣款、单条历史、余额不足禁用、刷新、手机布局）；pageErrors=[]。截图/结果在 artifacts/rewards-browser，独立 3104 内存库，正式账户未参与。手机截图已目视检查。
- 正式 3000 健康成功，systemReady=true；重启前后 23 表哈希一致、账号数 1、完整性 ok。
- 本次未重跑所有觉醒/流式浏览器场景；原业务自动测试已回归。Three.js 522.51 kB（gzip 130.83 kB）体积提示保留。


## M012-03 任务生命周期模块（2026-10-15，优先于历史记录）

- tests/tasks.test.ts 新增 5 项：输入边界、归档保留、发奖/冲正故障回滚、重启及上海午夜边界、HTTP 认证/CSRF/并发重试/撤销/归档。
- 初次 3/4 通过，空标题测试失败；实现后新增测试通过。全量曾因旧越权错误契约改变而 44/45，调整校验顺序后最终 npm test 45/45，通过原断言。
- npm run check、npm run build、npm run format:check 通过；最终全量日志 artifacts/m012-03-tests-final.log。
- python tests/system_browser.py：原 21 类流程通过，pageErrors=[]；验证真实页面的任务发布/去重/完成/调整保留、主线复盘、刷新重登及降级。artifacts/system-browser 为本次结果。只使用隔离模型和新 UUID 库。
- 正式 health status=ok、systemReady=true；23 表哈希一致，账号数 1，完整性 ok。
- 构建保留 Three.js 公共块 522.51 kB（gzip 130.83 kB）提示；本次未重跑所有独立觉醒/登录/流式浏览器脚本；用户人工操作待确认。

## M012-04 统一账本模块（2026-10-22，优先于历史记录）

- `node --import tsx --test tests/ledger.test.ts`：先因模块缺失失败，实现后新增 7 项通过；最终 `npm test` 52/52，日志 `artifacts/m012-04-tests-final.log`。
- 新测试覆盖同来源幂等/冲突、身份与修订校验、定义变化后原金额冲正、币已使用时撤销拒绝、缺失原流水拒绝、非法快照不落盘、冲正后更新 completion 失败整体回滚、跨日兑换扣款重试、混合结算/旧流水保留与重启。原 45 项（含发奖/冲正/兑换故障回滚、HTTP 并发重试和权限）通过原有断言。
- `npm run check`、`npm run build`、`npm run format:check` 均退出 0；Three.js 公共块 522.51 kB（gzip 130.83 kB）的既有提示保留。
- 使用 webapp-testing 的 with_server.py 运行 `tests/system_browser.py`（3101、新 UUID 库、模拟模型）：原 21 类流程通过，pageErrors=[]，日志 `artifacts/m012-04-browser.log`。
- 同方式运行 `tests/rewards_browser.py`（3104、独立内存库）：7 项商店检查通过，pageErrors=0；日志 `artifacts/m012-04-rewards-browser.log`。未重跑所有独立觉醒、登录和流式浏览器脚本。
- 正式库一致性副本验证：新 store 打开前后 23 表哈希一致、旧 EXP/币与属性练习聚合一致、完整性 ok；`artifacts/m012-04-compat.json`。正式库初始只读快照 `artifacts/m012-04-data-before.json`，含 1 用户；SQLite backup 保存独立文件，未覆盖原文件。
- 浏览器与单元测试没有调用真实模型或修改正式用户任务状态；真实模型质量、用户人工体验和 M013 完整备份恢复仍未验收。

正式预览于 2026-10-22 恢复：http://127.0.0.1:3000/#tasks，health status=ok、systemReady=true；启动后即时只读快照与启动前 23 表哈希一致，账号 1、完整性 ok（artifacts/m012-04-data-before.json / m012-04-data-after.json）。现有每日调度器按原规则运行，后续可正常追加当天任务，不属于测试数据。

## M012-05 有序迁移契约（2026-10-22，优先于历史记录）

- tests/migrations.test.ts：新增 15 项。首次运行 ERR_MODULE_NOT_FOUND；实现后通过。冻结历史 SQL 独立于新 registry，覆盖 v1–v5 各版本升级/重跑，空库 schema 一致，账号/原任务字段/余额/历史保留。
- 覆盖后续步骤抛错及真实 SQLite DDL 冲突时全批回滚、空库失败不留表、连接恢复、未来/缺号/未登记库拒绝、无效注册拒绝、只读预检、createStore 和独立启动进程拒绝未来版本。
- 正向启动测试用独立工作目录，不加载正式密钥；确认自动备份与升级前旧库的 schema/全部记录完全相同，升级成功后密码哈希保留。未把模拟宿主写入正式库。
- 最终 npm test 67/67，日志 artifacts/m012-05-tests-final.log；npm run check、npm run build（含类型）、npm run format:check 通过。最终构建日志 artifacts/m012-05-build-final.log；既有 Three.js 522.51 kB 提示保留。
- 使用已读 webapp-testing 工作流，原系统浏览器脚本以 3115 新 UUID 隔离模拟服务执行，21 类流程通过、pageErrors=[]；本次仅调整 artifacts 中的副本端口及 guard，不修改正式服务或弱化原脚本保护。证据 artifacts/m012-05/browser.log 与 system-browser/result.json。
- 正式 SQLite 一致性副本两次 createStore 打开：23 表及 schema 不变，账号及密码哈希、余额、账本保留，PRAGMA integrity_check=ok、foreign_key_check 为空；artifacts/m012-05/compat.json。本次保护快照和副本保留，不等同于 M013 完整备份恢复演练。
- 未重跑全部登录、觉醒、流式和商城独立浏览器脚本；原 52 项业务/HTTP 测试均通过原断言。人工体验、真实模型质量与生产发布仍未验收。

正式 3000 已重启加载新后端，health status=ok、systemReady=true；本次重启前后 23 张表哈希一致、账号 1、完整性 ok，证据 artifacts/m012-05/restart-before.json / restart-after.json。正式入口 http://127.0.0.1:3000/#tasks；未触发 schema 升级、未重建账号。原每日调度照常运行，可正常追加业务记录。

## M012-06 系统任务发布模块（2026-10-23，优先于历史记录）

- 新增 tests/publishing.test.ts 9 项。实现前 8 项：1 通过、7 失败（artifacts/m012-06-red.log）；实现后通过，新增 HTTP 后 9/9。
- 覆盖非法草案/同批重复标题不落盘、模型重复回应报错无成功提示、跨 store/重开每日幂等、固定天赋 EXP 快照、调整保留已完成任务/账本和普通 legacy 任务、当前预算/已完成标题/当地日期/批次上限、关闭主线及未知身份拒绝；注入 task 和 system_messages 写失败，验证新批次/快照/归档全部回滚；生成期间完成任务/切换主线拒绝过时结果。
- HTTP 验证认证 401、CSRF 403、重复模型草案 502 无副作用、竞争生成 409、成功后普通重试 200 且不再调用模型、不新增批次/消息。没有新增 HTTP 参数，也没有将调整理由误当作幂等请求标识。
- 全量 npm test 76/76，artifacts/m012-06/tests-final.log；npm run check、npm run build（含类型检查）、npm run format:check 通过。Three.js 522.51 kB 既有提示保留。
- python tests/system_browser.py 原 21 类流程在 3101 新 UUID 模拟库通过，pageErrors=[]；artifacts/m012-06/browser-verified.log 和 artifacts/system-browser/result.json。首次依赖请求 504，独立缓存初放受保护 artifacts 后出现 404，改为 node_modules/.vite-system-UUID 后通过。未删除原缓存或放开 artifacts 访问。只修改测试服务器缓存目录，不修改断言。
- 正式一致性副本连续两次 createStore 打开：schema 和 23 表哈希不变、账号及密码哈希、余额与账本保留、integrity_check=ok、foreign_key_check 为空。结果 artifacts/m012-06/compat.json；初始保护快照 data-before.json、备份 before-*.sqlite 保留。
- 未重跑全部独立觉醒、商城和流式浏览器脚本；未用真实模型做自动测试。人工体验、真实模型质量、完整恢复和生产检查尚未完成。

正式预览于 2026-10-23 恢复：http://127.0.0.1:3000/#tasks，health status=ok、systemReady=true。启动后的即时只读快照与启动前 23 张表哈希一致、账号 1、完整性 ok（artifacts/m012-06/data-before.json / data-after.json）。正式登录页只读检查通过，pageErrors=[]、失败资源响应=[]，未登录或执行正式任务操作（formal-ui.json / formal-login.png）。现有每日调度继续按原规则运行，后续可正常追加当天业务记录。

## M012-07 成就模块（2026-10-23，优先于历史记录）

- tests/achievements.test.ts 新增 7 项：先保存 6 项，首次缺模块失败（artifacts/m012-07-red.log），实现后 6/6，追加 HTTP 后 7/7。用真实任务完成事务覆盖全部阈值 0/1/9/10/29/30/99/100、相隔两日行动（非连续）、重复完成不计两次、奖励无额外增加。
- 覆盖撤销/重做/归档与跨 store 重开时首次时间不变；读取不补发、未知历史荣誉留在导出；未知身份 401；故障触发器验证任务/完成/账本/成就整体回滚后可重试；独立内部刷新跨多个荣誉部分失败也回滚。直接播种历史记录/故障触发器只在 artifacts/achievement-tests 独立库。
- HTTP 覆盖 LV2 achievements=[]、LV3 四项响应结构、未登录 401、CSRF 403、双完成 200/200 只结算一次；降回 LV2 时展示封印但历史荣誉保留，重做不重复解锁。
- npm test 83/83，日志 artifacts/m012-07/tests-final.log；npm run check、npm run build（含类型）、npm run format:check 通过。Three.js 522.51 kB 既有提示保留。
- python tests/achievements_browser.py：3105 内存库 8 项通过（LV2 封印、10 次解锁、无额外奖励、撤销保留、重做首次时间、归档历史、刷新/重登、手机布局），pageErrors=[]。首次因旧任务区/归档选择器假设超时，按当前指挥中心与既有 API 修正后通过，未改产品代码或业务断言。证据 artifacts/m012-07/achievement-browser-final.log、achievement-browser/result.json；桌面/手机截图已检查。
- python tests/system_browser.py 原 21 类流程在 3101 新 UUID 模拟库通过，pageErrors=[]；日志 artifacts/m012-07/system-browser.log。沿用独立 Vite 缓存，没有重复上次过期依赖问题。
- 正式一致性副本：与 599461e 原 store 完整 dashboard 相同；新 store 两次打开后 23 表不变、账号及密码哈希/余额/账本/荣誉保留、integrity_check=ok、foreign_key_check 为空；artifacts/m012-07/compat.json。保护备份 before-*.sqlite、data-before.json 保留。
- 未重跑全部独立觉醒/商城/流式浏览器脚本；未以真实模型或正式任务做自动验收。人工体验、真实模型质量、完整恢复及生产检查仍待完成。

正式预览已于 2026-10-23 恢复：http://127.0.0.1:3000/#achievements（LV3 解锁），health status=ok、systemReady=true。启动前后即时只读快照 23 张表哈希一致、账号 1、完整性 ok，证据 artifacts/m012-07/data-before.json / data-after.json。正式登录页只读检查 pageErrors=[]、失败资源响应=[]（formal-ui.json / formal-login.png），未登录或提交正式业务操作。原每日调度继续按既有规则运行，可正常追加当天业务记录。3101/3105 本次测试进程已核对身份后停止，测试库及缓存保留。


## M012-08 报表/聚合边界（2026-10-23，优先于历史记录）

- tests/reports.test.ts 新增 9 项。首次 5 项因缺模块失败（artifacts/m012-08/tests-red.log）；实现后通过。新增外来历史夹具先后触发单账号和任务发生唯一键约束，修正夹具后通过，未弱化生产约束或旧测试。
- 覆盖空状态/未知 null、当地日期/跨年/闰日/DST、每日/一次性、可见系统任务与排序、目标 total/done、同时间自评 rowid、净练习、归档与原行动日冲正、今日/昨日起算和超过 30 日的 streak、身份隔离、query_only 只读连接、兑换/重开持久化及旧空字符串目标 ID。
- HTTP 验证认证 401、CSRF 403、LV3 reports.activity/低等级空列表、并发完成只计一次、撤销净值及重复查询不写库。
- npm test 92/92（tests-final.log）；npm run check、npm run build（含类型）、npm run format:check 通过。Three.js 522.51 kB 既有构建提示保留。
- python tests/reports_browser.py 在 3108 内存历史库 10 项通过：1/7/30 日窗口、归档/撤销历史、累计练习文案、完成/撤销刷新、刷新重登、手机布局。pageErrors=[]，截图已查看。证据 report-browser.log 和 report-browser/result.json。
- python tests/system_browser.py 在新 UUID 模拟库的原 21 类流程通过，pageErrors=[]；system-browser.log。未用真实模型或正式账号做自动业务验收；未重复运行全部独立觉醒/商城/流式浏览器脚本。
- 7955b5b 冻结旧 store 与新实现：正式一致性副本、独立含 36 日行动/撤销/归档/目标/自评/兑换/反馈的历史库，共 4 个日期的完整 dashboard 深比较通过，新 store 各重开两次，23 表及 schema 不变；账号/密码哈希/账本保留、完整性和外键正常。compat.json、before-*.sqlite。此保护副本不等于 M013 完整恢复已实现。
- 正式重启后 health 正常但首次浏览器依赖 504；网络检查确认 Vite Outdated Optimize Dep，再次重启后只读登录检查通过（formal-ui.log/formal-ui.json/formal-login.png）。未删除缓存，未宣称永久根因修复。restart-before/after.json 与 retry-before/after.json 分别相同：23 表/schema/账号保持。

正式预览：http://127.0.0.1:3000/#reports（LV3 解锁）。health status=ok、systemReady=true；重启及缓存故障重试前后分别 23 表哈希和 schema 一致，账号 1、完整性 ok、外键无异常。正式登录页只读检查 pageErrors=[]、失败响应=[]，未登录或提交正式业务操作。原每日调度照常运行，可按既有规则追加业务记录。

## M012-09 目标生命周期边界（2026-10-23，优先于历史记录）

M012-09 已实现，待人工验收；M012 整体仍开发中。自动测试不替代人工确认。

- tests/goals.test.ts 新增 5 项，首次缺模块失败（artifacts/m012-09/tests-red.log）。实现后 4/5，SQLite 行对象原型比较导致一项失败，改为字段值比较后 5/5，不改变业务期望。
- 覆盖合法闰日/空目标日期、非法日期/名称/说明/身份无副作用、有效文本不重写、完成幂等及任务/账本/所有非目标表不变、未知/越权 404、完成不自动标记目标达成、拒绝给非活动目标新增任务。
- 主线测试覆盖未觉醒不可确认、过期方案 409、确认重试及重开只创建一次、旧目标暂停但任务/历史/账本保留。隔离触发器在画像确认时故障，验证新目标/旧目标状态/方案全部回滚，再由夹具开启条件重试成功；没有删除触发器或操作正式库。
- HTTP 覆盖认证 401、CSRF 403、手动创建仍 403、缺目标 404、双完成请求均 200 且状态一致。
- npm test 97/97、npm run check、npm run build（含类型）、npm run format:check 通过。日志 artifacts/m012-09/tests-final.log、check.log、build.log、format.log。Three.js 522.51 kB 提示保留。
- 原 21 类系统流程在全新 UUID 隔离库/模拟模型通过（包括确认、拒绝、再提案、过期拒绝、幂等与旧目标保留），pageErrors=[]；system-browser.log。M012-08 的 10 项独立报表页面检查已通过，本步未重复跑所有独立报表/商城/流式/觉醒浏览器脚本。
- 与 944184e 的完整 dashboard 深比较：正式一致性副本与独立丰富历史、4 个日期，新 store 每日打开两次，schema/23 表不变，账号/密码哈希/余额/历史保留、完整性 ok、外键无异常；compat.json。正式重启前后 restart-before/after.json 相同；登录页只读检查 formal-ui.json 无异常/失败响应。
- 未用正式账号做自动业务验收，未调用真实模型。人工体验、模型质量、完整恢复、生产检查未完成。

正式预览已加载本次后端：http://127.0.0.1:3000/#goals；报表入口 http://127.0.0.1:3000/#reports。health status=ok、systemReady=true，重启前后 23 表及 schema 哈希一致，账号 1、完整性 ok、外键无异常。正式登录页只读检查 pageErrors=[]、失败响应=[]，未登录或执行正式业务操作；原每日调度照常运行。

## M012-10 能力自评写入边界与 GitHub 参考（2026-10-23，优先于历史记录）

M012-10 已实现，待人工验收；M012 整体仍开发中。注册/手动自评和首次/后续系统评估统一使用 observations 模块，保持来源、时间、历史及真实能力/游戏经验分离；HTTP、schema v1–v5 和导出格式不变。

- tests/observations.test.ts 新增 9 项，首次因缺模块失败（artifacts/m012-10/tests-red.log）。首批 6/6 后，修复测试数组的 TS 可选字段推断；HTTP 夹具先失败于既有 LV3 403，改为正常任务升级后验证 400/200，并保留封印断言。
- 覆盖 0/100、未知 null、部分维度/空集、同值追加、同时间顺序、整数范围/NaN/Infinity/未知 key/身份拒绝、任务/奖励不改自评分、首次/同问卷复评幂等及三类来源。
- 故障触发器验证独立多维写入、外层事务回滚、注册失败不留账号/奖励、首次画像/复评版本与各维度整体回滚。非法模型值也不留下容器记录。旧未知来源和旧小数分数在重开/新自评后仍保留。
- HTTP 验证认证 401、CSRF 403、LV3 封印 403、非法字段/分数 400、合法部分更新 200、导出来源保持；自评不改练习或 EXP。
- npm test 106/106；npm run check、npm run build（含类型）、npm run format:check 通过，日志 tests-final.log/check.log/build.log/format.log。Three.js 522.51 kB 既有提示保留。
- python tests/observations_browser.py：3110 独立内存库 9 项通过，覆盖零与未知、空保存禁用、部分自评、相邻变化、未改维度、来源导出、练习/钱包不变、刷新重登和手机布局；pageErrors=[]，桌面/手机截图已查看。首次脚本按钮名称假设错误，按实际 DOM 修正，日志 observation-browser.log 与 observation-browser-final.log。
- python tests/system_browser.py：新 UUID 独立库与模拟模型的原 21 类流程通过，pageErrors=[]；system-browser.log。未调用真实模型或使用正式账号做业务自动验收；未重跑全部独立报表/商城/流式/觉醒脚本。
- 旧 b19f45a 与新 store 的完整 dashboard 深比较：正式一致性副本及独立丰富历史、4 个日期、新 store 各打开两次，23 表/schema 不变，账号/密码哈希/余额/历史保持，完整性 ok、外键无异常；compat.json。正式 restart-before/after.json 一致，formal-ui.json 登录页只读通过。
- GitHub 参考只检查 README/指定源码与固定链接，没有外部项目运行、部署或安全验收。SYSTEM_DESIGN 中的候选不代表本项目已实现，文档校验另检查该文件本地链接和引用提交。

正式预览：http://127.0.0.1:3000/#growth（LV3 解锁），health status=ok、systemReady=true。重启前后 23 表和 schema 哈希一致，账号 1、完整性 ok、外键无异常；正式登录页只读检查页面异常/失败响应均为空，未登录或执行正式测试业务。原每日调度继续按既有规则运行。

## M012-11 个人数据导出与反馈边界（2026-10-23，优先于历史记录）

M012-11 已实现，待人工验收；M012 整体仍开发中。反馈写入和个人数据导出拆为独立模块，保持现有 HTTP、导出 version=1 和历史记录；新增反馈内部校验及导出一致性读取。

- tests/personal-data.test.ts 新增 7 项。首批 6 项缺模块失败（artifacts/m012-11/tests-red.log）；实现后 5/6，下载头测试的引号假设与原 Express 输出不符，改为接受 HTTP 合法格式后通过；补历史反馈重开测试后 7/7。
- 覆盖反馈用户/类型/3–2000 字校验与 trim、recorded 状态、两种类型与持久化；非法请求无写入。保留旧 type/status、多行和特殊字符内容，不改历史、不发奖励。
- 导出覆盖固定 20 表/安全用户字段、version=1/原字段/时钟时间、归档任务/冲正账本/修订、自评来源、当前用户过滤、query_only 可读及重复读取无写入。排除用户密码列/会话/所有者配置，保留个人业务文本，不做不透明文本删改。
- 并发快照：另一 SQLite 连接在 clock 回调中提交新反馈，当前导出保持旧快照、下次可见新记录。故障释放 SAVEPOINT，嵌入外层事务不提前提交；外层 ROLLBACK 仍撤回未提交反馈。
- HTTP 覆盖未登录 401、CSRF 403、非法输入 400、LV1 反馈 201/下载 200、附件文件名和 JSON 类型，以及凭证排除。
- npm test 113/113；npm run check、npm run build（含类型）、npm run format:check 通过。日志 tests-final.log/check.log/build.log/format.log；Three.js 522.51 kB 既有构建提示保留。
- python tests/personal_data_browser.py：3111 内存库 10 项通过，含 LV1、空状态、仅本地说明、两类反馈、多行原文/表单清空、真实附件下载、凭证排除、刷新/重登和手机布局。首次类型下拉框精确标签定位超时，按实际表单结构修改为 select[name=type] 后通过。日志 personal-data-browser.log、personal-data-browser-final.log；桌面/手机截图已查看，pageErrors=[]。
- python tests/system_browser.py 原 21 类流程在全新 UUID 模拟库通过，pageErrors=[]；system-browser.log。未使用真实模型/正式账号做自动业务测试，未重跑全部独立自评/报表/商城/觉醒/流式页面脚本。
- 正式新后端 health 正常，formal-ui.json 登录页只读检查无异常或失败响应。按用户要求，本轮不做整库哈希、正式副本/旧版对比；没有对应验证结论。数据安全依靠隔离测试及无正式业务写入边界，不把既往验证当作本轮证据。

正式预览已加载本次后端：http://127.0.0.1:3000/#feedback；下载入口 http://127.0.0.1:3000/#settings。health status=ok、systemReady=true，正式登录页只读检查 pageErrors=[]、失败响应=[]；未登录或操作正式业务，测试仅在独立库进行。按用户最新要求，本轮不做整库哈希、旧版本哈希或正式副本比对；不声称本轮有此类验证。

## M012-12 身份与会话边界（2026-10-24，优先于历史记录）

M012-12 已实现，待人工验收；M012 整体仍开发中。单用户注册、密码验证、身份读取和会话创建/过期/撤销迁入 identity 模块，保持原 HTTP、凭证编码和 7 天会话规则，不新增改密、重置或恢复接口。

- tests/identity.test.ts 新增 8 项；首次缺模块失败（artifacts/m012-12/tests-red.log），实现后 8/8。类型检查曾因测试局部变量 TS7022 失败，明确 Response 类型后通过，未改业务期望。
- 注册覆盖唯一宿主/安全用户字段、内部无效昵称/密码长度/时区、初始化失败时用户/自评/部分默认奖励全部回滚、两个预先打开的 store 只能注册一次且不重复补种。
- 认证覆盖旧 scrypt 编码只读读取、错误密码、损坏/不完整编码拒绝、query_only 下验证不改凭证。所有编码故障仅在隔离测试库设置，不改正式密码。
- 会话覆盖两个独立 token、缺用户 401、未知 token、独立/重复撤销、重开后登录与会话恢复、精确 7 天到期边界、既有非十六进制 token 文本按原存储匹配方式可读，业务导出内容不因退出/到期变化。
- HTTP 覆盖初始化口令 403、重复初始化 409、错误密码 401、跨站 403、生产 Cookie 的 HttpOnly/Secure/SameSite=Strict/Max-Age、两个会话分别退出；第 21 次登录尝试 429，沿用原限流语义。
- npm test 121/121；npm run check、npm run build（含类型）、npm run format:check 通过。恢复后重新运行全量测试与构建，日志 tests-final.log/check.log/build.log/format.log；Three.js 522.51 kB 既有提示保留。
- python tests/identity_browser.py：3112 空白内存库 12 项通过，含密码确认不一致不建号、显示/隐藏、正式注册流程、安全字段、刷新恢复、已有宿主只登录、错误密码、双浏览器上下文独立退出、测试时钟推进后过期重登、业务记录不变、手机无横向溢出；pageErrors=[]。桌面/手机截图已检查，identity-browser.log 和 identity-browser/result.json。
- python tests/system_browser.py 原 21 类流程在全新 UUID 模拟库通过，pageErrors=[]；system-browser.log。未用真实模型或正式账号做业务验收，未重跑全部独立报表/商城/自评/流式/觉醒脚本。
- 2026-10-23 的页面脚本创建/构建命令被自动审批服务额度错误拦截，未执行。2026-10-24 恢复时验证文件不存在后创建并验证成功；不能将原被拒绝命令当作已执行。
- 正式预览健康、已有宿主状态和登录页只读检查通过（health.json/formal-ui.json），没有正式登录或凭证变更；按用户要求未做整库哈希/旧版对比。完整恢复、用户人工验收和真实模型质量尚未完成。

正式预览已恢复并加载本次后端：http://127.0.0.1:3000/#settings。health status=ok、systemReady=true，auth/status 确认已有宿主；登录页只读检查页面异常和失败响应均为空。未登录或操作正式账号，未重建账号/改密码/撤销正式会话。依用户要求，本轮不做整库哈希或旧版本对比。


## M012-13 执行中记录（2026-10-24）

恢复基线 674b9f3、工作区干净、正式 3000 正在运行。默认 PowerShell/Node 工具初始化失败，经受控权限执行可用；.Codex/skills 与 Skill 工具缺失，依 AGENTS 回退使用常规先测试流程及 webapp-testing 文件技能，无下载技能。

先保存设计和 5 项契约测试。第一次日志重定向因目录不存在未运行测试，创建 artifacts/m012-13 后实际首跑 3/5：依赖检查发现 app/system service/repository/bailian 的 4 处 store 运行时导入，另一个失败是 SQLite null-prototype 与 HTTP JSON 的对象原型差异。改用 JSON 数据比较而保留全部字段断言；4 处错误类直接导入 domain/error，Store 改 type-only，兼容 re-export 保持同一构造器。聚焦 5/5，全量 126/126，构建含类型/格式通过。

新增 tests/module-contracts.test.ts：真实 HTTP 初始化→评估→觉醒→确认路线→发布→完成/重试→撤销/重做→反馈/目标完成→下载→重开/会话恢复；核对账本/荣誉/自评/默认奖励/批次/历史与奖励不串用。合成触发器使成就写入失败，HTTP 500 脱敏且任务/账本/荣誉整体回滚，解除故障后两次重试只结算一次。未登录/跨站/封印/未知对象拒绝不写业务数据、不额外调用模型。重开后用写入拒绝触发器验证 dashboard 组合和导出只读。AST 检查仅覆盖服务端静态 import 和 DomainError 同一性，不声称完整插件依赖验证。

所有新增数据库在 artifacts/m012-13 UUID 路径，模型为内存模拟；未加载正式密钥或正式登录，未做整库哈希/旧版比较。剩余职责/退出条件已写 ARCHITECTURE 和 PLAN，M012 整体开发中，M013 待开始。


## M012-13 最终交付（2026-10-24，优先于历史记录）

M012-13 模块契约集成验证与剩余范围复核已实现，待人工验收；M012 整体仍开发中，M013 待开始。

- npm test：126/126；npm run build（含 tsc --noEmit）、npm run format:check 通过。新增契约 5/5，日志 artifacts/m012-13/{tests-red,contracts-green,tests-final,build,format}.log。Three.js 522.51 kB 构建提示保留，无运行性能结论。
- python tests/system_browser.py：原 21 类流程全部通过，pageErrors=[]；由 with_server.py 启动全新 UUID 模拟库，无真实模型请求。结果 artifacts/system-browser/result.json，运行日志 artifacts/m012-13/system-browser.log。本次未重跑所有独立身份/觉醒/商城/报表/流式页面脚本，旧结果不当作本轮新证据。
- with_server.py 报已停止，但实际 3101 子进程仍监听；核对 PID 37816 为 tests/system_browser_server.ts 后停止。测试文件、数据库和缓存保留，未删除。正式 PID 25508 核对为 server/index.ts，确认原数据库存在后刷新本地预览。
- 正式预览 http://127.0.0.1:3000/#dashboard：health status=ok、systemReady=true、auth/status initialized=true。只读 Chromium 登录页检查 pageErrors=[]、failedResponses=[]，未登录/注册/提交正式业务，截图已查看；artifacts/m012-13/formal-ui.json、formal-login.png。预览面板已请求打开，工具返回 queued，不声称面板已显示。
- 账号、密码、等级与历史没有被本阶段业务测试操作；原每日调度继续依既有规则运行。未清空/重复注册正式账号、改密钥、push 或部署；无整库哈希/旧版比较，不宣称本轮有正式数据逐项对账证据。
- 完整职责矩阵及 M012 退出条件见 ARCHITECTURE.md；下一 M012-14 处理系统仓库生命周期，随后 HTTP/前端分域与最终复核。M012 仍开发中，M013 恢复/审计观测待开始；真实模型质量、人工验收、生产/HTTPS、低端设备性能未完成。


## M012/M013/M014 本轮连续收口（2026-10-24，优先于历史拆分）

测试设计/首败与实际修正见 PROGRESS 同标题，证据目录 artifacts/mvp-closeout。M012 覆盖注册欢迎/会话故障整体验证、评估/复评提示与观察同事务，保留原依赖/幂等/版本/错误测试；M013 覆盖 WAL 一致性、原密码/会话/全部导出历史恢复、加密内容不含测试明文、错误密码/认证篡改/截断/未来版本/外键损坏/目标冲突/弱密码/缺源拒绝、无误建源库及只读探针。M014 覆盖真实管理 CLI stdin密码、备份/检查/恢复审计、恢复后真实 HTTP 登录/会话/封印/错误/readiness及日志脱敏，还有恢复后真实浏览器导出/重登/手机。

不执行正式账号业务、真实模型消费、整库哈希或旧版对比。恢复对账只比较合成测试源与其新目录恢复结果，属于本功能的必要验收。当前无正式备份密码选择/正式切库/附件/忘记密码重设、异地或生产演练；文件mode不证明Windows ACL，JSONL不证明防篡改。最终数字/浏览器结果和预览以本标题后续记录为准。


## M012/M013/M014 最终验证与交付（2026-10-24，优先于历史记录）

M012 收尾、M013 备份恢复及 M014 集成开发均已完成，状态均为待人工验收；M015 暂不执行，下一方向为第二阶段 AI 与长期记忆。

- 最终 npm test 137/137：原126项加注册欢迎/会话/评估故障3项和恢复8项；复评提示故障/同问卷重试包含在评估测试内。npm run build（包括整个项目与管理CLI的 tsc --noEmit）、npm run format:check、Python新脚本语法通过。日志 artifacts/mvp-closeout/tests-final.log、build-final.log、format-final.log。Three.js 522.51 kB 体积提示保留，不代表运行性能已验收。
- 13组浏览器最终通过：system原21流程、identity、skills、rewards、achievements、reports、observations、personal-data、streaming、恢复后页面，以及 awakening NONE/D/S；各脚本 pageErrors=[]。汇总 browser-suite-final.json，逐组日志 *-browser.log；首次失败和重试保留。恢复页面11项检查含原密码、原等级/钱包/历史、0分与练习分离、报告、反馈、实际下载、刷新、手机、退出重登；桌面和手机截图已查看。
- 恢复测试使用全新 UUID 合成源、加密包与新目录，不用正式库或正式凭证。恢复前/后20表导出与安全用户数据一致，原密码/会话有效，完整23表行数/账本净额元数据复核；已提交WAL进入备份，未提交写入排除。无整库哈希或旧版本比较。
- 正式本地预览刷新为本次实现：http://127.0.0.1:3000/#settings。health status=ok/systemReady=true，ready status=ready/schemaVersion=5，initialized=true；Chromium只读登录页 pageErrors=[]/failedResponses=[]。formal-ui.json、formal-login.png、preview.log；没有登录、重新注册、发任务或对正式账号做业务测试。新运维日志按正常请求追加，不是正式库测试记录。
- 所有测试服务已退出，最终只有3000正式预览监听。未删文件/数据库/历史，未清空账号、改密码/等级/密钥、push或部署。尚未替用户创建正式加密备份或选择备份密码，没有切换正式库；原每日调度按既有规则运行。
- M012必要内置模块边界与本阶段退出条件已达到，之前M012-14～17合并本轮收尾，不再作为开发阻塞；X005插件等长期能力保留未来状态。M013开发/隔离演练和M014自动验收交付已完成，用户人工确认仍待完成。完整原需求的长期功能、真实模型质量、低端设备性能、无障碍全面审计、异地/生产恢复及HTTPS未由本轮认证。
- 已知范围：Node22/Python3.11+，当前schema v5、数据库64 MiB上限；备份仅当前完整SQLite，无附件/模型密钥/忘记密码重设/自动调度或自动切换，JSONL非防篡改平台。详情 DEPLOYMENT.md M013 章节。下一阶段复核A001后推进AI与授权长期记忆，M015仍需另行授权，不是第二阶段本地开发的前置。


## A004 最终验证（2026-10-24，优先于历史记录）

- 基线4cb04dc/Git干净/正式3000正常；137项基线复跑通过。先新增测试，初次2/2失败为缺记忆模块；中间错误和修正见PROGRESS。所有新测试用内存或UUID独立库/模拟模型，不读正式凭证、不做真实模型消费、整库哈希或旧checkout对比。
- 最终 `npm test` **149/149**，artifacts/a004/tests-verified.log。新增12项覆盖候选/确认/推断、用途、精确到期、并发revision、纠正/删除、原消息保持、HTTP鉴权/跨站/导出/日志、自动候选故障与同步记账故障隔离、撤回期间旧响应/迟到提取拒绝、跨重启UTC提取上限、重开和加密恢复、旧v5包兼容、评估/任务/复盘用途。
- `npm run build`（含tsc）、`npm run format:check`通过，build-verified.log/format-verified.log；原Three.js 522.51 kB构建提示保留，不能据此声称低端性能已验收。文档检查通过（13份必需文档/63项需求/链接），新增Python脚本AST与git diff --check通过；历史v1–v5 schema冻结断言仍保留，只更新“当前最新版本”为v6及导出新增表期望。
- `python tests/mvp_browser_suite.py` 原13组全部通过，regression.log及artifacts/mvp-closeout/browser-suite.json：system/identity/skills/rewards/achievements/reports/observations/personal-data/streaming/restored/awakening NONE/D/S；各pageErrors=[]。
- 新增 `tests/memory_browser.py` **13项通过、pageErrors=[]**，artifacts/a004/browser-final.log与browser/result.json。覆盖LV1空状态、手动确认/用途/有效期、授权对话、自动推断与本人来源、纠正重确认、停用、永久/自定时间、刷新、手机、二次删除、导出保留原消息、到期和提取失败不破坏对话。desktop-memory.png展开表单及mobile.png已查看并修复纵向checkbox和面板内边距。首轮select标签含选项文字导致精确定位失败，补明确aria-label；到期首轮推进100天也使7天会话失效，隔离测试重新登录后通过，没有改产品会话规则。
- 正式服务已刷新：http://127.0.0.1:3000/#settings。preview.log确认迁移前backup；health=ok/systemReady=true，ready=ready/schemaVersion=6，initialized=true。Chromium只读登录页无异常/失败响应，formal-ui.json/formal-login.png；未登录/重复注册/发奖/发任务/写测试反馈。测试服务核对进程身份后停止，仅保留3000。面板打开返回queued，实际页面已单独验证。
- 本轮未清空账号、改密码/等级/密钥、删除文件或Git历史、push/部署，也没有正式恢复切库。原每日调度依既有规则运行。真实模型候选与敏感分类/引用准确度、真实评估质量和用户人工验收未完成；累计费用预算仍不是已实现能力。


## A003 最终验证（2026-10-24，优先于历史记录）

- 起点5947ea3、Git干净，复核AGENTS/交接和正式3000；A004永久选项/NULL已有，不重复实现。按先测试保存决策测试，首跑缺模块失败，artifacts/a003/red.log；4项初测及类型通过，补为11项业务/HTTP/恢复测试。首轮全量143/158的15项失败均为最新schema/导出期望仍v6；保留v1–v5冻结schema与业务断言，只更新当前版本/新增表期望，随后全量通过。页面修改条件后textarea标签的名称含已有文字导致精确定位失败，补显式aria-label后页面通过。
- 最终 `npm test` **160/160**，tests-final.log；决策11项覆盖完整逐方案输出、immutable版本/重试/旧键范围冲突、LV20/非法输入/无模型、模型缺项/ID错误/额外行动字段拒绝、并发锁/失败恢复/私密上下文排除、HTTP会话/同源/归属/脱敏、保存故障回滚、跨重启/加密恢复、v6备份含永久记忆升级v7、每日成功上限与缓存重试、生成中权限变化、并发修订拒绝旧结果。11项最后增断言复跑decision-final.log通过，未改旧业务断言。
- `npm run build`（含tsc）、`npm run format:check`通过：build-final.log、format-final.log。原Three.js 522.51 kB提示保留，不认定低端性能完成。文档（13份/63项/链接）、Python AST与git diff --check通过；输出文件均在artifacts/a003。
- 原13组 `python tests/mvp_browser_suite.py` 全部通过，regression.log及artifacts/mvp-closeout/browser-suite.json，pageErrors=[]；含system/identity/skills/rewards/achievements/reports/observations/personal-data/streaming/restored/NONE/D/S。
- 新 `tests/decision_browser.py` **14项通过、pageErrors=[]**，browser-second.log与browser/result.json：低等级封印/解锁、2–5方案编辑、四类分析/假设/未知/条件、相同请求不重复、V1/V2输入结果、刷新历史、手机局部滚动、故障保留输入/无残版、证据不足无强推、无任务/奖励/主线变化、导出安全、离线历史、永久记忆确认后刷新。desktop-result.png/mobile-result.png已查看。
- 正式刷新为v7：preview.log记录迁移前backup，health=ok/systemReady=true、ready=ready/schemaVersion=7、initialized=true；Chromium只读登录页无异常或失败响应，formal-ui.json/formal-login.png，未登录或对正式账号做业务操作。一次验证脚本把viewport传错new_page接口，改至new_context后重新通过；不是产品错误。
- 独立--preview服务http://localhost:3117/#decision已验证模拟标记、LV20登录和模型mock可用，demo-ui.json/demo-entry.png；localhost与正式127.0.0.1使用不同cookie主机，避免演示登录覆盖正式cookie。该夹具UUID数据/合成等级与模拟模型，不加载正式数据/所有者凭证。只保留3000正式和3117独立演示，其他测试服务已退出；面板打开queued，实际页面另验。
- 所有测试/恢复均隔离，没有整库哈希/旧checkout对比、删除文件/历史、清空或重复注册正式账号、修改密码/等级/密钥、push或部署。验证未主动调用真实模型，原每日调度依既有规则运行。真实质量/累计费用/完整无障碍与人工验收不在这些模拟证据中。


## A005 最终验证（2026-10-24，优先于历史记录）

- 起点697fbbb，Git干净；160项基线复跑通过。核心授权/窗口/候选范围先经四个简短问题确认。先保存4项测试，首跑缺模块失败red.log；初次3/4，修正把主线动态任务计数当作不变字段的测试，保留主线身份/内容/状态、EXP/币断言后4/4。snapshot复核修正时区精筛和原始行上限，防止先过滤后悄悄截断。最终新增14项业务/HTTP/持久化恢复覆盖，全量174/174，tests-verified.log。
- 覆盖本地窗口边界、自评来源、撤销/归档取消/今日未到期口径、同意/范围请求键、LV3/同源/归属/脱敏、未知证据拒绝、空/超量无模型调用、候选展示前无业务写入、非法预算/重复标题不落判断、拒绝/版本并发、记忆新用途/撤回/到期、现实约束/任务变化、发布后状态故障整体验证回滚、重复批准、每日上限/缓存、重开/加密恢复及永久授权原密码保留。恢复仅UUID合成库，无正式恢复切库。
- npm run build（含tsc）与format:check通过，build-verified.log/format-verified.log；Three.js 522.51 kB原提示保持，不证明低端性能。Python AST、文档（13份/63项/链接）和git diff --check通过。
- 原13组浏览器回归全通过，regression.log、artifacts/mvp-closeout/browser-suite.json，各pageErrors=[]；包括旧报表/对话/身份/恢复/NONE、D、S觉醒。新增weakness_browser.py 16项最终通过、pageErrors=[]，browser-final.log和browser/result.json；包括授权/窗口/证据/替代解释、拒绝/采纳、具体候选拒绝/批准、原完成/主线/钱包、批准幂等、新用途永久记忆、撤回/过时阻止、刷新/导出/手机/离线。桌面/手机截图已查看。
- 最后复核把已确认主线、时间和现实约束纳入候选输入与目标状态比较，补1项约束变化测试（总174），随后全量与新页面复跑通过。模型只收到扫描快照或具体候选所需条件，不读聊天，也不把其输出自动写成记忆事实。
- 正式v8：preview.log确认before-v8副本已保存，health=ok/systemReady=true、ready=ready/schemaVersion=8、initialized=true；Chromium登录页只读检查pageErrors=[]/failedResponses=[]，formal-ui.json/formal-login.png，没有登录/初始化正式账号或写业务测试。原每日调度依既有规则运行，验证未主动调用真实模型。
- localhost:3118独立--preview入口和LV3登录已验（demo-ui.json），合成数据/mock、固定独立演示标记，不加载正式库/所有者密钥；页面工具返回queued，实际页面已另验。仅保留3000正式、原3117演示和新3118演示，其他测试服务已退出；不为更新本任务停止原演示。
- 未清空账号/改密码等级/密钥、删除文件/历史、push/部署，未做整库哈希或旧checkout对比。A001累计费用/完整配置、A002人格/清理、A006报告仍未完成，真实模型质量/用户验收/生产与无障碍全面验证不由模拟检查证明。


## A001 验证证据（2026-10-24，最新）

- 起点d110654，Git干净，正式3000 ready v8，原3117/3118在运行；基线174/174（artifacts/a001/baseline.log）。Skill工具/项目技能目录缺失，按AGENTS回退先测试/实现/验证。
- 新增tests/model-meter.test.ts 14项：配置请求参数/凭证加载不覆盖配置、费用公式/原单价快照/重复结算、提醒不阻断/并发、未知用量/缺价格/非法tokens、流式usage与中断/消费者停止、无配置不发请求、在途重启与UTC跨月、配置原子替换/CLI校验与保存、错误配置下普通任务、计量故障不阻断且degraded、HTTP登录/聚合投影/脱敏。全量188/188，tests-final.log；没有改旧业务断言。
- red.log保留缺模块首败；type-initial.log保留编辑脚本GBK解码失败导致缺方法，UTF-8补接线后类型通过。build-final.log通过，Three.js原522.51kB提示保留。format:check包含新管理CLI，最终结果见format-verified.log。
- 原13组python tests/mvp_browser_suite.py全部通过（regression.log），包括系统/身份/技能/奖励/成就/报表/自评/导出/流式/独立恢复与NONE/D/S觉醒；每组pageErrors=[]。
- 新usage_browser.py最终11项、pageErrors=[]（browser-verified.log、browser/result.json），覆盖明确模拟标记/未登录拒绝、LV1设置、已知/未知及非阻断提醒、提醒后继续调用、失败与业务数据不变、无正文密钥投影、刷新保留、手机无横向溢出、UTC跨月总额保留、读取错误和恢复。desktop.png/mobile.png已查看。初次标题定位重复和测试助手Windows遗留子进程造成旧夹具复用均保留日志；核对3119身份后停止，使用新UUID独立库重跑最终通过。
- 流式include_usage字段已对照[阿里云官方流式文档](https://www.alibabacloud.com/help/en/model-studio/stream)，仅请求标准用量；供应商实际账单、缓存/阶梯/优惠/附加工具费不由简单token单价估算覆盖。
- 业务测试全部内存或独立合成数据；本轮末段获用户明确授权后才补真实模型低输出连通验证，结果另记下文。未向正式业务库写入测试记录，不做整库哈希/旧checkout对比，不改原密钥/等级/密码，不push或部署。


A001最终预览/真实验证/清理收口：正式3000已加载本轮实现，health=ok/systemReady=true、ready v8、initialized=true；仅只读登录页，pageErrors=[]/failedResponses=[]，未登录或向正式库写测试业务。独立localhost:3119干净模拟登录通过，密码Usage-preview-2026、合成LV1与固定mock，原3117/3118保留。面板打开queued，实际Chromium页面另验，formal-ui.json/demo-ui.json/preview-verified.log留证。

用户随后允许真实模型测试：固定无个人数据提示、输出上限64，共5次请求。首次chat/JSON成功，首次stream失败（real-smoke-first.json）；脱敏诊断HTTP200、DONE和usage均有（real-stream-diagnostic.json），再经统一计量stream复验成功（real-stream-retry.json，输入20/输出1 tokens）。首败原因未确定，不能声称已永久修复网络/上游。单价未设，真实费用未知，非免费结论，真实语义质量仍未验收。未修改现有配置文件/原密钥或自动切模型。

按本轮清理授权，核验绝对路径/本轮创建时间后删除52个临时目标/68个文件（旧UUID夹具、临时meter/settings/invalid库及合成伪凭证），残留目标0；当前演示库、正式数据、原密钥、验证日志/截图保留。已停核实身份的旧3119测试子进程，仅保留3000正式、原3117/3118及新3119可用预览。cleanup-plan/result.json留证。文档检查13份/63项/本地链接通过，最终格式/build/git检查见对应日志；提交摘要展示后本地commit，最终SHA以git log和交付消息为准，不push/部署。


## 第二阶段最终验证与收口（2026-10-24，最新）

- 起点afa7b9b、Git干净、188/188基线。本轮A002/A006/A007按三个中文确认问题实施，用户要求同话题全部A001–A007后汇报；不按单个模块暂停。原M012历史队列/M015不执行，A001不按金额阻断与其他已确认规则保持。
- 最终212/212，artifacts/phase2/tests-verified.log；新增24项：A002 3项、A006 2项、阶段集成9项、工具授权3项、工具服务7项。覆盖原密码/永久记忆/聊天保留、历史分页205消息/101归档、语气/归档在途保护、报告日界/净值/快照/证据/并发/空窗/次数、加密恢复、工具参数扩权/批准前无执行/撤回/到期/重启恢复失效/同事务/重试/权限。没有修改冻结旧schema或旧业务断言，只同步当前schema v9/新增表/恢复支持期望。
- npm run build（含tsc）与format:check通过：build-verified.log/format-verified.log；原Three.js 522.51kB提示保留，不据此认定低端性能完成。文档13份/63项/链接、Python AST、git diff --check结果保留相应日志。
- 原13组mvp_browser_suite.py全部通过（regression.log），含系统/身份/技能/商城/成就/报表/自评/导出/流式/独立恢复/NONE/D/S。AI专项memory/decision/weakness/usage四组全通过（ai-regression.log、ai-browser-suite.json）；新phase2_browser.py最终21项（browser-final.log、browser/result.json），pageErrors=[]，桌面/手机截图已查看。工具结果修正为执行时快照，后续发布状态不被误读；审计中文标签已复验。
- 真实模型仅用独立合成数据/原DPAPI内部读取/低输出上限，4次请求通过：流式语气、自动候选提取、报告结构及引用、工具拟定申请；只读批准不额外发模型调用。输入3985/输出1599 tokens、4次费用未知、无失败；real-result.json/real-smoke.log。结构/引用通过不证明语义准确、因果关系、全部模型兼容或供应商账单，未发送正式业务数据或输出密钥。
- 首次失败留证：conversation-red/report-red/tool-red；自动审批额度不足使一次实现命令未执行，用户继续后核对恢复。报告测试误建第二单用户账号被拒绝，修正独立夹具；初次当前版本/恢复范围/导出名单断言失败逐项修正；页面在重试保存结束前断言，补等待后通过；新增runtime_id首次漏SQL参数导致10项失败，补齐后19项及最终212全部通过（restart-initial/verified.log）。没有把首败冒充完成或绕过审批。
- 正式正常启动先保存before-v9副本（preview.log），health=ok/systemReady=true、ready schemaVersion=9、initialized=true；Chromium只读登录页pageErrors=[]/failedResponses=[]，formal-ui.json。未登录/注册正式账号或写入测试业务，原每日调度依既有规则继续运行。没有整库哈希/旧checkout对比/改密码等级密钥/push或部署。
- 统一演示localhost:3120/#reports，密码Phase2-preview-2026，--preview全新UUID合成LV20/固定mock/明确模拟，demo-ui.json验证登录/决策解锁和初始报告/工具列表为空，旧3117/3118/3119已停止；最终只保留3000正式与3120有效演示。面板打开工具返回queued，实际页面另验。node --import tsx tests/phase2_browser_server.ts --preview可重开新合成库。
- 清理按用户授权、绝对路径和本轮创建时间筛选：898个临时目标/1157文件，残留0；旧测试进程均结束，正式数据/密钥/before-v9备份、验证日志/必要截图及当前演示库保留，cleanup-targets.json/cleanup-result.json留证。一次性验证助手已移除，不清理正式历史或Git记录。
- A001–A007开发交付完成、均待人工验收，不代签已验收；提醒金额/真实单价仍未填，真实质量/完整无障碍/独立用户和生产验收未完成。更新现有Markdown，展示摘要后本地提交，最终提交以git log/交付消息为准；完成后暂停，不自动进入第三阶段。
