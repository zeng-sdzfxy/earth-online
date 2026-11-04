# 测试报告与证据

## P006 界面简化选型（2026-11-04，开发中）

用户要求突出个人面板、任务系统、隐藏任务、奖励商店、随机事件，保留其余功能；后续明确要求先看多套测试界面。已提供A蓝白侧栏、B青绿顶部导航、C石墨深蓝；本人反馈C颜色偏重、部分字不易辨认后，追加D雾蓝舒适：蓝灰侧栏、浅雾蓝背景、白色卡片与更大正文。四方案均可切换五核心页面，示例任务/撤销/兑换确认与更多功能可操作。等待本人选型，尚未改正式前端。

最新D预览 http://127.0.0.1:3177/?theme=mist#shop ，全部为示例，不连接正式API或调用AI。四方案浏览器15组通过；D另做桌面/390px五页面与兑换弹窗共12项可读性检查，已检测文字最低对比度4.99:1，截图复核通过，无横向溢出与pageErrors。证据artifacts/ui-refresh/{result,readability}.json与mist截图。详情、参考与恢复命令见[P006界面选型](P006_UI_REFRESH.md)。用户已授权删除原账号以重注册，安排正式改版收尾时先备份再精确清除；当前尚未清除，正式3000/schema25、账号/密码/原业务数据保留。不得把选型预览当正式上线或已人工验收，不push或公开部署。


## P005 正式v25已接入（2026-11-04，待人工验收）

正式入口 http://127.0.0.1:3000/#tasks ，原账号密码，刷新页面后使用多方向选择、AI建议与手动分配。已按授权先备份验证再v24→v25；原全部业务表逐行排序SHA256一致，账号凭证hash、余额/等级账本、任务/主线、评分及历史保持；完整性ok、外键0，新task_growth_versions表0行，没有回填或改写旧完成。实际stop→start核对已提交数据逐行一致，正式登录页/认证保护只读通过，无正式登录或测试业务写入。服务保留运行。

417/417业务、构建含tsc、格式/文档、7组隔离页面流程通过；截图复核手机390px无横向溢出，pageErrors/意外console为空。证据 artifacts/multi-growth/{formal-v25-integration,formal-restart,formal-ui}.json、business-final.log、browser/result.json。原密码/多方向流水加密恢复通过。人工体验和真实AI分配质量仍待本人验收。

使用：个人安排多选方向→请AI建议分配→可手动调整，保存时总额守恒；自主行动多选后请AI评奖，在候选中改分配并确认；未完成周任务可展开“查看/调整成长方向”。AI原建议与实际采用分开保留。已有完成或撤销历史的任务冻结，未来日程另改，不重分旧流水。EXP/币一次、撤销逐项冲正；补录仍半奖且0练习，真实能力候选仍须有基线并本人确认。

[详细规则与验收](P005_MULTI_GROWTH.md)及[本机启动/关闭/备份手册](LOCAL_USE.md)。只在本机运行，不push/部署/改凭证或模型，不删除文件/历史；本轮收口后暂停，下一步仅本人验收和明确指出的问题修复。


## P005 多成长方向分配（2026-11-04，待人工验收）

开发已交付：个人安排/自主行动支持多选成长方向，AI按内容建议练习点，允许手动调整，非负整数合计严格等于本次总练习点。EXP/金币只发一次，不因多选增加。未完成任务可在“查看/调整成长方向”中改分配，已有完成/撤销历史冻结；个人安排修改仍只影响未来新实例。AI原建议、模型/理由与实际采用的分配分别保留，练习点不直接加真实能力分。

已验证417/417业务、构建含tsc、格式、7组隔离桌面/手机流程；包含错误总额回滚、并发保护、完整多向撤销/重完、余额不足整体回滚、未来生效、补录半奖0练习、无评分基线拒绝虚构分数及原密码完整恢复。浏览器首次因合成夹具缺专业基线被正确拒绝，补齐夹具后全部通过，没有放宽业务保护。手机390px截图复核无横向溢出，pageErrors/意外console为空。证据 artifacts/multi-growth/{business-final,build-final,format-final,browser-final}.log、browser/result.json。

代码schema25只新增task_growth_versions版本表；不回填旧任务/完成/账本，旧单方向规则兼容。JSON仍version1，75业务表，加密恢复v5–v25。正式接入另行记录，不能把隔离通过当已迁移；原账号/凭证/余额/任务/历史保留，不写正式测试资料。不push/云部署/更换模型或改凭证，不继续扩展其他功能。规则及验收见[P005设计](P005_MULTI_GROWTH.md)。


## P004 正式接入完成（2026-11-04，待人工验收）

正式schema24已按授权备份验证后升级，http://127.0.0.1:3000/#tasks 使用原账号密码；408/408业务、构建/格式、5组隔离浏览器通过。迁移前后原业务表逐行摘要一致（账号、凭证hash、等级/余额账本、任务/主线、全部历史保持），完整性ok、外键0、新5表0行。实际stop→start验证已提交数据逐行一致；原密码/新业务加密恢复隔离验证通过。正式登录页/认证保护只读检查通过，没有正式登录或写测试资料。

证据 artifacts/weekly-actions/{formal-v24-integration,formal-restart,formal-ui}.json 和 business-final.log、browser/result.json。服务保留运行；开启周任务需本人填写每周预算并启用，默认不替本人安排时间或立即消费模型。新任务页可登记自主行动请AI评奖、确认结算、选有效完成记录生成能力候选、确认后追加评分。本人体验/AI真实质量仍待验收。

用户已取消云部署：仅本机，不上传资料/凭证、不更换模型/地域。启动/关闭/status/backup具体命令见[本机手册](LOCAL_USE.md)。正常停止不会清空已保存资料，工具停止前先备份；未提交表单与中断请求不保证保存，备份仍须保管。当前请求模型ID为deepseek-v4.1-flash（北京），未固定1017，别名映射未确认。后续仅本人使用验收和明确指定问题修复，不自动扩展新功能。


## P004 周任务与行动能力确认（2026-11-04，开发交付，待人工验收）

用户已明确要求实现并更新正式服务，随后取消云端部署，继续本机运行。本节覆盖旧“待开始”说明。新自然周任务一次发布、本周任意天完成、跨周不领奖/不堆积；需本人填写并启用整周分钟预算，不擅自把旧单日预算乘7。保留旧日任务与个人日程，正式定时器改为周调度（每30秒核对），旧日任务接口保留兼容，不再作为主任务页入口。

自主已完成行动登记内容/日期/实际分钟/结果/方向，现有AI依据完成质量评定easy/normal/hard，对应固定15/30/60EXP、5/10/20币，先看候选再确认结算；过去7天半奖向下取整，无练习分；实际录入时间不伪造为行动时间。同名/AI识别重复引导原任务，不另奖；语义去重不是百分百识别，需本人确认独立性。失败、拒绝不发奖，同请求/重复确认幂等。

选定完成行动和当前评分生成能力估计候选，显示基线/建议/理由/局限；本人确认才追加ai_action_v1观察，保留旧评分。定义/原评分变化、行动撤销/修订阻止旧候选；接受后来源撤销显示依据变化，不静默改旧观察。不同方法不直接连线比较，不读取聊天或记忆，不自动改主线/职业。

schema24仅新增action_preferences/action_proposals/weekly_task_windows/weekly_publications/action_evidence_links五表；JSON仍version1、74业务表，完整加密恢复支持v5–v24。AI候选请求每天20次，含失败；自动周发布失败15分钟退避、同周3次失败后停止自动重试，仍可手动核对。运行中请求防重，10分钟后可识别超时残留；页面显示最近200候选、100有效行动，完整历史导出/备份保留。

验证：408/408业务（包括原密码加密恢复/新业务数据）、构建含tsc/格式通过；3175新UUID模拟模型浏览器5组流程、手机390px截图复核通过，pageErrors=[]。不调用正式模型或写本人测试资料。证据 artifacts/weekly-actions/{business-final,build-final,format-final,browser}.log、browser/result.json。正式接入另行核对记录，不在此提前声称迁移已完成。

模型核对：本机自定义model-settings.json不存在，默认请求deepseek-v4.1-flash/beijing；最近成功调用元数据也是该ID（2026-11-04T00:03:13.970Z）。没有明确锁定deepseek-v4.1-flash-1017，尚未确认服务商别名映射，未擅自换模型/地域或修改凭证。云部署已按用户最新指示取消，不开户、不上传业务库、不公开部署。


## P004 最新规则确认（2026-11-04，待开始）

用户明确新增本次范围：系统按自然周发任务，本周任意日完成；自主已完成行动由AI结合内容评定奖励；行动驱动的能力评分候选须本人确认后更新。保留旧任务与全部评分历史，不以完成次数直接加真实能力分。见[P004设计与测试计划](P004_WEEKLY_ACTIONS.md)。当前只完成规则记录，尚未实现/测试/正式接入；正式仍P003/schema23，旧401测试不覆盖P004。此次明确需求替代旧文档“暂停不扩展”对本次范围的限制，不推进其他候选功能。


## P003 本机正式接入与收口（2026-11-04，待人工验收）

**当前事实以本节为准：正式 schema v23，固定构建本机模式，已保留运行。** 统一入口 http://127.0.0.1:3000/#tasks （原账号/原密码）；系统 /#system、随机事件 /#random-events、日历事实报告 /#reports、BUG工单/附件 /#feedback 同一正式服务。仅127.0.0.1，本机使用就绪，未公开上线；等级门控保持，不改本人等级。

P001先完成v19→22；P002再按本人追加授权完成v22→23。两次都先备份并验证完整性/外键/各表逐行排序SHA256；迁移前后全部原业务表摘要一致（含账号密码hash、会话、任务、主线、完成、账本），新增8表/5表均0行，ready/health/initialized正常。正常既有调度继续，未正式登录或写业务测试资料。完整证据 artifacts/personal-release/{v22-integration,v23-integration,local-final-verification,formal-ui}.json；详细备份路径在其中与 .data/backups/*.verified.json，本身不入Git。

正式v23已接入每周/指定日期、休息日、明日起暂停恢复、独立一次性支线、类型筛选、完成/撤销/归档及7天半奖补录。补录EXP/币50%向下取整、无练习分，撤销扣回、重补同额，冻结半奖防普通完成绕过；实际录入/行动日期及每次事件可查。历史完成不批量重写。开发已完成、正式已接入，**本人验收仍待进行**，不代签旧功能与长期体验。

最终401/401业务通过，构建含tsc/Prettier/文档13项63需求检查通过，8组桌面/手机浏览器与5项隔离运维通过，手机最终截图复核无横向溢出；pageErrors/意外console为空。原Three.js/主包>500kB提示仍在。正式固定构建登录页及401保护通过，不代表本人业务已体验。Windows PowerShell中文命令行输出编码曾导致停止身份保护拒绝；已显式UTF-8修正并实际验证匹配/停止/重启，原库逐行不变。新增迁移断言曾把personality误算，已修正并重跑401/401；未据失败测试执行正式升级。

[本机使用手册](LOCAL_USE.md)含启动/停止（每次先自动备份）、日终手动备份、新目录恢复、加密外存及验收步骤；[日程规则](PERSONAL_RELEASE.md)含日期范围/奖励/生效范围与限制。实际正式新目录恢复演练通过，未自动切库；已运行时start不重复开进程。无Windows登录自启/崩溃自动拉起/异地自动备份，重启电脑后手动start；睡眠关机不调度，不追发旧日。加密恢复64MiB限制保持，原模型安全配置未改，健康显示连接已配置，不代表质量已验收。

本轮范围已收口，**不再自动选择下一功能**。多人/外网/职业研究扩展/模拟器/插件不推进，桌宠语音不恢复。不删文件/历史，不改.env/凭证/CI，不push或公开部署。下一步仅本人真实使用与验收，发现问题后再明确指定修复。


## P002 个人日程与本机收口（2026-11-04，待人工验收）

本节为最新状态，覆盖下方历史“下一功能/正式版本”说明。开发完成：每周/指定日期、全局休息日与暂停/恢复、独立一次性支线与可选主线关联、按类型筛选、完成撤销归档，以及今天和过去7天补录。修改/暂停/恢复/休息规则明日起生效；今天已发实例和原历史不重写；每天每安排最多一项、不追发停机/暂停旧日。支线实例终身一次，不因改日期或恢复重复发出。

用户将补录从最初零奖励改为50% EXP/币向下取整，已确认15/5→7/2、不发练习分；撤销扣回，重补同额，禁止切普通完成拿全奖，原快照和实际录入/行动日期/每次事件保留。余额不足时拒绝撤销并回滚，不产生负余额。此规则覆盖P001此前的零奖励讨论。v23只新增5表；JSON仍version1，增加到69业务表，加密恢复支持v5–v23。

目前自动验证：401项业务测试（以最终日志为准）、构建含tsc、Prettier；8组隔离浏览器流程与5项本机备份恢复检查，手机390px最终截图已复核，无横向溢出、pageErrors与意外控制台错误为空。证据 artifacts/personal-release/{business-final,build,format-final,browser-final}.log、browser/result.json、maintenance-test.json。测试夹具首次UUID格式错误已修正后复验；新增迁移测试的LIKE通配符误算personality旧三表，改为GLOB精确前缀并重新完整验证，正式升级前以401/401为门槛。

开发交付、正式接入、人工验收分开：正式当前仍P001/schema22，本次v23已获用户授权，下一步先备份验证再接入；本节不提前声称已迁移。设计/验收见[个人日程](PERSONAL_RELEASE.md)，本机启动/停止/备份/新目录恢复见[使用手册](LOCAL_USE.md)。仅本机长期使用，完成范围后暂停，不继续职业/研究/模拟器/插件/多人，不push/公开部署，不改凭证/CI，不删除历史。


## P001 正式整合（2026-11-04，待人工验收）

本节覆盖下方历史运行状态。用户明确授权本次自动备份、验证后的正式 v19→v22 迁移、重启并保留运行；已执行成功。正式统一入口 http://127.0.0.1:3000/#system ，使用原账号密码。随机事件 /#random-events、日历事实报告 /#reports、BUG工单及附件 /#feedback 已接入同一正式服务，原功能仍待本人验收。

迁移前停止并核实原3000的v19源码快照进程，SQLite online backup 后先检查备份完整性/外键及逐表逐行摘要，再由根启动器另存迁移备份并升级。迁移前后原业务表（包括账号密码hash、主线、任务、历史、会话）逐行排序 SHA256 全部一致，账本总额一致；完整性ok、外键0、新增8表0行。未正式登录或造测试资料；正常调度保持。证据 artifacts/personal-release/v22-integration.json，详细备份路径保存在该记录和 .data 中，不纳入Git。

本轮最终目标限定为本机长期使用、个人日程及独立支线；不自动追加研究/职业/模拟器/插件/多人或外网部署。补录规则已经本人确认：今天及过去7天、同任务行动日唯一、零EXP/币、撤销留痕。下一阶段开发中，不能当成已正式接入。v22之后的专用日程迁移另行确认，不视为任意未来授权。


补充终验：retry-refresh-red.log复现创建响应丢失后先刷新目录会丢失原请求标识；已把创建草稿的重试标识与读取/修订操作分开，最终browser-final.log验证先刷新再重试仍只有两份工单，无重复创建。最终构建和格式再次通过，业务层仍为已通过的384/384。

## G009-01 验证（2026-11-04）

新增14项业务，全量384/384通过（artifacts/bug-tickets/business-final.log）；build-final.log含tsc/Vite通过，format-final.log通过。当前schema期望更新为22、个人导出增四表；原历史DDL和升级源v21夹具/业务不变量保持。

业务覆盖LV1/只读/不读私档正文与原业务不变、严格字段与正文/媒体确认、对应版本确认记录、PNG/UTF-8原字节和冻结附件、伪base64/路径名/无效PNG或CRC/二进制文本/超限拒绝、字段/文本/文件名的常见凭证与完整档案标记拒绝且不回显、修订/状态历史、版本409/UUID冲突与重放、附件/首版本/审计失败回滚、修改审计失败保留旧正文、下载完整性异常拒绝、8MiB后可无附件建单、50单/20常规版本后可最后关闭、v21升级/重启/完整JSON/原密码加密恢复、本人/同源/no-store/nosniff/attachment响应、150000字节实际HTTP文件下载及限定1MiB解析；原反馈仍128KiB，未扩大其他请求体或调用模型。

bug_tickets_browser.py最终13组通过（browser-final.log、browser/result.json），实际上传PNG/日志并下载逐字节比较，手动日志疑似凭证拒绝无半单/草稿保留、确认快照、正文修订/本人状态弹框、跨页冲突后保留草稿并重新确认、关闭/原正文时间线、提交已完成但响应503后同UUID不重复、读取503后保留当前单、原简短建议回归、刷新/手机无横向溢出、完整导出与旧能力开关均验证。pageErrors=[]、意外console=[]，两次预期400/一次409/两次模拟503。最终1440×1050/390×844截图已看，下载证据browser/synthetic.png与sanitized.log。

red.log缺模块；consent-red/green验证确认实际保留而非只校验请求；filename-red-final.log为真实文件名漏检失败，修复后fixes-green及最终全量通过。此前两次文件名用例匹配脚本失败/未落盘，filename-red/filename-red-verified不作为红测证据，文件和日志保留。business-first首轮两项失败是多行当前迁移列表漏加22，已补齐，未改历史迁移或回滚断言。正式只读登录页formal-ui-authorized.json无页面/资源失败；正式仍v19，未登录或写测试业务，不替代本人验收或全面隐私/恶意图像安全审计。


## G008-01 验证（2026-11-04）

新增16项业务，全量370/370通过：artifacts/calendar-reports/business-final.log；build-final.log含tsc与Vite构建通过，format-final.log通过。旧schema DDL和夹具保留，仅更新当前schema21与新增导出表断言；JSON仍version1、60业务表。

覆盖自然周跨年/周一起点、闰月、当前周期未结束/截止、366日/真实日期与未来/逆序拒绝、只读/无私档正文读取、零分/时区偏移/DST与来源分开、已归档完成和撤销/重完净值、旧报告冻结、指纹冲突/新截止、严格输入/本人同源/LV3/no-store/零模型调用、事务回滚、2000原始证据拒绝而不截断、100份后仍可查看/预览、跨连接一致快照、v20隔离升级/重启/原密码加密恢复/完整JSON。旧时刻未知但当地日明确的完成/排期/账本保留计数，未知观察时间不编造归窗。

新calendar_reports_browser.py 12组通过（browser-final.log、browser/result.json）；真实下载JSON等于保存报告，Markdown含规则/截止/依据，响应丢失后UUID重试无重复；实际原任务页撤销后旧报告不变、源变化/当地午夜冲突、读取503后保留内容、手机与旧能力开关验证。原reports_browser.py10项回归通过（rolling-regression.log，原结果artifacts/m012-08/report-browser/result.json）。新浏览器pageErrors=[]/意外console=[]；400/409及两次模拟503均为预期。1440×1050/390×844截图已检查，无横向溢出。

先行red.log为缺模块；browser-first.log首败为选择器隐式label包含option文字，补aria-label后通过；legacy-time-red/green.log先复现再修复未知精确时刻漏计旧当地日记录。首败不算通过，不替用户验收长期体验。正式只读登录页formal-ui-authorized.json无pageErrors/failedResponses，ready19、原initialized保持；不正式登录或造测试资料，不执行正式v20/v21迁移。


## G004-02 随机事件交付（2026-11-04，待人工验收）

用户本轮要求完成G004-01正式升级后继续下一功能；现G004-01正式v19保持运行，G004-02/F018开发与隔离验证完成、待人工验收。默认关闭，LV1独立入口，本人选择1/3/7当地日间隔、同意保存后主动抽取三项等概率5分钟行动；服务端crypto索引/完整目录/时区/间隔/生成与24小时截止时间冻结。刷新、拒绝、关闭重启不重抽，缩短频率不提前已有冻结间隔，过期不能接受；不后台弹窗、不调用模型，不读取聊天/记忆/性格/兴趣/能力。见[设计、限制与人工步骤](G004_RANDOM_EVENTS.md)。

接受/重排锁内重查日期和初始化计划预算，不替换主线或已有安排，原完成/撤销/重完账本保持；只有完成才结算固定15EXP/5币，关闭仍可处理已接受行动，重排同task_id。每人365次结果、1000次新操作后暂停新抽取/启用/接受，仍可关闭、拒绝和处理原行动。无额外随机奖惩，游戏经验不代表真实能力变化。

新增14项业务场景，全量354/354、构建含tsc、format:check通过；随机事件11组及原隐藏任务12组桌面/手机浏览器通过，pageErrors=[]、意外console=[]，仅预期409和模拟503。截图已检查，390×844无横向溢出；早期手机滚动截屏不完整，已补回顶部等待后的final-mobile.png及可见视口截图。证据artifacts/random-events/{business-final,build-final,format-final,browser-final,hidden-regression}.log、browser/result.json。自动验证不代签本人体验、长期频率质量或旧功能验收。

新增schema20三表random_event_settings/records/operations，JSON仍version1、59业务表，加密恢复支持v5–v20；v19隔离升级、原密码恢复/完整导出通过。正式仍v19，不执行未经本次授权覆盖的v19→v20。正式页面曾因Vite过期依赖504空白，使用已提交7b04014的v19源码快照重启修复，保持原库/凭证；ready19/initialized/health及只读登录页复验通过，重启前后表计数和账本一致，无逐行或整库hash比较。快照入口及运行记录见artifacts/hidden-tasks/formal-v19-runtime-source.json、formal-v19-cache-restart.json，勿直接用当前v20启动器重启正式库。

正式[3000隐藏任务](http://127.0.0.1:3000/#hidden-tasks)使用原账号；新[3171随机事件隔离预览](http://127.0.0.1:3171/#random-events)，密码`RandomEvents-preview-2026`、合成LV1/模拟日期，runtime见artifacts/random-events/runtime.json，恢复先查实际PID/端口。浏览器已推进合成日期并保留决定历史；不是本人资料。原3170已以新UUID合成库重开做回归，旧夹具保留；运行记录见hidden-regression-runtime.json。不删文件/数据/历史，不改凭证/CI，不push或部署，多人暂不推进，桌宠语音保持移除。

本轮完成本地提交后暂停；下一次先核对正式v19和G004-02隔离验收/升级范围，再按PROJECT_STATUS选择一个单用户未完成功能。下方“待开始/不继续”等为此前历史，本节优先。


## G004-01 正式升级已授权并完成（2026-11-04）

用户本轮明确授权自动备份后v18→v19及重启保留正式服务。原启动器生成`.data/earth-online.sqlite.before-v19-1793759420692.sqlite`；ready19、initialized=true、health正常，完整性ok/外键0，新隐藏任务三表0行；旧业务表计数/账本总额与备份一致。未正式登录/造业务测试资料；仅计数/总额核对，无逐行或整库hash比较。正常调度继续运行。正式入口http://127.0.0.1:3000/#hidden-tasks，原账号密码；证据artifacts/hidden-tasks/formal-upgrade-authorized.json和formal-start-authorized.log。G004-01仍待人工验收。下方“正式仍18/待授权”为历史，以本节为准。

用户同时要求继续下一项，本轮进入G004-02随机事件（开发中），见[G004-02设计](G004_RANDOM_EVENTS.md)，不代签旧功能或扩大未来迁移授权。


## G004-01 可追溯隐藏任务（2026-11-04，待人工验收）

本轮仅交付F017/G004-01，不推进F018随机事件。LV1独立入口默认关闭；本人明确授权学习/专业/体能三条v1规则、7/30/90当地日窗口后，主动检查未撤销完成记录。冻结完成ID/修订、原任务/日期、发现窗口与规则；每人每规则版本最多一条，拒绝后不反复出现，来源撤销/修订、授权变化阻止接受。只使用完成记录和初始化计划分钟，不读取评估/天赋、聊天、记忆、性格或兴趣，不调用模型。见 [设计、限制和人工步骤](G004_HIDDEN_TASKS.md)。

接受前再次核对当天、授权、来源修订和剩余预算，增加5分钟一次性任务，不替换已有安排/主线。发现/接受/重排不发奖，完成才按创建时固定15EXP/5币结算；完成/重试/撤销/重完复用原账本。过日未完成可主动重排同一task_id，已完成/归档不可重排，关闭不取消已接受任务。最多500条授权窗口事件；1000次后暂停新发现/接受/启用，仍可关闭、拒绝和处理原任务，重复关闭不追加审计。

新增14项隔离业务场景，最终340/340、构建含tsc、format:check通过。桌面/手机12组浏览器通过，pageErrors=[]/意外控制台错误=[]，仅预期409与一次模拟503；实际原任务页完成/撤销、预算和日期竞争、来源修订、重排、手机和旧服务能力提示均验证。最终1440×1050/390×844截图已检查，无横向溢出。未替用户确认体验/长期质量或旧功能。证据artifacts/hidden-tasks/{business-final,build-final,format-final,browser-final}.log、browser/result.json，文档/差异检查另见最终日志。

代码schema19只新增hidden_task_settings/hidden_task_records/hidden_task_operations三表，JSON仍version1、56业务表，加密恢复支持v5–v19。v18隔离升级、重启、完整导出与原密码恢复已通过；正式只读确认仍v18/1账号/新表0，完整性ok/外键0，未正式登录或写测试资料，未执行正式迁移/重启。原3000服务继续运行，正常调度不变；新版页面在旧服务能力列表缺模块时不显示可用，直接访问显示暂未启用。按AGENTS，长期启动授权不覆盖任意未来迁移，正式v18→v19待用户单独授权。

操作入口：[隔离隐藏任务](http://127.0.0.1:3170/#hidden-tasks)，密码`HiddenTasks-preview-2026`、合成LV1/三项完成与模拟日期；浏览器演练已推进合成日期，绝非本人记录。runtime记录artifacts/hidden-tasks/runtime.json，恢复须核对实际进程/端口，新启动创建新UUID库，不复制到正式。未删文件/改凭证/CI/push/公开部署；多人暂不做，桌宠语音保持移除。开发与隔离交付完成、待人工验收，正式升级待授权；本地提交后暂停。下一候选G004-02随机事件，先定义随机来源、频率、结果冻结/有效期与拒绝/关闭，不自动推进。

## G003-01 可解释职业方向建议（2026-11-04，待人工验收）

本轮只交付F009/G003-01：LV1独立“方向建议”与LV10职业页同一建议面板。本人自愿填本次兴趣/活动、点名方向、每周分钟与现实约束；另选授权才读取明确关联的技能自评。不读取性格/聊天/记忆/旧兴趣，不调用模型。direction_v1固定四模板探索关联，自定义仅本人点名，空证据可不推荐。逐条保留关联依据、学习参考/差距/未知、待核实条件与低成本验证，零/未知、小数与共享预算区分。保留供比较/拒绝/恢复未决定及原因可查；不自动改职业关注、主线、技能、任务或奖励。见 [设计与验收](G003_CAREER_RECOMMENDATIONS.md)。

报告/输入/路线/授权技能快照及生成时间冻结；修订生成新报告，旧决定历史可查，来源变化只标陈旧。持久化在既有career_versions JSON扩展字段，普通职业保存保留报告，共享revision/UUID幂等与事务；schema仍18、JSON导出version1/53业务表与加密恢复结构不变，无数据库迁移。每人最多50报告、300建议操作；原职业编辑与隐藏探索仍LV10，建议不绕过编辑权限。

新增12项业务场景，最终326/326通过；构建含tsc、format:check通过。桌面/手机11组浏览器通过（pageErrors=[]、unexpectedConsoleErrors=[]，页面记录一次预期409与一次模拟503；主动API检查另有预期403/409），截图已检查、手机无横向溢出。读锁竞争先红后绿；浏览器首败是把冻结目录误算作候选，收窄候选标题后复验。证据artifacts/career-recommendations/{business-final,build-final,format-final,browser-final}.log、browser/result.json；文档/差异检查见最终日志。自编规则不是适配排名/就业资质认证；自动验证不代签真实建议质量、长期体验和旧功能验收。

正式 [3000方向建议](http://127.0.0.1:3000/#directions) 已按长期授权启动，原账号密码，ready18/initialized/health正常；1.641秒启动核验中原表计数/账本总额不变、完整性ok/外键0，未造正式建议资料、未正式登录/模型调用；无整库hash或原表逐行比较。正常调度继续运行。新隔离 [3168](http://127.0.0.1:3168/#directions)，密码`Directions-preview-2026`、合成LV1；3169仅为本轮独立LV10回归夹具。运行信息artifacts/career-recommendations/runtime.json，恢复须重查实际进程。不删文件/凭证/CI/push/部署，多人暂不做，桌宠语音保持移除。

开发交付完成、待人工验收；仅收口本轮后暂停。G003旧演出功能不代签，广泛行业/实时招聘或资格核验、模型职业推荐仍未实现。下一候选G004可追踪隐藏任务与随机事件，先定一个功能边界，不自动推进。下方旧轮次“下一项/当前状态”为历史，当前以本节为准。

## G002-02 正式启动与迁移授权补充（2026-11-03）

用户明确允许以后启动本项目正式本地服务，并授权本次v17→v18迁移；此前自动审批拒绝已由本次明确授权解决，不再属于当前阻塞。长期授权仅指正式本地服务启动，不等于公开部署或任意未来迁移授权。

原启动器已自动生成`.data/earth-online.sqlite.before-v18-1793704561483.sqlite`并成功升级v18。正式入口 http://127.0.0.1:3000/#interests ，使用原账号密码；服务保持运行。ready18、initialized=true、health正常，integrity=ok/外键异常0，新兴趣三表0行；原表计数和EXP/币/练习总额与v17备份一致。此为计数/总额核对，未作原表逐行或整库hash比较，未正式登录或填写兴趣测试数据。正常日任务/月度研究定时器按既有设置继续运行。

首次验证脚本请求受保护的`/api/session`得到401，随即停止服务；迁移已经成功，修正为`/api/auth/status`后只重启、不重复迁移，1.656秒内完成启动核验。只读正式登录页浏览器验证通过，pageErrors/failedResponses为空。证据artifacts/interests/{formal-upgrade-authorized.json,formal-start-authorized.log,formal-restart-authorized.log,formal-ui-authorized.json}。下方“正式仍17/需另授”的内容为授权前历史，本节优先。隔离3167仍可操作，G002-02仍待人工验收；本轮只完成运行收尾，不继续开发其他功能。

## G002-02 兴趣专项分析（2026-11-03，待人工验收）

本轮仅交付F006/G002-02：独立LV1自愿入口，六类领域与四种活动多选/清空；当前0–4偏好、长期意愿与每周/单次分钟分别保存，零/未知不混淆。exploration_v1按明确输入生成可解释探索候选，单次5–20分钟、全部候选共用每周预算，支持小数。候选保留生成时间、原始输入与目录/方法快照，不调用模型、不读取性格/聊天/记忆/能力，不自动发布任务、覆盖主线或发奖励。草稿/本人确认/修订/撤回与历史版本可查；清空不是删除历史。详见 [设计、限制与人工步骤](G002_INTERESTS.md)。

新增8项业务场景，全量314/314通过；桌面/手机10组浏览器通过，pageErrors=[]、unexpectedConsoleErrors=[]，仅一次预期409及两次模拟503。覆盖认证/同源/严格输入/无模型调用、共享预算/边界、清空/替换/撤回、幂等/冲突/回滚、v17隔离升级/重启/加密恢复原密码。构建含tsc通过；最终格式、文档及差异检查记录见artifacts/interests。桌面1440×1050与手机390×844截图已检查，手机无横向溢出；自动验证不代替本人体验或推荐质量验收。

实现schema18只追加interests_assessments/interests_versions/interests_operations，JSON仍version=1、53业务表，加密恢复支持v5–v18。正式库仅只读确认schema17、1账号、无兴趣表；自动审批拒绝正式启动/迁移，理由是本次授权未明确包括正式库升级。被拒命令未执行，正式升级待另行授权，未启动正式3000、未写测试资料/改账号密码等级或历史。隔离迁移已验证，不据此声称正式完成升级。

可操作入口：[兴趣隔离预览](http://127.0.0.1:3167/#interests)，密码`Interests-preview-2026`，合成LV1及回答，不是本人资料；runtime记录artifacts/interests/runtime.json，恢复须重新核对进程/端口。预览打开请求与实际浏览器验证分别记录，不把queued当成交互验收。不push/部署，不改凭证/CI，不删文件；多人暂不做，桌宠语音保持移除。G002-02开发交付完成、待人工验收，其他已交付项不代签。完成本地提交后暂停；下一候选G003完整可解释职业推荐，须另开本轮授权范围。

## G002-01 性格专项分析（2026-11-03，待人工验收）

本轮只交付F005/G002-01“性格自述”：独立LV1自愿入口，可跳过；自编12题/4方面情境偏好问卷v1，本地reflection_v1规则生成可追溯描述，明确未经过量表效度验证、不作诊断或固定人格/能力/优劣标签。0、明确未知与未填分开；每方面至少2条明确回答，否则信息不足，差异较大优先保留情境差异，不计算总体人格分。显式同意后保存为草稿；本人确认后才成为当前自述，复测/修订保留原版，撤回不自动恢复旧确认。仅在本人明确确认删除时清除所选本模块档案的全部答案/结果版本及旧操作指纹，保留最少状态审计，旧请求不能复活；旧备份副本不自动擦除。详见 [设计/验收/限制](G002_PERSONALITY.md)。

新增9项隔离业务场景，最终全量306/306通过；桌面/手机9组浏览器通过，页面异常0，仅预期旧版本409、删除重放409断言及两次模拟503，无其他控制台错误。包含原始问卷/规则冻结、确认替换/撤回/编辑、删除失败回滚与防复活、本人认证/同源/零模型调用、v16迁移/重启/导出/加密恢复原密码。构建含tsc、格式、文档/差异检查通过，桌面1440×1050与手机390×844截图已检查。单份读取重试先红后绿，证据artifacts/personality/detail-retry-red.log；最终日志artifacts/personality/{tests-first,business-final,build-final,format-final,browser-final}.log、browser/result.json。没有真实模型调用。

schema v17仅新增personality_assessments/personality_versions/personality_operations，JSON仍version=1、50业务表，加密恢复支持v5–v17。原启动器自动before-v17备份后正式v16→v17，三表均0行，ready17、initialized=true、health ok/systemReady=true、完整性ok/外键0；20类关键历史计数及EXP/币/练习总额与升级前/备份一致。没有整库hash或原表逐行比较、正式登录/问卷/删除测试。就绪后1.25秒内结束启动验证、定时器触发前停止正式服务，未自动发任务/奖励。原账号密码、等级余额、主/子属性、技能职业、聊天记忆和历史保留。证据artifacts/personality/formal-upgrade.json。

可操作入口：[新隔离性格自述](http://127.0.0.1:3166/#personality)，密码`Personality-preview-2026`，合成LV1及回答，不是本人资料。已请求Codex侧栏打开（queued）；运行记录artifacts/personality/runtime.json，恢复仍核对实时进程/端口，不沿用PID。正式3000升级检查后停止，3165仍为上轮定义演示，不是本轮入口。新问卷不读取旧聊天、记忆、能力或任务，不发送到模型，不参与职业分配、主线/任务或奖励；AI对话语气功能保持。没有凭证/CI变更、push或部署；多人不做，桌宠语音保持移除。

本轮开发交付完成、待人工验收，不代签G001-01/02/03、G005三项、G006、G007-01/02等旧功能。下一建议G002-02兴趣专项分析，依据PROJECT_STATUS先设计独立偏好/时间/解释和候选边界，本轮暂停。

## G001-03 主属性定义与兼容迁移（2026-11-03，待人工验收）

本轮只交付G001-03：原11项定义进入本人版本化数据，显示名称/短名/说明/排序可修订；内置稳定key、无父级/分/0–100整数方法和启用状态保持，避免重解释旧问卷、天赋、任务与账本。新增私有手动主属性custom_UUID，可修订方法、停用恢复、查看定义历史；新自评绑定当时定义版本，旧记录不回填。方法变化开始独立阶段，即使A→B→A也不复活旧当前值；元信息/启停不改变方法阶段。配置与自评旧版本409保留草稿，UUID重放与事务回滚。子维度与原历史功能保持。见 [设计/验收/限制](G001_ATTRIBUTE_DEFINITIONS.md)。

新增10项业务场景，最终全量297/297通过；新定义桌面/手机8组、原历史8组、子维度7组通过，页面异常0；定义两次预期409、历史模拟503、子维度预期409，无其他控制台错误。构建含tsc、格式、文档和差异检查通过，桌面1440×1050/手机390×844截图已检查。日志artifacts/attribute-definitions/{tests-final,business-final,build-final,format-final,browser-final,history-regression,subdimensions-regression}.log；浏览器明细位于各功能browser/result.json。初版导出断言缺新增三表、表单标签和复选框布局、方法回退阶段边界均已修正并复验，早期日志保留。

schema v16只追加attribute_definition_versions、attribute_definition_operations、observation_definition_links；JSON仍version=1、47业务表，加密恢复支持v5–v16，完整导出/重启/原密码恢复通过。原启动器自动生成before-v16一致性备份后正式v15→v16，新增11定义种子、0观察关联，ready16/initialized=true/health ok/systemReady=true，完整性ok、外键异常0；关键历史计数及EXP/币/练习总值与升级前和备份一致。仅关键计数/总额核对，没有整库hash或原表逐行比较，不读取/修改正式密码或造业务测试数据。就绪后在定时器触发前停止正式服务，未自动发任务/额外发奖。证据artifacts/attribute-definitions/formal-upgrade.json。

实际操作入口：[新隔离定义预览](http://127.0.0.1:3165/#growth)，密码`Definitions-preview-2026`，合成LV3/自评/方法修订，不是本人资料。已请求Codex侧栏打开（queued）。原历史3164和子维度3163为本轮隔离回归夹具；运行信息artifacts/attribute-definitions/runtime.json，恢复仍核对实时进程，不沿用PID。正式3000当前未运行，账号/全部历史保留在原库。原11项仍为AI/任务/经济协议；新增私有属性、显示别名和说明不进入模型、弱点扫描、AI报告或工具证据，本轮没有真实模型调用。不改凭证/CI，不push或部署；多人不做，桌宠语音保持移除。

本轮开发交付收口、待人工验收；G001-01/02、G005三项、G006、G007-01/02均不代签。后续依据PROJECT_STATUS非多人清单，下一建议G002-01性格专项分析，先定义自愿问卷/解释与撤回边界，不作诊断；本轮暂停，不连续推进。

## G001-02 原11项属性历史趋势与来源下钻（2026-11-02，待人工验收）

本轮只交付G001-02。原11项可选7/30/90天及全部、来源筛选、保存时间轴、记录点/文字下钻与独立AI档案理由/原问卷。本人同口径自评仅连接相邻记录；AI初评/复评缺少逐次模型/量表版本，只画点不计算涨跌，未知来源和旧小数保留原值。未记录是缺失，不补零、不补历史；独立观察时间未知，初评画像更新时间不冒充评估时间。没有档案外键，不凭分数或时间相近强行关联；AI档案独立于记录窗口。修正成长页/父属性把AI也标成自评的文字，移除混合来源的相邻涨跌，练习EXP与子维度历史保留。详见 [设计与验收](G001_ATTRIBUTE_HISTORY.md)。

新增9项业务场景（含趋势断线、当地日期/DST、同刻排序、跨连接一致性），最终全量287/287通过；原属性桌面/手机8组、子维度回归7组通过。页面异常0；原属性仅一次模拟503，子维度仅一次预期409，其余控制台错误0。构建含tsc、format:check、文档/差异检查通过，桌面1440×1050与手机390×844截图已检查，手机图表局部横滑、文字明细单列。证据：artifacts/attribute-history-{tests-final,build-final,format-final,browser-final,subdimensions-browser-final}.log，artifacts/attribute-history/browser/result.json与artifacts/subdimensions/browser/result.json。

schema仍v15，只新增只读投影/API，无持久化变更；导出version=1/44业务表和原加密备份结构不变，原迁移/导出/恢复业务回归包含在全量测试中。本轮不需要正式升级，未另造迁移或恢复操作。正式只读盘点为1个账号、11条ai_initial_v1记录（每属性1条，2026-10-14）、1份初评档案、无手动自评/复评；不能把单点伪装成长期趋势。没有整库哈希/原表逐表比较、正式登录或测试写入。原密码/等级/余额/技能职业/聊天记忆及全部历史保留；不调用模型、不扩大用途、不自动发任务/奖励，不改凭证/CI、不push或部署。

实际操作入口：[新隔离趋势预览](http://127.0.0.1:3164/#growth)，密码`History-preview-2026`，合成LV3与历史，不是本人数据。子维度回归预览[3163](http://127.0.0.1:3163/#growth)，密码`Dimensions-preview-2026`，本轮新UUID夹具；旧夹具保留。恢复请读artifacts/attribute-history/preview-runtime.json后再核对实际进程，不沿用PID。已请求Codex侧栏打开3164（queued）。本轮开始及交付检查3000均未运行，未启动正式服务；使用隔离预览验收，不触发正式原有自动任务调度。

G001-02开发交付完成、待人工验收；不代签G001-01/G005三项/G006/G007-01/02。下一建议G001-03主属性定义全量数据驱动与关联迁移，依据PROJECT_STATUS先设计边界，再开发一个大任务；本轮到此暂停，多人暂不做，桌宠/语音保持移除。

## G001-01 最终验证（2026-11-02）

新增tests/subdimensions.test.ts 8组先行红测（artifacts/subdimensions-red.log），业务实现最终7/7，全量278/278（artifacts/subdimensions-tests-final.log）。覆盖原所有非metric业务表不变、可选模板/GET无写、有限小数/零/未知/负值、范围/日期/伪造来源、改名可比/单位方法变化分离、旧定义记录拒绝、纠正版本与观察日期窗口、停用/恢复不删历史、UUID/并发/409、触发器故障原子回滚、v14迁移/重开/导出/v15加密新目录恢复原密码与全部版本。原历史DDL夹具不变，只更新当前schema/导出断言。

真实桌面1440×1050/手机390×844浏览器7组通过（artifacts/subdimensions-browser-final.log、subdimensions/browser/result.json），异常0，仅一次预期409，无其他控制台错误；截图已查看。覆盖模板、5.2/0/未知、纠正原值、小时→分钟不换算、停用恢复、跨页草稿保护、手机负小数/滚动保存/刷新和所有非metric导出表不变。最后只调整复选框同行样式，重新构建和完整浏览器复验。未访问模型或正式库写数据。

构建含tsc通过（artifacts/subdimensions-build-final.log），Three.js原>500kB提示保持。正式经原启动器自动备份earth-online.sqlite.before-v15-1793615127337.sqlite后v14→v15，ready v15、原账号initialized=true、新三表0行，无正式测试指标/奖励；证据artifacts/subdimensions/formal-upgrade.json。不做整库哈希或原表逐表比对。正式PID36172/隔离3163 PID13804仅为记录，恢复仍核对实时命令。已请求Codex打开3163（queued），真实体验待人工验收。

最终补记：新增跨连接并发读取一致性先红后绿（artifacts/subdimensions-read-snapshot-red.log），GET定义/记录/修订号现在使用同一SQLite读取快照，避免混合新旧时点。全量278/278通过，类型测试钩子仅修正重载签名后8/8复验及最终构建通过；最终浏览器7组在新UUID夹具再次通过。format:check、check-docs与差异检查通过，Python脚本AST通过。正式/隔离已加载最终读取修复，当前正式PID28408、3163 PID27636，只作本轮记录，恢复仍核对实时命令。证据artifacts/subdimensions/final-runtime.json、subdimensions-business-final.log、subdimensions-build-final.log、subdimensions-browser-final.log。

本轮开发交付收口，仍待人工验收；下一建议G001-02原11项属性完整历史趋势与来源/方法下钻，或先处理实际反馈。继续保留全部原数据，不做多人、不恢复桌宠语音，不自动安装/部署；用户本轮已允许冒烟，不恢复整库哈希比对。


## G007-02 定向验证（2026-11-02）

新增tests/research-monitor.test.ts 9组业务测试，最初缺适配模块失败见artifacts/research-monitor-red.log；暂停后网络失败需取消另先红后绿见research-monitor-pause-red.log。最终52/52通过（artifacts/research-monitor-targeted.log），仅运行研究新旧、个人导出、迁移、加密恢复、隔离账号清理及停用入口相关业务测试，不冒称全量通过。覆盖默认暂停无网络/GET无写、设置重放/非法来源/权限、当地月界/09:00/6小时退避/每月最多3次、同版本无变化安静、已有拒绝不覆盖、手动/并发请求去重、配置暂停及迟到错误取消、租约失效、触发器故障整批回滚、通知已读幂等、适配器无认证/固定地址/禁止重定向/异常与限流/响应上限、v13→v14及重启/加密新目录恢复原密码和全部新历史。

构建含tsc通过：artifacts/research-monitor-build-final.log，原Three.js超过500kB提示保留。三个官方公开API各一次只读实际请求成功，证据artifacts/research-monitor/public-source-check.json，不写正式档案、不调用模型。正式由原启动器自动备份后v13→v14，ready v14、原账号initialized=true、新四表均0，自动研究保持暂停；证据artifacts/research-monitor/formal-upgrade.json。没有正式登录/测试发奖或发布任务，没有修改凭证/CI。

本轮用户明确省略哈希/冒烟：没有整库哈希、正式原表比较、浏览器自动化或截图验收。手机CSS已实现，真实交互/布局/长期网络可用性待人工验收。新隔离3162使用UUID库和固定合成发布记录供操作，已请求Codex打开（queued）；旧3161不作为新功能入口。最终格式/文档检查见交付补记，不沿用上轮261/261或8组浏览器作为本轮证据。

交付补记：format:check通过（artifacts/research-monitor-format.log），check-docs 13份必需文档/63需求与本地链接通过，git diff --check通过。正式升级前自动备份earth-online.sqlite.before-v14-1793613642502.sqlite；本轮正式PID4768、隔离3162 PID30436仅为运行记录，下次需要启动/停止时仍核对实时进程，不能沿用。G007-02待人工验收，不把定向测试或公开来源连通性当成实际产品研究结论。

## G007-01 最终验证（2026-11-02）

新增tests/research.test.ts共7项业务场景，首轮0/7失败（research-red.log），领域首轮7/7；建议内容变更回到待评估另先红后绿（research-revision-red.log）。最终全量261/261通过：artifacts/research-tests-final.log。覆盖身份/同源/低等级、严格字段和日期/URL/核验依据、去重/关联、幂等和并发重放、决定流转/历史、冲突、触发器故障回滚、重启、v12迁移全部原表保留、个人导出、加密备份新目录恢复/原密码。当前schema/导出断言更新，冻结历史DDL夹具不改。

浏览器8组通过：artifacts/research-browser-delivery.log与artifacts/research/browser/result.json，写入仅UUID隔离库/模拟provider，无外部研究或模型调用。桌面1440×1050/手机390×844截图已检查，页面异常0，控制台仅模拟断网与两次预期409，无其他错误。初轮发现select/textarea可访问名称不稳定，补明确标签后全部复验。覆盖所有决定/原因、筛选、去重、双页冲突/重新加载/保留输入、版本快照、全部原业务导出表不变、多来源/核验依据及手机滚动保存。

构建（含tsc）通过，artifacts/research-build-final.log；原Three.js >500kB提示保留。正式升级/只读登录页、最终格式/文档/差异检查追加于本节后续记录；不将未执行项写成通过。状态待人工验收，真实研究质量/长期大规模性能仍无认证。

正式3000已由原启动器自动生成升级前备份`earth-online.sqlite.before-v13-1793612242610.sqlite`后从v12升级v13；39张原业务表逐表完全不变，备份与升级前一致，新research_versions为0行。完整性ok、外键0，health ok/systemReady=true、ready v13、原账号initialized=true；仅只读登录页检查（异常/失败响应0），未登录、未造正式研究记录/奖励/任务、未改密码/凭证。证据artifacts/research/formal-upgrade.json与formal-ui.json。初次进程路径比较错误在停止前拒绝，修正后成功，无失败迁移或正式写测试。

最终研究浏览器8组（artifacts/research-browser-delivery.log）通过，增加多档案保存自动选中新档案/关联建议隔离；原主系统21类浏览器回归也通过（artifacts/research-system-browser-final.log，页面异常0）。旧脚本停在已废弃的初始面板标题，核对当前DOM后只更新标题/人体可访问标签，未改业务流程或削弱断言。新建UUID夹具，所有写入均隔离。最终构建、format:check、check-docs与git diff --check通过；Python脚本AST检查通过。研究页桌面/手机截图已查看，不代替真实质量或人工验收。

正式PID34012仅为本轮记录，恢复仍需核对实时端口与命令；隔离3161当前夹具见artifacts/research-preview-delivery.log，保留可操作预览。临时3101回归服务测试后核对命令并停止，不碰既有3156–3159预览。已请求Codex侧栏打开研究演示（返回queued），未自动显示时直接访问上述链接。

本轮开发交付收口，G007-01/G005三项/G006均待人工验收；完整F043自动研究/F044更新安装、多人、上线未完成。下一次先读取本节和G007/PROJECT_STATUS，处理人工反馈后再确定一个单用户功能；不要恢复桌宠/语音或自动推进多人/调度/安装。保留所有账号密码等级余额技能职业聊天记忆与历史，不push/部署。


## G005-03 隐藏职业探索（2026-11-02，待人工验收）

本轮按用户明确指令开发隐藏职业探索，不代签此前人工验收。三个固定规则方向全部可见，读取明确关联的技能自评，主动检查才记录首次发现；不按名称推断、不随机分配，不读取任务正文/聊天/记忆或调用模型。可拒绝、恢复、选择/切换一个隐藏方向；普通职业关注独立保留。首次证据永久保留，当前条件与历史分开展示，等级回落不自动认证或发奖。设计与验收见 [隐藏职业探索](G005_HIDDEN_CAREERS.md)。

schema v12只新增hidden_career_records/hidden_career_versions，原表不改列；GET只读，检查/偏好带revision与幂等UUID，发现按用户/方向/规则版本去重，失败整批回滚。最终验证：新增7项业务场景，全量254/254通过（artifacts/hidden-careers-tests.log）；隐藏探索7组与独立普通职业7组浏览器回归通过，页面异常0，仅预期跨页409资源提示，无其他控制台错误。构建、格式、文档和差异检查通过，桌面1440×1050/手机390×844与证据/关联对话框截图已检查。

正式3000经原启动器自动备份v11后升级v12；37张原业务表及备份比较完全不变，integrity ok、外键异常0，新证据表和审计表均0行。health ok/systemReady=true、ready v12、原账号initialized=true；仅只读登录页验证，未造正式探索记录或修改凭证。证据artifacts/hidden-careers/{formal-upgrade.json,formal-ui.json,browser/result.json}。

入口仍http://127.0.0.1:3000/#careers（原账号，LV10），点击“隐藏探索”；独立演示http://127.0.0.1:3159/#careers，密码Hidden-preview-2026。限制/人工步骤见 [隐藏探索验收](G005_HIDDEN_CAREERS.md#人工验收)。G005-03开发交付完成、待人工验收；不代表职业认证或此前功能已验收。本轮不push/部署，不恢复桌宠/语音。



## G005-02 普通职业路线（2026-11-02，待人工验收）

本轮按用户“继续开发”推进F027普通职业路线，不据此代签旧功能验收。提供程序员/教师/医生/工程师四个探索模板、自定义路线、0–3条关注、显式技能关联和只读历史；目标是学习探索，不进行就业/执业认证。学习达标数取当前技能自评，未关联显示待关联，不读取聊天/记忆或调用AI，不改主线/任务/天赋/奖励。设计与验收见 [普通职业路线](G005_CAREERS.md)。

schema v11仅追加career_versions快照表，原技能和业务表不改列；职业模块LV10，与技能树一致。最终验证：新增6项业务测试，全量247/247通过（artifacts/careers-tests.log）；职业浏览器7组和原技能6项回归通过，页面异常0，跨页旧版本409为唯一预期资源提示，无其他控制台错误。构建、格式、文档和差异检查通过；桌面1440×1050/手机390×844截图及可滚动保存操作已检查。

正式3000通过原启动器自动备份v10再升级v11，36张原业务表与升级前完全一致，备份匹配原库，新career_versions为0行，integrity ok、外键异常0；health ok/systemReady=true、ready v11、原账号仍已初始化。仅只读登录页检查，未向正式账号写测试路线或改凭证。证据artifacts/careers/{formal-upgrade.json,formal-ui.json,browser/result.json}。

入口：http://127.0.0.1:3000/#careers（原账号，LV10）；隔离演示http://127.0.0.1:3158/#careers，密码Career-preview-2026。人工步骤与限制见 [职业路线验收](G005_CAREERS.md#人工验收)。普通职业开发交付完成，待本人验收；隐藏职业G005-03待开始。本轮不push/部署，不恢复桌宠/语音。



## G005 可编辑技能树（2026-11-02，待人工验收）

用户明确要求进入下一阶段并选择G005，优先于G006旧接续提示的“仅处理验收反馈”；G006仍待人工验收，不自动改为已验收。本轮只做可编辑技能树，不扩展职业或AI自动改树，桌宠/语音保持移除。设计、规则与验收见 [G005 技能树设计](G005_SKILL_TREE.md)。保留内置技能标识、全部自评等级与原奖励；支持新增独立分支、多前置、名称/描述编辑和只读历史。保存前检查DAG、等级约束、版本冲突，重复请求不重复追加。

schema v10只新增skill_tree_versions配置快照表；原用户/完成/账本/技能进度表不改列。导出包含配置历史，加密备份恢复支持v5–v10；测试仅隔离库。验证完成：新增6项技能树业务测试，最终全量241/241通过（artifacts/g005-tests-final.log）；构建/格式/文档通过。隔离浏览器7组和原技能6项回归通过，页面异常0；循环/等级/并发冲突对应400/400/409三次预期拒绝，其他控制台错误0。桌面1440×1050、手机390×844及可滚动保存操作截图已检查。

正式3000由原启动器自动生成v9升级前备份后升级v10；35张原业务表逐表完全不变，备份匹配原库，新配置表0行，完整性ok、外键异常0。健康ok/systemReady=true、ready v10、原账号initialized=true，登录页仅只读验证。证据artifacts/g005/formal-upgrade.json、formal-ui.json；未登录/造正式技能或修改凭证，不push/部署。

预览：http://127.0.0.1:3000/#skills（原账号，LV10封印保持）；http://127.0.0.1:3157/#skills为独立合成LV10演示，密码Skill-tree-preview-2026。操作和限制见 [G005验收](G005_SKILL_TREE.md#人工验收)。下一阶段建议G005普通职业路线，先设计再开发；本轮不把普通/隐藏职业标成完成，也不强制只做旧功能验收反馈。



## G006 连续行动成就（2026-11-01，待人工验收）

本轮仅实现 G006，优先于下方“连续成就后续”的历史记录；桌宠和语音保持移除。设计、日期口径与验收契约见 [G006 设计](G006_STREAK.md)。保留原累计四项，新增连续 7/30 天永久荣誉；当前连续与历史最长按有效 local_date 同日去重，今天未行动可保留截至昨天的连续，断签归零。撤销后重算进度，永久荣誉不回收，不额外发 EXP/系统币，不改变原称号/等级/天赋/奖励。

验证：全量 235/235 通过（含新增6项连续日业务测试），最终构建/格式/文档检查通过；隔离浏览器8组通过，页面与控制台错误均0，桌面/手机/空状态截图已检查。证据：artifacts/g006-tests-verified.log、artifacts/g006-build-final.log、artifacts/g006-format-final.log、artifacts/g006/browser/result.json。正式3000仅健康/就绪/原账号登录页只读检查，schema9、initialized=true；未写正式测试数据。首次全量一次HTTP fetch失败，单独9/9与低并发235/235复验通过，原因未确定；保留原日志。

预览：http://127.0.0.1:3000/#achievements（原账号，LV3封印保持）；隔离演示 http://127.0.0.1:3156/#achievements，合成密码 Streak-preview-2026，固定模拟日期。人工步骤见 [G006 验收](G006_STREAK.md#人工验收)。下一步仅处理本人验收反馈，不自动推进其他功能，不恢复桌宠/语音，不push/部署。


## 2026-11-01 当前决定：桌宠全部移除（待人工验收）

用户已明确取消当前桌宠，Windows/网页角色、语音、专属聊天/任务连接、试听及Electron依赖均移除；旧接口关闭。正式账号、历史聊天/记忆、已生成任务和奖励保留，schema仍v9。唯一后续重开发依据见[桌宠停用记录](PET_RETIREMENT.md)。以下涉及原桌宠的混合重构内容仅为历史，不代表当前可用或仍待验收。

验证：保留业务229/229通过；最终类型/构建/格式通过，原Three.js体积提示保持。独立3150浏览器11项流程通过，页面/控制台错误0，覆盖无悬浮桌宠、旧入口410、扫描/属性/归档/手机布局/设置及隔离账号重置。证据artifacts/pet-retirement/{tests.log,build-final.log,format.log,browser-final.log}；文档13项/63需求检查通过。

当前正式本地预览3000 PID21616，health ok/systemReady true、ready schema9。本轮开始3000/3120均未运行，未终止既有正式服务；已启动原数据库预览，3150测试夹具验证后关闭。桌宠进程0，专属缓存与Electron目录不存在，已删除1个精确匹配的开机启动项。5个混合产物目录内旧桌宠截图/日志也已清理，无正式登录或测试写业务数据。

红测retired-features-red.log复现旧GET /pet-connect返回200而非410；实现后对旧连接/资源及pet/companion/speech接口所有GET/POST验证410、不建Cookie，隔离exportData前后完全一致。旧桌宠专属测试随功能删除，229是剩余有效业务测试加新增停用回归，不与历史343直接比较或冒称历史全部重跑。

## UI001–UI007 最终验证（2026-10-26）

基线5dd71ae（上一轮方案提交）+本轮开发，起始未提交内容均为上次中断的本任务文件，未重置丢弃。用户已确认React19+Three.js。最终命令与证据：

- `npm test`：310/310，通过；artifacts/ui-refactor-tests-final.log。新增九项映射/空值/证据/扫描时序4、归档删除6、重置领域5+HTTP1、桌宠候选4、本机语音2、随机/改期4、原生控制1，共27项，相对283基线增加27。
- `npm run build`：类型与生产构建通过，artifacts/ui-refactor-build-final.log；Three.js原有大于500kB分包提示保留，不称性能验收。最后仅独立预览fixture增加身份横幅，与业务/构建包无关。
- `python tests/ui_refactor_browser.py`：14项通过，artifacts/ui-refactor-browser-verified.log和ui-refactor/browser-result.json，pageErrors=[]、consoleErrors=[]。真实Playwright浏览器+3150独立数据库/模拟模型：九项与真实字段、原评估依据、扫描重入、随机接受、重复完成只发一次、候选取消/批准、未来改期、单条取消/删除/详情清空、批量/全部删除、390手机无横溢、减少动画、WebGL失败保留数值、隔离账号取消重置再确认清除回新建入口。
- `npm run format:check`通过，artifacts/ui-refactor-format-check.log；`node scripts/check-docs.mjs`通过13份必需文档、63项覆盖与本地链接；Python AST通过；默认项目换行配置下`git diff --check`退出0，artifacts/ui-refactor-diff-check.log。一次临时禁用autocrlf的检查将现有CRLF误判尾空格，未改仓库配置或批量重写文件，按项目默认配置复核通过。下方中间测试与失败保留，不代替本节最终结果。

失败链：host-panel先缺模块红测再4项绿；companion-local先缺服务、后次日预算Missing expected exception红测，修复后4项绿；pet-extra-controls先缺stepScale红测再绿。浏览器首次扫描class冲突，修为scan-phase；后续失败是alertdialog/精确按钮/新增提示checkbox的选择器歧义，修正为实际可访问角色和标签后全部通过。原生首次点击偶发idle，第二轮旧偏好白名单缺alwaysOnTop；补实际缩放坐标与有界状态等待、更新新增字段契约，并新增窗口级检查后最终115/112。没有把失败输出换成假通过，也未把合成模型当真实语义验收。

截图artifacts/ui-refactor/desktop-system.png、desktop-pet-tasks.png、mobile-system.png、mobile-pet-tasks.png、fallback-system.png、settings-reset.png；桌面、手机和任务截图已查看。正式3000仅健康/ready只读检查，重启前后schema9、systemReady true；PID49484，3120 PID17644。最终3150 PID30880为新的可体验合成账号，非浏览器最后被重置的夹具；真实桌宠10108日志pet-ready/visible true/online。首次重启自动审批额度报错未执行，用户继续后成功重启。无正式登录/业务写测试/密钥修改/模型调用/生产部署。

限制：未本人确认音色与输入手感、多屏/物理DPI、低配GPU或长期运行性能；浏览器语音仅已安装本机中文声线，第三方TTS只有接口、道具库存尚无，因此不承诺道具到账。任务候选10分钟/进程内缓存，重启须重申请；改期网络结果不明时先刷新，重复原请求安全拒绝，不新建第二份；归档删除重启后的旧revision拒绝，不承诺持久回放成功。所有状态待人工验收。

## UI001 重构设计与基线核对（2026-10-25）

本轮仅需求/设计文档：开始基线 `7b77778`，Git 干净，分支 master；Node v22.19.0、npm 10.9.3 和 Git/PowerShell 在 `D:\地球online` 成功执行，未发现必须改英文目录的证据。正式 3000 与模拟 3120 只读 `/api/health` 均 status=ok/systemReady=true；正式 `/api/ready` 返回 ready/schemaVersion=9。PID47036/17644 保留，不重启服务，不登录正式账号或运行重置脚本。

范围为 [UI001 设计](FRONTEND_REFACTOR.md)，尚无新功能实现；历史 283 项/原生112与109项不是本轮重跑结果。`node scripts/check-docs.mjs` 已退出 0：13 份必需文档、63 项需求覆盖和本地链接通过；`git diff --check` 已退出 0。框架选择待回复，未运行新界面的类型/构建/业务/浏览器/原生测试，不声称视觉或功能验收通过。

## 移除常驻面板（2026-10-25，最新）

从7eff7b6干净恢复，用户截图明确要求移除下方整块控制区。先调整原生断言：待机section/nav/button数量0且气泡hidden，red.log实际controls=8/bubbleHidden=false失败。随后移除面板DOM及按钮事件/状态绑定，保留不可见状态文本用于错误/离线契约验证；角色占窗口，临时气泡独立叠放，不占常驻面板位置。大小、语音、任务连接等继续固定原生菜单，不改权限/API/业务数据库。

artifacts/pet-minimal/native-first.log首次60项/独立重启63项通过，artifacts/p001/native-1792912833116/{first,restore}.json与idle/speaking/size截图留证，idle/speaking已查看。覆盖无常驻控件、清除气泡立即隐藏、静音文字8.2秒后已隐藏，以及四档大小、120次拖动不增长、菜单/快捷键、语音口型/离线/偏好故障/独立重启与隔离安全。窗口仍透明；说话气泡小于原面板，待机完全消失。renderer语法/格式/diff和文档检查通过；本轮界面反馈未重复260项业务测试/构建或历史任务夹具，相关历史通过保持历史身份。

## 拖动不放大与四档大小（2026-10-25，最新）

基线08aa523/Git干净；独立artifacts/pet-size/probe.cjs在真实Electron/150%DPI复现：初始261×441，40次setPosition回读301×481，40次明确260×440 setBounds回读261×441（probe.json）。根因是位置API重复使用原生舍入宽高。改为主进程从所选比例计算规范宽高，每次位置更新明确setBounds，绝不反馈原生尺寸；固定四档与WebContents zoom同步，偏好与位置分别保存，业务API/DB不变。

tests/pet-size.test.ts先缺模块失败（red.log），实现后3/3（green.log）：200次舍入模拟不增长、四档/工作区恢复/固定白名单、旧配置兼容与无界值回100%。最终全量260/260，tests-final.log；build-final.log和format-final.log通过，原有构建体积提示仍在。

原生native-red.log：120次拖动从261×441至380×560失败，已复现原bug；native-first.log修复后260/261的正常舍入被过严相等断言拒绝，改为相对设定尺寸±1DIP（不允许累计）。native-second.log首次57项/独立重启60项通过；artifacts/p001/native-1792911871429/{first,restore}.json记录120次移动/四档尺寸和内容zoom/控件无裁切/125%重启保存，以及原语音、动态、隔离、位置与故障回归。本轮pet:smoke未启用3140任务夹具，不把历史full-smoke61/57说成本轮重跑。size-75/150截图已查看。

未调用模型/生成素材/改启动项，未重启3000/3120、未登录或写正式业务库。尺寸只保存在本机pet偏好；正式桌宠替换后临时任务连接需本人重连。截图/日志/必要WAV保留，临时缓存按精确目标清理。真实鼠标手工/多屏不同物理DPI仍待人工验收。最终预览/清理/文档与本地提交见PROGRESS顶部。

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
