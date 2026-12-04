# API 契约与未来接口规划

## P012 人生章节

- `GET /api/life-chapters` 返回当前账号主线、章节状态、报告及最多 100 条可结算的已到账记录。
- `POST /api/life-chapters` 接收 `{key,goal,actions}`，每项任务 2–160 字、合计 450 字，2–5 项。相同 UUID 和内容重试返回同一主线，内容冲突返回 409。
- `POST /api/life-chapters/:id/settle` 接收 `{completionId}`。需要当前章及一条未使用的已到账记录，保存当时快照，原请求可幂等重试。
- `/api/system/interview*` 兼容 v2 与既有历史。v3 接收 22 项版本化选择，补评可附经历。`GET /api/system/state` 额外返回 `initialAbilities`，供档案复用原始评估。

## P009 工作台与个人主页（2026-11-15）

P009新增登录私有接口：GET/PATCH /api/profile（nickname,bio,revision）；GET/PUT/DELETE /api/profile/avatar。PUT JSON{revision,mime,data:base64}，原图最大8MB、路由JSON12MB且解析前认证；DELETE JSON{revision}。头像输出WebP并no-store；标准化至最长1024px、去元数据。过期revision返回409，不允许任意userId/时区/额外字段；旧JSON/跨站保护保留。正式已接入schema27，待人工验收。

详见 [P009实现与验收](P009_WORKSPACE_PROFILE.md)。

## F064 个人支出记账 API（schema v26）

所有写入接口要求已登录会话与同源 JSON 请求；记录始终限制在当前账号。金额字段 `amountFen` 为正整数分，描述最多 160 字，日期为账号当地的 `YYYY-MM-DD`。类别 key 使用固定列表：food、clothing、housing、transport、utilities、daily_goods、education、entertainment、sports、healthcare、travel、gifts、other；缺省/显式 null 表示未分类。

- `GET /api/expenses?month=YYYY-MM` 返回本人该月 `{month,entries,summary}`；金额与分类汇总均为分，月份按本地日期字段过滤。
- `POST /api/expenses` 接收 `{requestKey,amountFen,description,localDate,categoryKey?}`。请求键 UUID 用于幂等重试；省略类别时仅在唯一明确规则命中后自动分类，否则保留未分类。
- `PATCH /api/expenses/:id` 接收 `{expectedRevision,amountFen?,description?,localDate?,categoryKey?}`；旧版本冲突返回 409。描述改动后，未人工锁定的类别按本地规则重新判断。
- `DELETE /api/expenses/:id` 接收 `{expectedRevision}`；需要页面确认，版本冲突返回 409。
- `POST /api/expenses/:id/classify` 接收 `{consent:true,expectedRevision}`，仅允许逐笔明确授权。模型上下文仅包含该条描述，提示词只提供允许类别；响应为 `{categoryKey,expectedRevision}` 建议，不改记录。接受建议仍须用 PATCH 明确写入；未同意、模型失败、非法类别或过期 revision 均不写入支出。

金额不进入 EXP/系统币账本；接口不读写财务素养评分。个人数据导出加入 `expense_records`，加密备份 v26 校验支出表存在。

## P005 正式v25已接入（2026-11-04，待人工验收）

正式入口 http://127.0.0.1:3000/#tasks ，原账号密码，刷新页面后使用多方向选择、AI建议与手动分配。已按授权先备份验证再v24→v25；原全部业务表逐行排序SHA256一致，账号凭证hash、余额/等级账本、任务/主线、评分及历史保持；完整性ok、外键0，新task_growth_versions表0行，没有回填或改写旧完成。实际stop→start核对已提交数据逐行一致，正式登录页/认证保护只读通过，无正式登录或测试业务写入。服务保留运行。

417/417业务、构建含tsc、格式/文档、7组隔离页面流程通过；截图复核手机390px无横向溢出，pageErrors/意外console为空。证据 artifacts/multi-growth/{formal-v25-integration,formal-restart,formal-ui}.json、business-final.log、browser/result.json。原密码/多方向流水加密恢复通过。人工体验和真实AI分配质量仍待本人验收。

使用：个人安排多选方向→请AI建议分配→可手动调整，保存时总额守恒；自主行动多选后请AI评奖，在候选中改分配并确认；未完成周任务可展开“查看/调整成长方向”。AI原建议与实际采用分开保留。已有完成或撤销历史的任务冻结，未来日程另改，不重分旧流水。EXP/币一次、撤销逐项冲正；补录仍半奖且0练习，真实能力候选仍须有基线并本人确认。

[详细规则与验收](P005_MULTI_GROWTH.md)及[本机启动/关闭/备份手册](LOCAL_USE.md)。只在本机运行，不push/部署/改凭证或模型，不删除文件/历史；本轮收口后暂停，下一步仅本人验收和明确指出的问题修复。


## P005 分配接口

- GET /api/tasks/:id/growth：本人任务的当前分配/总额/来源/依据/版本，无分配的旧任务返回原单方向规则。
- POST /api/tasks/:id/growth：{points:{attribute:非负整数},proposalId?:UUID,expectedVersion?:非负整数}。版本冲突409；已有完成/撤销历史409；总额和维度严格校验，分配版本追加保存。
- POST /api/actions/generate：新增kind=allocation，输入title/minutes/total/attributes/description及UUID requestKey。只返回分配候选，不领奖或改分；候选保留，UI在实际任务中采用，不单独accept结算。
- 自主action可携带attributes多选，模型返回allocation，decide新增growth:{points}可手动覆盖；方向须与原选择一致，总额须守恒。原单方向请求兼容。
- 所有接口仍要求本人认证/同源，AI沿用原用量记录与每日20次候选上限；无新模型或额外隐私来源。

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


## P003 本机正式接入与收口（2026-11-04，待人工验收）

**当前事实以本节为准：正式 schema v23，固定构建本机模式，已保留运行。** 统一入口 http://127.0.0.1:3000/#tasks （原账号/原密码）；系统 /#system、随机事件 /#random-events、日历事实报告 /#reports、BUG工单/附件 /#feedback 同一正式服务。仅127.0.0.1，本机使用就绪，未公开上线；等级门控保持，不改本人等级。

P001先完成v19→22；P002再按本人追加授权完成v22→23。两次都先备份并验证完整性/外键/各表逐行排序SHA256；迁移前后全部原业务表摘要一致（含账号密码hash、会话、任务、主线、完成、账本），新增8表/5表均0行，ready/health/initialized正常。正常既有调度继续，未正式登录或写业务测试资料。完整证据 artifacts/personal-release/{v22-integration,v23-integration,local-final-verification,formal-ui}.json；详细备份路径在其中与 .data/backups/*.verified.json，本身不入Git。

正式v23已接入每周/指定日期、休息日、明日起暂停恢复、独立一次性支线、类型筛选、完成/撤销/归档及7天半奖补录。补录EXP/币50%向下取整、无练习分，撤销扣回、重补同额，冻结半奖防普通完成绕过；实际录入/行动日期及每次事件可查。历史完成不批量重写。开发已完成、正式已接入，**本人验收仍待进行**，不代签旧功能与长期体验。

最终401/401业务通过，构建含tsc/Prettier/文档13项63需求检查通过，8组桌面/手机浏览器与5项隔离运维通过，手机最终截图复核无横向溢出；pageErrors/意外console为空。原Three.js/主包>500kB提示仍在。正式固定构建登录页及401保护通过，不代表本人业务已体验。Windows PowerShell中文命令行输出编码曾导致停止身份保护拒绝；已显式UTF-8修正并实际验证匹配/停止/重启，原库逐行不变。新增迁移断言曾把personality误算，已修正并重跑401/401；未据失败测试执行正式升级。

[本机使用手册](LOCAL_USE.md)含启动/停止（每次先自动备份）、日终手动备份、新目录恢复、加密外存及验收步骤；[日程规则](PERSONAL_RELEASE.md)含日期范围/奖励/生效范围与限制。实际正式新目录恢复演练通过，未自动切库；已运行时start不重复开进程。无Windows登录自启/崩溃自动拉起/异地自动备份，重启电脑后手动start；睡眠关机不调度，不追发旧日。加密恢复64MiB限制保持，原模型安全配置未改，健康显示连接已配置，不代表质量已验收。

本轮范围已收口，**不再自动选择下一功能**。多人/外网/职业研究扩展/模拟器/插件不推进，桌宠语音不恢复。不删文件/历史，不改.env/凭证/CI，不push或公开部署。下一步仅本人真实使用与验收，发现问题后再明确指定修复。


## P002 接口

- GET /api/personal-schedules：只读当前/待生效版本、近期任务、补录与事件。
- POST /api/personal-schedules：{revision,requestKey:UUID,operation}；save{id,config}、settings{config}、backfill{taskId,day}、undoBackfill{completionId}。严格输入、本人认证/同源、BEGIN IMMEDIATE、相同请求返回原结果；冲突409保留草稿。写配置后下次30秒调度或sync生成当天实例。
- POST /api/personal-schedules/sync：核对本人当天规则，唯一(series,date)；不调用模型、不追发旧日。
- 原 tasks/:id/complete、undo、archive 保留；本人排期仅当天完成；已标记补录的撤销恢复走补录接口，原半奖快照冻结。

## P002 个人日程与本机收口（2026-11-04，待人工验收）

本节为最新状态，覆盖下方历史“下一功能/正式版本”说明。开发完成：每周/指定日期、全局休息日与暂停/恢复、独立一次性支线与可选主线关联、按类型筛选、完成撤销归档，以及今天和过去7天补录。修改/暂停/恢复/休息规则明日起生效；今天已发实例和原历史不重写；每天每安排最多一项、不追发停机/暂停旧日。支线实例终身一次，不因改日期或恢复重复发出。

用户将补录从最初零奖励改为50% EXP/币向下取整，已确认15/5→7/2、不发练习分；撤销扣回，重补同额，禁止切普通完成拿全奖，原快照和实际录入/行动日期/每次事件保留。余额不足时拒绝撤销并回滚，不产生负余额。此规则覆盖P001此前的零奖励讨论。v23只新增5表；JSON仍version1，增加到69业务表，加密恢复支持v5–v23。

目前自动验证：401项业务测试（以最终日志为准）、构建含tsc、Prettier；8组隔离浏览器流程与5项本机备份恢复检查，手机390px最终截图已复核，无横向溢出、pageErrors与意外控制台错误为空。证据 artifacts/personal-release/{business-final,build,format-final,browser-final}.log、browser/result.json、maintenance-test.json。测试夹具首次UUID格式错误已修正后复验，不代表产品故障。

开发交付、正式接入、人工验收分开：正式当前仍P001/schema22，本次v23已获用户授权，下一步先备份验证再接入；本节不提前声称已迁移。设计/验收见[个人日程](PERSONAL_RELEASE.md)，本机启动/停止/备份/新目录恢复见[使用手册](LOCAL_USE.md)。仅本机长期使用，完成范围后暂停，不继续职业/研究/模拟器/插件/多人，不push/公开部署，不改凭证/CI，不删除历史。


## G009-01 私有BUG工单（schema22）

全部本人认证、LV1、no-store，同源JSON；该路径在专用1MiB JSON解析前即核对会话，其他API仍128KiB。旧服务缺bug-tickets能力时不展示已接入。

- `GET /api/bug-tickets`返回tickets列表（最多50）、limits、suggestedVersion（开发标识，非核实发布号）；`GET /api/bug-tickets/:id`返回本人正文/当前revision、全部版本和附件元信息，无原字节base64。
- `POST /api/bug-tickets`：严格`{requestKey:UUID,operation}`。create(fields,attachments,consent:true,mediaConsent:boolean)；revise(id,revision,fields,note,consent:true,mediaConsent:boolean)；status(id,revision,status,note)。fields为title/steps/expected/actual/appVersion/environment/redactedLog；status=open/investigating/verifying/closed，仅本人标记。
- attachments最多3个`{name,mediaType:image/png|text/plain,base64}`，PNG名称.png，UTF-8文本.txt/.log；每个256KiB/合计512KiB/本人总8MiB。正文确认必需，有日志/附件时另须媒体确认，记录到对应版本。常见凭证/完整档案模式拒绝且不回显原值；图像/元数据和非标准凭证仍须本人检查。
- UUID同操作重放原ID/版本，不同正文409；旧revision409，失败无半单。50单上限；20个常规版本含创建，停止正文修订/重开，尚未关闭可追加最终关闭版21。超量413，仍可读原资料。
- `GET /api/bug-tickets/:id/attachments/:attachmentId`按本人/工单双重限定，下载前核对存储字节与摘要，Content-Disposition attachment、原媒体类型、nosniff/no-store。只从SQLite读，不接收文件路径，不公开静态附件。无模型、网络投递或开发者操作。


## G008-01 日历事实报告（schema21）

本人认证、LV3，统一API no-store；读取只读一致快照，不调用模型。calendar-reports能力缺失的旧服务不展示可用面板。

- `GET /api/calendar-reports/preview`，严格query：`kind=week|month&anchor=YYYY-MM-DD`，或`kind=custom&start=YYYY-MM-DD&end=YYYY-MM-DD`；返回window/cutoff/ruleVersion/fingerprint/facts/activity/evidence/omittedUnknownTimes/limitations，不持久化。
- `GET /api/calendar-reports`返回today/timezone/limit=100/reports（ID/保存时刻/冻结窗口）；`GET /api/calendar-reports/:id`返回本人冻结报告，不存在404、等级不足403。
- `POST /api/calendar-reports`严格JSON、同源：`{window,requestKey:UUID,expectedFingerprint:64位小写hex,consent:true}`。事务内重核事实、日期与时区，变化409要求重新预览；实际保存时刻作为cutoff。相同UUID/同正文返回原报告，不同正文409。不能接收客户端snapshot/奖励或任意字段。
- 自选最多366当地日，周一开始，当前周/月只截到今天并标partial；原始依据最多2000条、每人最多100份，超量413且无部分保存。已知当地日的旧完成/账本不因精确时刻未知漏计；观察未知保存时间不伪造归窗。下载在前端从已保存原对象生成JSON/Markdown，无额外模型或业务写入。


## G004-02 随机事件（schema20，隔离交付）

- `GET /api/random-events`：本人认证、no-store、只读一致快照，返回revision/today/now/settings/nextEligibleDay/budget/records/history；expired为当前时间投影，不写状态。history最近100条，完整记录在导出random_event_operations。
- `POST /api/random-events`：同源JSON、本人身份、严格拒绝额外字段。统一`{revision, requestKey: UUID, operation}`，同UUID/同正文返回原结果，不同正文或旧revision为409。操作configure(enabled:boolean,intervalDays:1|3|7,consent:boolean)、draw(day)、accept(id,day)、reject(id,reason<=500)、reschedule(id,day)；day为客户端确认的当地YYYY-MM-DD，服务端重查。
- draw在锁内检查启用、当地日期、365结果/1000新操作上限与已冻结间隔，服务端crypto.randomInt三项等概率后冻结完整目录与索引/时区/间隔、生成时间和24小时截止。refresh/GET无抽取、无奖励；accept期限外、关闭、旧日期/版本或不足5分钟均拒绝，无半个任务。达到1000后仍可关闭、拒绝与reschedule原已接受行动。
- accept/reschedule复用任务领域固定5分钟event一次性任务与原完成撤销账本，完成才15EXP/5币。新模块不调用模型、不读聊天等私人档案；仅预算读取原初始化分钟。当前正式服务v19不提供本API，前端能力random-events缺失时隐藏入口/显示暂未启用。


## G004-01 隐藏任务接口（2026-11-04）

本人认证、LV1、GET no-store、POST JSON/同源。GET `/api/hidden-tasks` → `{revision,today,settings,rules,budget,records,history}`，一致只读快照，无种子授权或后台检查。settings=`{enabled:false,ruleKeys:[],days:30,authorizationRevision:0}`缺行默认；budget仅提取初始化优先级中的availableMinutes（草稿→最新评估回答→初始回答），不读取评估/天赋内容；unknown为null。records含冻结rule/evidence（发现窗口/完成ID和修订/原任务/日期）、sourceCurrent/authorized、status、taskId/当前task状态、决定时间/原因。history含操作/结果/时间。

POST `/api/hidden-tasks`严格`{revision,requestKey:UUID,operation}`：

- configure：`{kind:"configure",enabled:boolean,ruleKeys:唯一固定key[],days:7|30|90,consent:boolean}`，启用须至少一规则且consent=true。key仅learning_reflection/professional_notes/fitness_reflection；变化递增授权代次。
- check：`{kind:"check"}`，仅已启用且所选规则内；读取当地日窗口、非未来/未撤销完成、排除本模块生成任务。最多500条，超限413整批不保存。每人每规则版本只存一条；仅重新授权仍有效且在窗口的待选，拒绝不恢复。
- reject：`{kind:"reject",id:UUID,reason:<=500字符}`，仅待选，拒绝本规则版本后不再重复出现，可在关闭状态处理。
- accept / reschedule：`{kind:"accept"|"reschedule",id:UUID,day:"YYYY-MM-DD"}`。接受校验最新授权/来源完成revision、当天和预算；重排只处理未完成/未归档的已接受任务，沿用task_id，可在关闭状态管理。未知时间拒绝，预算不足或日期/来源/授权变化409，不替换原计划。

返回`{revision,...结果}`；请求同内容同UUID幂等，不同内容或旧revision409，本人候选不存在404，非法/额外字段400。1000次后停止新发现/接受/启用，仍可关闭/拒绝/重排；到上限重复关闭返回当前revision/noChange，不新增审计。所有新增任务、状态和审计同事务回滚。奖励不由客户端提供：仅创建5分钟easy/side/event任务，固定15EXP/5币、无额外天赋加成；发现/接受/重排不结算，完成/撤销用已有任务API与账本。正式v18未接入此接口；v19隔离3170可用，旧服务能力列表无模块则页面显示未启用。

## G003-01 方向建议接口（2026-11-04）

本人认证、GET no-store、POST JSON/同源，独立LV1；原`/api/careers`编辑与历史仍LV10。GET `/api/directions` 返回`{revision,viewRevision:null,routes:[{key,name}],report,stale,staleReasons,history}`；history为生成/决定的版本元数据。GET `/api/directions/:revision`读取对应建议历史快照，非法整数400/不存在404；不会读取其他账号，不写资料、不取得写锁。

POST `/api/directions`严格`{revision,requestKey:UUID,consent:true,input:{interests:领域key[],activities:活动key[],targetKeys:已有路线key[],weeklyMinutes:0..10080有限数|null,constraints:<=1000字符,useSkills:boolean}}`。领域technology/writing/arts/outdoors/nature/social/health；活动learn/make/express/collaborate；选项唯一、未知/重复/额外字段拒绝。targetKeys最多20且必须已存在；不提交伪造技能，服务端仅在useSkills=true时读取已关联技能自评。空输入允许信息不足，null和0独立。

POST `/api/directions/decision`严格`{revision,requestKey:UUID,reportId:UUID,candidateKey,decision:"unreviewed"|"saved"|"rejected",reason:<=500字符}`，只允许当前报告方向；旧报告409、未知候选404。saved仅保留供比较，不设置职业关注或主线。写入返回`{revision,reportId}`，UUID同操作同内容重放幂等，不同内容/跨普通职业操作或旧revision409。共享career_versions revision，最多50份生成/300条建议操作，超限413，失败全部回滚。普通职业保存必须保留报告，读取只提示资料变化。

每份report保存direction_v1/来源/限制、generatedAt、本次输入、完整路线与可选技能快照、候选证据/缺口/未知/问题/分钟及决定。schema仍18，导出/加密恢复包含原职业JSON扩展；不调用模型、不读取旧兴趣/性格/记忆，不触发任务经济。

## G002-02 兴趣探索接口（2026-11-03）

本人认证、GET no-store、POST JSON/同源，无额外等级门槛。GET `/api/interests` → `{revision,currentId,records,catalog}`；GET `/api/interests/:id` → `{record,versions}`，每版冻结answers/result/catalog/version/createdAt。result保留generatedAt、exploration_v1、线索标签/候选/理由/剩余预算。本人不存在404，非法UUID400。

POST `/api/interests`严格接收`{revision,requestKey:UUID,operation}`。save为`{kind:"save",id:UUID,consent:true,catalogVersion:1,answers}`；confirm/withdraw为`{kind,id}`。answers严格为`{domains:{目录key:{preference:0..4整数|null,horizon:"try"|"sustain"|"decline"|null}},activities:目录key[],weeklyMinutes:0..10080有限数|null,sessionMinutes:0..1440有限数|null}`。领域可为空、活动不重复、未知key/版本/额外字段拒绝400。空值null代表未知，0保留，领域缺键不推断不感兴趣；清空{}和[]可保存/确认。

写入返回`{revision,id}`，本人revision乐观锁/UUID同内容幂等、不同内容或旧revision409；每人100份、每份100版本，超限413；事务失败回滚。保存默认草稿，确认最新草稿替换旧当前，撤回/编辑不自动回退；GET无写入。所有候选纯本地、共用每周预算；无任务/主线/奖励或外部模型副作用。清空/撤回保留历史，本接口不含删除操作。仅隔离预览已接入，正式仍schema17。

## G002-01 性格自述接口（2026-11-03）

本人认证、GET no-store、POST JSON/同源，无额外等级门槛。GET `/api/personality` 返回revision/currentId/records（仅档案元数据）/questionnaire。GET `/api/personality/:id` 返回本人record与所有未删除的versions；每版含answers、result、冻结questionnaire、version/createdAt。删除档案仍返回最少元数据，versions=[]，不暴露已清除内容。状态时间按账户时区显示，保存不是客观测量时间。

POST `/api/personality` 严格{revision,requestKey:UUID,operation}。operation可为{kind:save,id:UUID,consent:true,questionnaireVersion:1,answers:{题目key:0..4整数或null}}；{kind:confirm|withdraw,id}；{kind:delete,id,confirmed:true}。未填为缺键，不补0；未知题/版本/额外字段拒绝。保存默认草稿；每方面≥2明确回答才生成描述，至少一方面有足够信息才可确认最新草稿。新确认替换旧当前，撤回不回退；保存修改已确认会回草稿。最多100档案（含删除元数据）、每档案100问卷版本。

400格式/同意/信息不足/状态错误，401未登录，403跨站，404非本人或不存在，409旧revision/异内容重放/已删旧操作重放，410已删档案不能复活，413数量上限。相同UUID/内容返回原revision/id，不追加版本；原指纹因删除清除后不重放。删除清空所选本模块全部答案/结果JSON和旧操作指纹，其他记录不变；旧备份/导出副本不自动擦除。所有写入原子。见 [规则/限制](G002_PERSONALITY.md)，不与AI对话语气接口混同。

## G001-03 主属性定义接口（2026-11-03）

本人认证、原growth LV3封印、GET no-store，POST JSON/同源。GET `/api/attributes/definitions` 返回revision和当前definitions（含停用）；GET `/api/attributes/definitions/:key/history` 返回本人全部定义版本。定义含key/name/short/description/unit=分/parent=null/method/order/active/version/createdAt/builtin；配置创建时间不是评估时间。

POST `/api/attributes/definitions`：严格{revision,requestKey:UUID,definition:{key,name,short,description,unit,parent,method,order,active}}。新增key须custom_UUIDv4，内置名称可改而稳定key/分/无父级/方法/启用状态不可变；当前逻辑key唯一，修订追加版本。名称不可与其他项重复（含停用），最多64项；order为0–999整数。400格式/内置约束/停用，401未登录，403封印或跨站，404历史不存在，409旧revision/重名/请求重用。

POST `/api/attributes` 保留原11项原始{key:score}请求，新增版本封装{values:{key:score},definitionVersions:{key:version}}；分数仍0–100整数、只追加修改项。自定义必须带版本，版本字段须与values范围一致；旧页版本拒绝409、停用拒绝400，失败整批回滚。新手动观察与定义关联同事务，AI入口仍只接受原11项。

GET `/api/dashboard` attributes含全部主属性（包括停用），追加definitionVersion/active/builtin/unit/method/description/order等配置字段；自定义当前分只取当前方法阶段，未记录为null，练习EXP独立。GET `/api/attributes/history`可查所有已定义key，records追加definition（旧记录null）与comparisonKey；方法阶段不同不连线，AI档案仍不猜关联，自定义不生成AI档案。其他原协议保持。详见 [G001-03](G001_ATTRIBUTE_DEFINITIONS.md)。

## G001-02 原属性历史接口（2026-11-02）

GET `/api/attributes/history?attribute=learning&window=90`，本人认证、原growth LV3；默认learning/90，attribute仅原11项，window仅7/30/90/all，重复/额外查询字段拒绝。401未登录，403封印，400参数错误；Cache-Control:no-store，不写任何业务表。

返回attribute/window/start(null表示全部)/end/timezone/cutoff、按保存时刻/同刻rowid升序的records、独立archives。record含id/score/source/savedAt/observedAt(null)/localDate(异常时间null)/method/comparable/methodBasis/methodChanged；旧小数和source原样保留。start/end为本人当地日期首尾包含，排除截止点之后的记录；异常旧时间仅全部中保留、不画图。

archives与记录窗口/来源筛选独立，含id/source/savedAt/linkedObservationId(null)/score/reason/answers/error；初评savedAt=null，复评为原created_at。无外键，不声称档案对应某条记录。格式异常档案返回明确error，不补造理由。方法规则、隐私与大数据量限制见 [G001-02](G001_ATTRIBUTE_HISTORY.md)。现有POST自评、dashboard旧字段、个人导出契约保持。

## G001-01 子维度接口（2026-11-02）

本人认证、POST严格JSON/同源；API不额外封印个人数据，成长页仍沿用原LV3门槛。新数据不进入模型/任务奖励。

| 接口 | 行为 |
| --- | --- |
| GET /api/subdimensions | 当前全局revision、定义/当前可比最新记录、九个可选模板、账号时区；GET不写 |
| GET /api/subdimensions/:key/history?days=90 | 本人定义版本和当前记录/各次纠正；days只允许0（全部）/7/30/90，按观察日期过滤 |
| POST /api/subdimensions | {revision,requestKey,operation}，返回{revision} |

operation为{kind:definition,definition}或{kind:entry,entry}。定义字段key/parent(fitness或professional)/name/unit/method/description/min/max/active；记录字段id/metricKey/definitionVersion/observedOn/value(number或null)/note，来源由服务器固定manual。未知必须写原因；客户端不得伪造source/版本时间；新记录必须当前定义且启用。纠正保留同指标/定义版本，原版永久在历史中。

400格式/范围/日期/停用错误，401未登录，403跨站，404非本人/不存在指标，409旧revision/异内容请求重用/同父级重名/定义已变化/纠正换归属。相同UUID重放不追加，任意持久化失败整体回滚，不修改原0–100自评、EXP或币。详见 [G001-01](G001_SUBDIMENSIONS.md)。

## G007-02 定期研究接口（2026-11-02）

本人认证、无等级门槛；POST沿用JSON与同源保护，严格字段。没有客户端提交URL/凭证或要求执行上游代码的入口。

| 接口 | 行为 |
| --- | --- |
| GET /api/research/monitor | 只读当前设置/账号时区/固定来源、最近20次运行和20条通知；不联网研究 |
| POST /api/research/monitor/settings | {revision,requestKey,enabled,sources}，本人修订与UUID幂等；sources只允许habitica/dify/langgraph且至少一项 |
| POST /api/research/monitor/run | {revision,requestKey}，显式手动检查，暂停时可用；返回持久化运行状态 |
| POST /api/research/monitor/notifications/:id/read | 空JSON，标记本人通知已读，重复无额外变化 |

400校验，401未登录，403跨站，404非本人/不存在通知，409旧设置/请求异内容/已有在途。合法运行的网络/保存失败返回200加status=failed和脱敏error（不能只看HTTP判断成功）；配置变化status=cancelled。重复请求可返回running，完成后同UUID重放最新已保存运行，不重复联网。上游仅最新稳定release，发布文本默认未经独立核验；无变化newCount=0且不加通知。详见 [G007-02](G007_MONTHLY_RESEARCH.md)。

## G007-01 研究接口（2026-11-02）

所有接口本人认证，无等级门槛；POST沿用JSON/同源/CSRF保护。研究不联网/不调模型/不执行建议。

| 接口 | 行为 |
| --- | --- |
| GET /api/research | 当前revision、records、suggestions；首次空数组，GET不写 |
| GET /api/research/history | 倒序revision/createdAt/kind/title，决定另含decision/reason |
| GET /api/research/versions/:revision | 本人只读历史快照，不存在404 |
| POST /api/research | {revision,requestKey,operation}，返回{revision} |

operation严格三类：{kind:record,record}、{kind:suggestion,suggestion}、{kind:decision,id,decision,reason}；内容字段见DATABASE/G007。decision仅pending/accepted/deferred/rejected；采纳仍未排期/未安装。400输入/日期/URL/核验依据/未知字段错误，401未登录，403跨站，404关联/版本不存在，409并发修订或请求复用异内容/同名建议。UUID重试原结果，不隐式重复写；失败回滚。来源仅存公开域名HTTP(S)链接，拒绝带账号密码/明显本地地址，不验证远端内容，客户端以纯文本渲染。没有安装/执行接口。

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

用户已明确取消当前桌宠，Windows/网页角色、语音、专属聊天/任务连接、试听及Electron依赖均移除；旧接口关闭。旧`/api/pet/*`、`/api/companion/*`、`/api/speech/*`及桌宠连接/资源地址对所有方法返回410且不创建会话、不调用模型；非桌宠接口继续原鉴权。正式账号、历史聊天/记忆、已生成任务和奖励保留，schema仍v9。唯一后续重开发依据见[桌宠停用记录](PET_RETIREMENT.md)。以下涉及原桌宠的混合重构内容仅为历史，不代表当前可用或仍待验收。

验证：保留业务229/229通过；最终类型/构建/格式通过，原Three.js体积提示保持。独立3150浏览器11项流程通过，页面/控制台错误0，覆盖无悬浮桌宠、旧入口410、扫描/属性/归档/手机布局/设置及隔离账号重置。证据artifacts/pet-retirement/{tests.log,build-final.log,format.log,browser-final.log}；文档13项/63需求检查通过。

## UI001–UI007 已实现接口（2026-10-26）

以下均走原earth_session鉴权、同源写请求与JSON校验，未登录401/跨站403/输入无效400；不接受任意SQL或命令。原路由/原字段保持，schema仍v9。

| 方法/路径 | 输入 | 结果与边界 |
| --- | --- | --- |
| POST `/api/conversations/delete` | `{revision,requestKey:UUID,all:true}`或`{revision,requestKey,archiveIds:UUID[]}`，二选一 | 删除所选或全部已归档会话的消息，当前generation不删；返回删除数量与新revision。全量跨页，独立记忆保留但断开原消息引用。10分钟/最多512进程内回放，重启旧revision409，不重复扩大删除范围。旧归档requestKey遇墓碑410。 |
| POST `/api/account/reset/prepare` | `{password,confirmation:'重新觉醒'}` | 原密码与当前活会话验证，返回`{token,expiresAt}`；不清除。5次错误/15分钟限流429；凭据60秒、当前会话绑定、进程内，重开/会话撤销失效。该模块同时拒绝query。 |
| POST `/api/account/reset/commit` | `{token,confirmation:'重新觉醒'}` | 校验同一活会话，完整事务删除该账号及所有关联业务表/会话，成功`{ok:true}`并清Cookie；失败回滚、凭据可重试，过期/错会话409。模型所有者凭据和运维计费库不删除。 |

删除和重置不由桌宠自由聊天调用；页面均展示明确范围和最终确认，自动验收只用隔离账号。数值面板/扫描/语音不新增评分接口、不随机写真实能力。网页语音仅本机声线，第三方适配未配置，不新增外部文本上传。

## 1. 通用协议

请求/响应 JSON，UTF-8。写操作必须 `Content-Type: application/json`，body≤128KB。Cookie `earth_session`，HttpOnly、SameSite=Strict、Path=/、7 天；生产 Secure。前端与 API 同源。

客户端不传 user_id；服务端从会话定位用户。除 health、ready、auth/status、auth/setup、auth/login、auth/logout 外均需登录。跨站 Origin 或 Sec-Fetch-Site=cross-site 写请求拒绝；服务端脚本可无 Origin，但必须正常身份验证。

成功：创建 201，普通查询和修改 200；动作返回 `{ "ok": true }`；创建目标/任务/商品返回 `{ "id": "uuid" }`。失败统一 `{ "error": "中文说明" }`。

| HTTP | 语义 |
| --- | --- |
| 400 | 内容或状态不合法、币不足、前置不满足 |
| 401 | 未登录、会话过期、密码错误 |
| 403 | 跨站请求、初始化口令错误 |
| 404 | 对象不存在或不属于当前用户、接口不存在 |
| 409 | 已初始化、请求标识与另一个兑换冲突 |
| 413 | 请求过大 |
| 415 | 写请求不是 JSON |
| 429 | 登录/初始化尝试过多 |
| 500 | 未预期服务器错误；不返回内部凭证 |

登录/初始化按连接来源限制 15 分钟 20 次（当前所有尝试计数）。反向代理下可能共享来源，需生产前改进可信代理和限流规则。

## 2. 现有接口

### R002 契约修订

### R003 初始化接口

GET /system/state 返回 profile（answers/assessment/talent/routeStatus/goalId）、ai（仅 configured 布尔值）、最近 40 条 messages。R008 已移除 POST /system/connection（404），所有者在服务端统一配置。POST /system/interview/draft 保存完整问答；POST /system/interview 保存并真实生成评估，重复成功请求返回已保存结果。问答包含 11 项 scales(0–4)、direction、background、interests、constraints、availableMinutes(10–360)、sleepHours(0–12)。模型异常仍保存答案。

POST /system/awaken：85% 分析+15%单次服务端随机，重复返回持久结果。POST /system/route/approve：觉醒后宿主确认创建主线，重复不创建第二个目标。以上动作 body={}（除问答/连接）。初始评估每维 score/reason，路线含 title/description/horizon/steps；schema 校验后写入，拒绝缺维度与越界数值。

dashboard 新增 features，字段含 requiredLevel/unlocked。LV1 不返回商店、兑换、技能、成就或高级报告内容；初始基础属性可读。rewards 需要 LV5、skills 需要 LV10、attributes 写需要 LV3；不足返回 403 功能封印提示。手动 POST /tasks 和 /goals 保留输入校验后拒绝（403），等待 R003/R005 的系统发布/主线确认接口替代。旧 H02 浏览器脚本只适用于旧版，不再作为当前金手指交互测试。

### GET /health

公开。响应 `{ "status": "ok", "version": "0.1.0", "systemReady": true }`。仅进程存活，不代表数据库完整备份、模型服务或全部依赖已健康。

### GET /auth/status

公开。响应 initialized:boolean、user:安全 User 或 null、requiresSetupToken:boolean。User 为 id、nickname、timezone、created_at，不含密码。用于决定初始化、登录或主界面。

### POST /auth/setup

公开但仅首次。字段：nickname 去空白 1–24 字；password 10–128 字；timezone 合法 IANA；attributes 可选，key 必须是已知属性，整数 0–100；setupToken 可选，服务器配置时必填且一致。

示例：

```json
{"nickname":"探索者","password":"replace-with-your-own-password","timezone":"Asia/Shanghai","attributes":{"learning":40}}
```

示例密码是文档占位，不作为默认密码。响应 201 `{user}` 并设置 Cookie。初始化创建默认奖励清单，不创建假任务/假成长。重复初始化 409。

### POST /auth/login

字段 password 字符串 1–128。成功 `{user}` 与新 Cookie；失败 401。单用户无用户名字段。密码恢复暂未实现，需 M013。

### POST /auth/logout

body `{}`。撤销当前会话并清 Cookie，返回 ok。用户业务记录保留。

### GET /dashboard

登录必需。返回 Dashboard（完整类型 src/shared.ts）：

| 字段 | 内容 |
| --- | --- |
| user | 安全用户字段 |
| today | 用户时区当地日期 |
| stats | exp、coins、level、levelExp、nextLevelExp、totalCompleted、todayCompleted、streak |
| tasks | id、title、type、difficulty、attribute、goal_id、created_at、completed、exp、coins |
| goals | id、title、description、target_date、status、total、done |
| attributes | key、name、short、score/null、practice、previous/null、assessedAt/null |
| achievements | key、name、description、target、progress、unlocked、unlockedAt/null |
| rewards | id、title、cost |
| redemptions | id、title、cost、created_at |
| activity | 最近 30 个当地日期的 date、count、exp |
| skills | key、name、description、prerequisites、level、available |
| feedback | id、content、type、status、created_at |

completed：每日仅今日，其他一次性保持完成。goals total/done 基于未归档关联任务，包含每日今日状态，不能称为长期目标客观进度。streak 从今日或昨天向前计算有行动的连续天数。exp 为净有效经验。API 当前无分页，大历史需 M012 优化。

### POST /goals

title 1–160；description≤2000 默认空；targetDate 空或合法 YYYY-MM-DD，默认空。201 `{id}`。所属用户由会话决定。

### POST /goals/:id/finish

body `{}`。设 status=completed。当前由用户自行确认达成，不自动验证专业资格或成果。不存在/外部用户对象 404，历史不删。

### POST /tasks

title 1–160；type main/side/daily；difficulty easy/normal/hard；attribute 已知 key；goalId 可选 UUID，目标必须属于当前用户且 active。

```json
{"title":"学习 Python 30 分钟","type":"daily","difficulty":"normal","attribute":"professional"}
```

201 `{id}`。奖励服务端由规则固定：15/5、30/10、60/20。客户端不得自定义 exp 或 coins。初版无编辑接口。

### POST /tasks/:id/complete

body `{}`。事务结算当前 occurrence。重复完成返回 ok，奖励不增加；归档任务拒绝，陌生对象 404。隐式幂等 key 是 task_id+当地日/once。

### POST /tasks/:id/undo

body `{}`。无有效完成时成功无变化；有完成时退回 EXP、练习经验、奖励币。币已花费导致不足返回 400，完成状态保持。初版日常只撤销今日发生，历史编辑尚未实现。

### POST /tasks/:id/archive

body `{}`。当前任务隐藏，记录与流水保留，返回 ok。非文件删除；归档后不能继续完成该任务。暂无取消归档接口。

### POST /attributes

body 为已修改项 map，例如 `{ "language": 55, "fitness": 52 }`。整数 0–100；未知 key 拒绝。追加自评，空对象无变化。不得以 null 表示清除既有历史。返回 ok。

属性 key：learning、professional、math、language、execution、fitness、social、emotional、decision、finance、mindset。它们是初版固定定义，尚无动态定义 API。

### POST /rewards

title 1–160；cost 整数 1–100000。201 `{id}`。奖励由用户自行兑现，接口不执行真实购买。

### POST /rewards/:id/redeem

body `{ "requestKey": "客户端生成的 UUID" }`。相同 key+商品重试返回 ok，不重复扣币；key 已用于另一商品 409；币不足 400。

客户端应为同一个兑换意图保留 key，在结果未知时用原 key 重试；新意图生成新 key。当前 UI 每次点击生成新 UUID，网络不确定后的显式恢复待完善，记录为技术债。

### POST /skills/:key

body `{ "level": 1 }`，整数 0–5。当前 key 为 computer、python、algorithm、ai、research。前置须≥1；已有后续技能时不能将前置设 0。返回 ok；非法 key 404。

### POST /feedback

type suggestion/bug；content 去空白 3–2000。201 ok。状态 recorded；仅保存到当前服务器，不发消息或邮件，不自动进入开发者后台。

### GET /export

登录必需。附件 JSON，文件名 earth-online-export.json。format、version、exportedAt、user、tables；排除 password_hash、sessions 和 token。当前无导入接口，不保证可直接恢复系统。

## 3. 未来接口规划（未实现）

下表是模块契约候选，开发到对应阶段再细化并更新 OpenAPI，不得用它们构造当前可用性说明。

| 模块 | 候选接口 | 主要契约 |
| --- | --- | --- |
| 评估 | /assessments、/assessment-methods、/evidence | 方法版本、原始值、来源、复测 |
| 属性 | /attribute-definitions、/attributes/:key/history | 定义、父子、历史窗口 |
| 日程 | /task-definitions、/task-instances、/schedules | 模板版本、休息、补录、暂停 |
| 成就 | /achievement-definitions、/achievement-unlocks | 条件、版本、证据 |
| 技能职业 | /skill-graphs、/careers、/career-selections | DAG、多路线、用户选择 |
| AI | /conversations、/ai-runs、/decisions | 流式状态、成本、引用、取消 |
| 记忆 | /memories、/memory-consents | 确认、用途、有效期、纠正、删除 |
| AI 行动 | /action-proposals/:id/approve | 审批、实际业务调用、去重 |
| 报告 | /reports、/reports/:id | 保存快照、截止点、生成版本 |
| 通知 | /notification-preferences、/notifications | 免打扰、延期、渠道、去重 |
| 桌宠 | /client-capabilities、/pet-state | 版本、最小权限、动画资源 |
| 更新 | /research-proposals、/releases、/update-approvals | 建议与正式版本分开、安装授权 |
| 后台反馈 | /feedback/:id/status、/feedback/:id/votes | 开发者角色、投票唯一性 |
| 社交 | /public-profiles、/rankings、/guilds、/channels | 公开投影、成员、治理 |
| 模拟 | /scenarios、/simulations | 假设版本、隔离模拟数据 |
| 恢复 | /imports/validate、/imports/commit | 验证报告、授权、重复与版本 |

## 4. 契约演进要求

### 最新系统接口实现与交付边界

以下接口代码已存在，均需登录，POST 遵循同源校验；2026-10-14 R006 已重启正式本地后端，加载全部新增接口：

| 方法与路径 | 用途 |
| --- | --- |
| GET /api/system/state | 画像、路线提议 ID、天赋、脱敏 AI 连接状态与对话 |
| POST /api/system/connection | R008 已移除，返回 404 |
| POST /api/system/interview/draft | 保存未完成问答 |
| POST /api/system/interview | 生成并保存 11 维初始评估 |
| POST /api/system/awaken | 一次性觉醒，重复调用返回已保存结果 |
| POST /api/system/route/approve | 按 proposalId 确认候选路线；过期确认拒绝 |
| POST /api/system/route/review | 根据 reason 与当前表现提出新路线，需宿主确认 |
| POST /api/system/route/reject | 拒绝候选路线，保留既有主线 |
| POST /api/system/quests | 今日发布去重，必须先确认主线 |
| POST /api/system/quests/adjust | 根据 reason 调整未完成任务，保留已完成 |
| POST /api/system/command | 对话及显式今日发布指令 |

奖励由服务端确定，模型不能任意发奖。路线每日限 3 次建议、任务每日最多 5 个版本；失败无伪造结果。详细请求校验以 server/app.ts 和 server/system/service.ts 为准，请求示例见下方 R006 补充。当前系统门控与旧手动创建 API 拒绝属于新规则，旧 API 说明需按此解释。

新增字段优先兼容，不能改已有字段含义；重大语义变化采用新版本。关键操作需要稳定请求标识和明确未知结果恢复。分页、错误代码、请求追踪 ID、OpenAPI 自动生成属于 M012/M013 工作，不假装当前已存在。

### R006 请求与错误码补充

在已登录同源会话中，POST /api/system/route/review 的 JSON 为 {"reason":"根据近期表现调整主线"}；从 GET /api/system/state 读取 profile.routeProposalId，再向 /api/system/route/approve 或 /api/system/route/reject 发送 {"proposalId":"返回的实际 ID"}。过期 ID 返回 409；重复批准当前已批准 ID 返回已有 goal id。候选存在时原 goal 保持 active，批准后旧 goal 设 paused，记录保留。

POST /api/system/quests 使用 {}；POST /api/system/quests/adjust 使用 {"reason":"今天时间减少"}；POST /api/system/command 使用 {"text":"系统，发布今日任务"}。请求需要 JSON Content-Type 与有效登录 Cookie。R006 未修改接口结构。

## R007 混合问卷与天赋成长契约

- 问卷与草稿新增 questionnaireVersion=2、choices（33 个稳定题 ID→0–4 选项序号）、written（11 个方向 key→经历文本）。提交需全部题目，每项经历 20–1500 字；草稿可不完整。旧 scales 保留兼容；v2 可不提交 scales，旧版仍校验 11 项。新版模型输入不使用该兼容量表评分，而使用完整题干、选项和回答。题库在 src/system/questionnaire.ts。
- POST /api/system/interview/reassess：完整新版问卷，需登录与同源；追加 assessment_revisions 和 observations（source=ai_followup_v2），重复相同问卷不重复保存；原始评估、回答、抽签与主线保留。草稿使用独立 interview_drafts。无连接或模型失败保存答案但不造分。
- POST /api/system/awaken：body={}，首次固定概率、一次持久化；profile.talent.rank 为 NONE/D/C/B/A/S，ruleVersion=2；旧品质字段兼容保留。
- POST /api/system/talent/challenge：body={}；返回当前/新建 TalentGrowth。重复开始返回已有 active 挑战；未首次觉醒返回 400，S 级返回 400。
- POST /api/system/talent/challenge/record：{"challengeId":"实际返回的 UUID","proof":"至少二十字的具体行动过程、结果与反思记录"}。按登录用户校验所属，外部挑战 404，字数/状态不合法 400；同用户同当地日同挑战重复返回现有进度。
- profile.talentGrowth：id、fromRank、targetRank、requiredSteps、completedSteps、status、recordedToday、nextAction。升阶只影响之后发布任务的奖励，不直接发 EXP。
- 抽签、时钟控制仅依赖注入；/__test/advance-day 只存在 tests/system_browser_server.ts 的模拟隔离服务，正式服务器没有该入口。

## R008 当前契约（2026-10-15）

GET /api/system/state 的 ai 仅含 configured:boolean，不向宿主返回供应商、地域、模型或凭证。POST /api/system/connection 已移除，返回 404。注册成功写入带昵称的系统欢迎消息。GET /api/health 新增 systemReady:boolean，表示服务端已加载模型配置，不保证上游实时可用。

凭证由服务端读取 Windows 当前用户加密文件，启动及两秒轮询加载；加载失败保留此前可用配置。宿主无需接入模型，故障提示系统维护/忙碌，保存问答仍可用。

API 和 Vite 静态回退之前拒绝 .data、artifacts、.git 目录和 .env 与 .env.* 文件，含编码和反斜杠路径；拒绝结果 404，异常/过度编码 400。此保护不代替生产反向代理配置。

## M012-01 技能成长模块（2026-10-15，优先于历史记录）

POST /api/skills/:key 及 dashboard.skills 结构不变；HTTP 保留认证与 LV10 封印。业务层也校验 0–5 整数（400）、用户存在性（401）、技能 key（404）及前置/后续关系（400）。重复保存同等级返回成功且不变更更新时间；不发放 EXP 或系统币。

## R010 页面职责与流式对话（2026-10-15，优先于历史记录）

新增 POST /api/system/command/stream，鉴权、同源/CSRF 及输入约束沿用普通 command；body {text:string}（trim 后 1–2000 字）。校验成功后 Content-Type: application/x-ndjson; charset=utf-8，每行独立 JSON：ready、delta（text 为增量）、ping、done、error（error 为脱敏提示）。HTTP 建流后失败用 error 事件，不能仅凭状态 200 判断成功，客户端必须读到 done。

断开连接取消上游请求；同用户同时对话拒绝第二次，不重复写用户消息。完整非空回复才保存 system 消息；用户消息在发起时保存，失败/停止后保留。旧 POST /api/system/command 返回 JSON 保持兼容。显式发布今日任务仍走已有发布用例，不由模型自动执行操作。

## M012-02 奖励兑换模块（2026-10-15，优先于历史记录）

现有 POST /api/rewards、POST /api/rewards/:id/redeem 和 dashboard 响应结构不变。HTTP 价格为整数 1–100000、名称 trim 后 1–160 字、requestKey 为 UUID；认证及 LV5/CSRF 沿用。领域层也校验名称价格及用户，拒绝空或超过 128 字的请求标识，内部兼容既有非 UUID 标识。相同用户和标识重试不重复扣款；跨商品复用返回 409。

## M012-03 任务生命周期模块（2026-10-15，优先于历史记录）

公开 /api/tasks/:id/complete、/undo、/archive 的请求与响应不变；认证/同源限制沿用。相同完成或撤销重试返回成功不重复写奖励；归档后完成返回 400、未知/越权任务返回 404。内部 createTask 加入业务输入校验；公开 POST /api/tasks 仍校验后拒绝手动创建（403），系统发布入口不变。

## M012-04 统一账本模块（2026-10-22，优先于历史记录）

不新增 HTTP 端点或任意金额写账本权限；tasks complete/undo、rewards redeem、dashboard 和 export 的请求/响应结构保持。旧认证、CSRF、功能等级门控、越权目标 404 及余额不足错误保持；内部账本来源冲突或原奖励流水缺失以 DomainError 409 拒绝。完成/撤销/兑换幂等规则沿用原契约。

任务撤销返回原流水金额，与定义后续变化无关；原流水只保留，冲正追加。dashboard 的 exp/coins、属性 practice 与 activity.exp 均从账本统一聚合，统计含义不变。

## M012-06 系统任务发布模块（2026-10-23，优先于历史记录）

POST /api/system/quests、/api/system/quests/adjust、/api/system/command 的请求/响应结构不变；认证、CSRF 和原有等级权限保持。普通发布重试返回当日任务，不重复写批次或成功消息。调整仍使用 {reason}，没有新增 requestKey；每次明确调整为新修订，每日最多 5 个总批次（含普通首发）。

同批重复或重复已完成标题返回既有 502 业务错误，但修复为写入前拒绝，不留成功消息/任务。模型生成期间活动主线发生变更返回 409「主线已变化，请重新生成任务」；关闭或非所属主线拒绝 404；超出当前预算或跨日仍拒绝。内部 expectedGoalId 仅用于服务端状态校验，不是新增客户端参数。返回错误不代表已经发布部分任务。

## M012-07 成就模块（2026-10-23，优先于历史记录）

GET /api/dashboard 的 achievements 结构仍为 key/name/description/target/progress/unlocked/unlockedAt；不足 LV3 仍返回 []，界面封印。字段进度表示当前未撤销有效完成，unlocked/首次时间表示永久荣誉，撤销后可出现 progress < target 且 unlocked=true，沿用历史语义。

POST /api/tasks/:id/complete、undo、archive 以及数据导出契约保持。完成重试不重复结算/解锁；解锁失败与任务/账本一起回滚。没有新增成就写接口或客户端荣誉/金额参数；成就刷新为内部端口，不额外发 EXP/系统币。历史未知荣誉仍可在导出追溯。

## M012-08 报表/聚合边界（2026-10-23，优先于历史记录）

M012-08 已实现，待人工验收；M012 整体仍开发中。仪表盘统计迁入只读报表模块，保持历史统计口径、HTTP 结构和 schema v1–v5，不新增指标或重算历史。

GET /api/dashboard 无新增或移除字段；createStore.dashboard 仍为兼容入口。reports 只提供内部 read，不新增 HTTP 写入或查询接口；认证、CSRF、各等级封印保留。

activity 为用户时区含今日最近 30 个当地日期，页面取末 1/7/30 日；count 是 local_date 当日未撤销完成次数，包含已归档任务，exp 来自该原日期账本净值。streak 从今日或昨日的有效行动起算且不限于该窗口。tasks 仅未归档 legacy 或 scheduled_date=今日；每日按今日发生状态，一次性沿用 once。goals total/done 只计算当前可见关联任务。attributes 的 score/previous/assessedAt 按 created_at DESC,rowid DESC 取相邻自评，未知 null；practice 是累计净练习。

列表结构/顺序与数据导出 version=1 保持，不启动历史补算，不增加分页、自然周/月、报告保存或 AI 解读。

## M012-09 目标生命周期边界（2026-10-23，优先于历史记录）

M012-09 已实现，待人工验收；M012 整体仍开发中。目标创建、完成与系统路线确认迁入独立模块，保留主线同意、幂等、旧目标状态和任务历史；无 schema 或 HTTP 结构变化。

POST /api/goals 继续解析旧输入后返回 403“主线由系统提出，等待宿主确认”，未开放手动创建。POST /api/goals/:id/finish 沿用认证/CSRF，目标不存在或非拥有者 404；重复完成成功，未删除历史或新增奖励。

系统路线确认请求/响应和 proposalId 语义保持：旧方案 409，已确认方案返回既有目标 ID；目标创建/旧目标暂停/方案与画像确认全部成功才提交。内部 createGoal 补充用户不存在 401、名称非空/最多 160 字、说明最多 2000 字、空日期或严格 YYYY-MM-DD 的真实日期校验 400；有效文字原样保留，不重写已有记录。dashboard、export version=1、数据库 v1–v5 不变。

## M012-10 能力自评写入边界与 GitHub 参考（2026-10-23，优先于历史记录）

M012-10 已实现，待人工验收；M012 整体仍开发中。注册/手动自评和首次/后续系统评估统一使用 observations 模块，保持来源、时间、历史及真实能力/游戏经验分离；HTTP、schema v1–v5 和导出格式不变。

POST /api/attributes 仍需要认证、同源/CSRF 和 LV3 growth 权限；只接受已知维度的 0–100 整数，非法值 400，低等级保留 403。空对象不新增；只追加提供维度，同值再次明确提交也保留新的历史记录。内部 store.assess 同样校验，未知有效请求身份 401、未知属性/非法新分数 400，不泄漏 SQLite 范围错误。

注册、首次评估、后续评估及 dashboard/export 的请求/响应字段不变。来源 self_report/ai_initial_v1/ai_followup_v2 和画像理由/版本 JSON 保留，未对浏览器开放任意 source。已存在的未知来源或旧小数记录继续原样读取和导出；校验只约束新写入，不回填/舍入旧数据。

## M012-11 个人数据导出与反馈边界（2026-10-23，优先于历史记录）

M012-11 已实现，待人工验收；M012 整体仍开发中。反馈写入和个人数据导出拆为独立模块，保持现有 HTTP、导出 version=1 和历史记录；新增反馈内部校验及导出一致性读取。

POST /api/feedback 的 body type/content、201 {ok:true} 与既有认证/CSRF 保持，不受等级封印。内部 store.feedback 也验证身份、suggestion/bug 和 trim 后 3–2000 字；非法身份 401、非法新输入 400。每次明确提交产生新记录，旧 API 无 requestKey，不承诺网络重试幂等；不外发、不开放状态管理。

GET /api/export 继续登录后下载 earth-online-export.json，JSON 的 format/version=1/exportedAt/user/tables 结构和固定 20 业务表保持；读取来自同一 SQLite 快照，更新在后续导出可见。exportedAt 是生成时间，不额外承诺数据库提交时间精度。用户仅 id/nickname/timezone/created_at，排除身份凭证/会话/所有者配置；业务文本和历史字段原样保留。未增加分页、导入或恢复接口。

## M012-12 身份与会话边界（2026-10-24，优先于历史记录）

M012-12 已实现，待人工验收；M012 整体仍开发中。单用户注册、密码验证、身份读取和会话创建/过期/撤销迁入 identity 模块，保持原 HTTP、凭证编码和 7 天会话规则，不新增改密、重置或恢复接口。

/api/auth/status、setup、login、logout 请求/响应和公开性保持。安全 User 仅 id/nickname/timezone/created_at；重复初始化 409、错误密码 401、初始化口令/跨站拒绝及原限流沿用。

Cookie earth_session 继续 HttpOnly、SameSite=Strict、Path=/、7 天，生产 Secure。服务端会话在 expires_at > 当前时间才有效，到期等于无效；logout 只撤销请求携带的会话，不清空业务记录或其他有效会话。

内部新注册补 1–24 字昵称（trim）、10–128 位密码和合法时区校验，未知用户 getUser/createSession 返回 401；已有账号的密码验证不新增最小长度要求。合法历史凭证只读验证、不重编码；损坏存储格式按认证失败处理。未新增改密/重置/恢复接口，不改正式密钥。

## M012/M013 收口契约（2026-10-24）

HTTP 注册按 identity/system/growth 路由分域，认证/CSRF/封印/流式/错误及旧接口保持；手动创建目标/任务继续 403。注册用户、自评、默认奖励、欢迎消息与会话现在同事务，任一失败不留下初始化账号，成功仍 201 + 原 Cookie。评估/复评的观察记录、画像/版本与完成提示同事务，缓存重试不重复发提示。

新增 GET /api/ready，无需登录：数据库当前版本可查询时 200 `{ "status":"ready", "schemaVersion":5 }`；不可用/需迁移时 503 `{ "status":"not_ready" }`。经过相同安全响应头和 Cache-Control:no-store，不输出账号/数据库路径，不执行写入或全库扫描。GET /api/health 保持原结构。

完整备份/检查/恢复仅本机 CLI，不增加网页备份下载/恢复/密码重设 API；无对应接口可调用。运维审计只记录固定类别、状态、耗时与时间。个人 `/api/export` 仍 version=1，排除密码/会话，不能代替完整恢复。使用与边界见 DEPLOYMENT.md 的 M013 章节。

## A004 授权长期记忆（2026-10-24）

以下路由全部要求现有登录会话；写请求沿用JSON/同源保护，LV1可用，不受成长等级封印。归属以服务端会话为准，不接受客户端user_id。响应Cache-Control:no-store，日志不记录正文、源消息、凭证或URL参数。

| 方法 | 路径 | 输入与行为 |
| --- | --- | --- |
| GET | /api/memories | 返回{items,suggestion}，suggestion为idle/pending/done/failed/limited（运行中提取状态，重启后idle）；items含来源/时间/敏感标记/用途/确认/有效期/revision |
| POST | /api/memories | {content,kind?,sensitive?,sourceMessageId?}；201，始终pending，默认创建起90天；源为本人的user消息，重复同源同内容返回原项 |
| GET | /api/memories/:id/source | 返回本人原始宿主消息content/created_at；手动项404 |
| POST | /api/memories/:id | {revision,action:'confirm',purposes:['dialogue','assessment','tasks']的非空子集,expiresAt?:ISO或null}；或action:'correct',content,sensitive?；或action:'disable' |
| POST | /api/memories/:id/delete | {revision}，移除当前行，保留原消息，返回{ok:true} |

错误：未登录401、跨站403、格式/用途/过期日期400、未知或非本人记忆404、旧revision或生成期间授权改变409、数量上限429。源消息不允许引用模型回复冒充用户陈述。纠正后重新确认，确认inference不会改变kind。

现有对话完成后后台从本条宿主消息提出最多3条候选，不扫描旧聊天，失败不影响完整回复；每UTC日最多3次提取，重启计数保留。正常对话、初始/后续评估、任务发布/调整和路线复盘只得到对应用途的未过期已确认项。模型返回后复核授权版本/有效期，变化则拒绝保存本次结果；流式已显示文本可能无法收回。

## A003 智能决策（2026-10-24）

现有会话认证、JSON/同源写请求和no-store保持，以下全部路由要求LV20。服务内部生成前/保存前复核等级，不改宿主等级。模型凭证继续只由所有者管理。

| 方法 | 路径 | 契约 |
| --- | --- | --- |
| GET | /api/decisions | {items,aiReady}；items最近100个问题的最新版本摘要（id/question/version/createdAt） |
| GET | /api/decisions/:id | {decisionId,versions}，本人案例全部版本倒序；未知/非本人404 |
| POST | /api/decisions/analyze | {question,options:[{id,title,description}],constraints,horizon,values,requestKey,decisionId?,baseVersion?}；修订时两可选字段必须同时有值 |

输入：question≤300字；2–5方案，id为option-1～5且唯一，title≤80字且不重复、description≤1000字；constraints≤1500、horizon≤120、values≤800，均非空（可明确填写未知）；requestKey为UUID，baseVersion正整数。未知字段拒绝。

成功返回{id,decisionId,version,requestKey,input,result,model,createdAt}。result为summary、assumptions、unknowns、每方案advantages/disadvantages/risks/longTermImpact、recommendation{optionId或null,conditions,reason,nextSteps}。每列表1–5条，逐条≤500字；方案ID须与输入恰好对应且排序一致，未知额外行动字段拒绝。未达到结构契约返回502，不保存残版；允许证据不足不推荐。

401未登录、403未达LV20/跨站、400无效请求、404未知案例、409生成重叠/旧版本/复用键冲突、429当前UTC日10个成功分析上限、503模型未连接、502上游失败或结果无效。相同请求成功重试不再请求模型、不增加版本；保存事务内再次检查版本、去重和次数。无AI执行/应用方案/发奖路由，不自动读聊天或记忆；当前本次用户输入会发送到既有模型。

## A005 扫描与明确批准（2026-10-24）

全部接口要求原会话和LV3，写请求JSON/同源保护、no-store保持；无测试时钟/解锁接口进入正式app。

| 方法 | 路径 | 契约 |
| --- | --- | --- |
| GET | /api/weaknesses | {items,aiReady}，最近50次摘要 |
| GET | /api/weaknesses/:id | 本人历史snapshot/result/feedback/proposals |
| POST | /api/weaknesses/scan | {days:7或30或90,useMemory:boolean,consent:true,requestKey:UUID} |
| POST | /api/weaknesses/prepare | {scanId,findingId:'finding-1'～'finding-5',revision:当前判断版本或初始0,requestKey:UUID}，返回具体pending候选 |
| POST | /api/weaknesses/:id/findings/:finding/reject | {revision}，记录拒绝，废止该观察未批准候选 |
| POST | /api/weaknesses/proposals/:id/approve | {revision}，批准保存的原候选；重复批准返回已批准状态，不重复发布 |
| POST | /api/weaknesses/proposals/:id/reject | {revision}，只拒绝未批候选，不改任务 |

scan输出含summary/limitations和最多5项findings{id,title,observation,refs,alternatives,suggestion}；refs必须引用本次快照证据，未知或重复finding ID拒绝，不保存残结果。数据可不足，允许没有观察。仅使用窗口内任务/有效完成/来源self_report记录，勾选时才使用当前另授权weakness用途的记忆；不读聊天/AI自评/其他用途记忆。快照使用用户时区和明确截止点；计划分钟非实际耗时，自评非测量，推断非事实。

候选1–5项、每项5–120分钟、方向/难度/总预算/不重复已完成行动由既有schema和publisher再次验证；只替换今日未完成系统任务，不改主线/已完成记录/奖励规则，不立即发奖。批准前目标日期/任务/主线/相关天赋变化或记忆授权过期/撤回，409拒绝并要求重新生成。用户必须看到具体任务/时长/理由后再批准，AI不直接执行。

每UTC日最多保存5次扫描和5个候选，失败不计次，不能当作累计费用预算。空窗口400；窗口预筛超过500任务/1000有效完成/500自评413且不截断分析；非法输入400、未知或非本人404、旧版本/重叠/过时409、额度429、模型未连接503或上游/结构异常502。相同请求键和范围重试复用原结果，跨范围复用键409；模型失败不影响任务或原记录。

## A001 费用统计只读接口（2026-10-24，最新）

GET /api/ai/usage：沿用会话认证，未登录401，不受等级限制。provider未启用记录返回{available:false}；读取故障503固定中文提示，无内部路径/SQL。成功返回available/monthKey/timezone=UTC/month/total/monthlyReminderCny/reminderReached/degraded/firstRecordedAt；month与total含calls/estimatedCny/priced/unknown/failed/pending/inputTokens/outputTokens。monthlyReminderCny可null；reminderReached只提醒，不能触发阻断。

费用按请求开始的UTC月份归属，金额为已知项之和，未知不等于0费用；pending也计unknown。接口不返回逐次模型名/地域、提示词、回复、个人内容、凭证或本机路径；不触发外部模型/业务写入。网页没有修改模型配置的API。provider契约增加可选usageSummary，旧mock明确available=false；所有真实json/chat/chatStream复用统一计量。

## 第二阶段A002/A006/A007接口（2026-10-24，最新）

全部沿用会话认证与同源JSON写保护，输入严格schema、未知/非本人对象拒绝；页面隐藏不能代替权限判断。未登录401，跨站403，非法输入400，未知对象404，版本/状态/范围/过时冲突409，额度429，未配置503，模型/结构/未知证据502。异常不返回凭证或上游正文。

### A002对话

- GET /api/conversations：preferences={generation,personality,revision}，archives最近100组、archiveNext；beforeGeneration可继续加载更早归档。
- GET /api/conversations/history?generation=N&before=cursor：本人指定代的消息items（最多100、时间正序）、nextCursor，继续加载不截断旧历史；旧未标注消息source/personality=legacy，显示旧记录。
- POST /api/conversations/personality：{revision,personality:companion|rational|coach}，旧revision409；仅改表达，不扩大权限。新消息增加source、personality、personality_version=1投影，原system_messages内容保留。
- POST /api/conversations/archive：{revision,requestKey:UUID}，同键/原revision重试复用原结果，跨范围复用键409。事务写归档并递增当前generation/revision，不删除消息/记忆；GET /api/system/state.messages仍最近40条当前代。语气/归档变化使在途回复与自动候选失效，已发送片段无法撤回。

### A006报告

- GET /api/growth-reports：最近100份{id,days,created_at}；GET /api/growth-reports/:id：本人原snapshot/result/id/requestKey/createdAt。
- POST /api/growth-reports：{days:1|7|30,consent:true,requestKey:UUID}，LV3。使用本次窗口任务/有效完成/账本净值/自评，不读聊天或记忆。snapshot含start/end/timezone/cutoff/ruleVersion=1/facts/evidence；result严格summary/observations[{text,refs}]/nextSteps/limitations，未知refs拒绝。
- 每UTC日最多成功保存5份，缓存重试先返回，失败不计数、超限不再调用模型。空窗口400，预筛上限500任务/1000有效完成/500自评/2000账本，超量413拒绝，不能悄悄截断。并发同用户生成409；保存失败不留半份报告，旧报告不自动重算，单份JSON下载由前端使用已保存对象生成。

### A007工具授权

- GET /api/ai/tools：固定catalog和本人最近100次申请items；GET /api/ai/tools/:id：{request,events}，无通用动态执行入口。
- POST /api/ai/tools/plan：{requestKey:UUID,intent:1–1000字,call:{tool,args}}。growth_summary仅args={days:1|7|30}；weakness_candidate仅args={scanId:UUID,findingId:finding-1…5,revision:当前反馈版本}。模型只收到本次intent和选定call，不能扩展工具或参数，输出{tool,args,reason}严格校验后保存pending，尚未执行。
- POST /api/ai/tools/:id/approve：仅{revision:正整数}，客户端不能夹带执行参数。一次批准运行存储的原call；重复成功批准返回原结果，不重复执行；并发running409。成长查询本地只读返回冻结窗口，不发送业务明细给模型；弱点工具复用原prepare，保存具体pending候选，不发布。
- POST /api/ai/tools/:id/decide：{revision,action:reject|revoke}。拒绝限pending，撤回pending/running，已执行结果不自动回滚。pending/running超过10分钟或运行实例不同（重启/独立恢复）投影expired并拒绝执行；旧结果/审计可读。
- request记录tool/args/reason/context/status/revision/expiresAt/result/创建更新时间；状态pending/running/succeeded/rejected/revoked/failed，expired为有效性投影。events记录proposed/approved/succeeded/rejected/revoked/failed类别与时间，不存凭证。候选保存和工具result/succeeded审计同事务；撤回/到期/日期/当前任务/主线/现实限制/所用记忆变化后不写迟到候选或反馈。候选发布继续使用原 /api/weaknesses/proposals/:id/approve。

## G006 Dashboard 扩展

GET /api/dashboard 的 stats 保留 streak，新增 longestStreak:number 与 lastActionDate:string|null。achievements 每项新增 kind:"count"|"streak"，总定义为原4项加 streak_7/streak_30；progress 为当前有效进度（上限 target），unlocked/unlockedAt 为永久荣誉，两者可以出现已解锁而当前为0。仍沿用 LV3 对 achievements 列表封印，未解锁返回 []。任务 complete/undo 请求与鉴权、同源、事务、幂等契约不变，无手工解锁或新发奖接口。/__test__/skip-days 仅存在于 tests/streak_browser_server.ts 的隔离预览，不接入正式 app。

## G005 技能配置接口

- POST /api/skills/tree/configuration：{revision,requestKey,nodes:[{key,name,description,prerequisites}]}，revision为打开编辑时的当前版本；成功返回{revision}。校验400，旧版本或冲突请求409。requestKey为UUID；已保存请求原样重放返回原版本，不覆盖新版。无内容变更不新增版本。
- GET /api/skills/tree/history：本人配置快照数组，按revision降序，每项{revision,createdAt,nodes}；v0原始模板不占历史记录，未编辑时[]。无删除/回滚接口。
- GET /api/dashboard：新增skillTreeRevision；skills从本人最新定义和原skill_progress组合，并以前置拓扑顺序展示。原0–5自评POST /api/skills/:key不变，标识tree也可正常自评，不与配置保存冲突。
- 所有/skills接口保持认证、LV10封印与同源写入保护。配置不接受level、EXP或币字段；拒绝缺失原节点、未知/重复/自依赖前置和循环。新节点key小写字母开头、最多48字符；名称1–60、说明0–500、每节点最多10前置、全图最多100节点。

## G005-02 职业接口

- GET /api/careers：{revision,activeKeys,notice,skills,routes}，routes每项包含definition、active、metCount与带skillName/actualLevel/met的学习要求；skills只供明确关联选择，无聊天/记忆/模型内容。v0未保存时内置四模板、不写数据库。
- POST /api/careers：{revision,requestKey,activeKeys,routes}，routes为完整CareerDefinition数组；关注0–3项，路线最多20条含4模板。已有路线key/origin保留，模板只能改requirements.skillKey，自定义可编辑说明/条件/建议和1–8项学习要求；要求目标level1–5，skillKey可null表示未关联，否则须本人技能存在。文字和数量由严格schema校验，拒绝未知奖励字段。
- 成功返回{revision}，配置未变化不增加版本；UUID requestKey相同内容重放幂等，异内容重用/旧revision返回409。错误400/401/403保持现有语义。原请求重放即使后来版本变化也不覆盖新版。
- GET /api/careers/history：按revision降序只读返回{revision,createdAt,routes,activeKeys}；没有删除/回滚或发奖/任务接口。所有/careers接口认证和LV10封印，写入同源JSON保护。Dashboard.features新增careers，requiredLevel=10。

## G005-03 隐藏探索接口

- GET /api/hidden-careers：{revision,bindings,rejectedKeys,activeKey,notice,skills,items}；items包含key/name/description/ruleVersion、requirements当前显式技能/等级/目标/met、eligible、discovery首次证据、rejected/active。三个方向始终可见，查询只读。
- POST /api/hidden-careers/check：{revision,requestKey}，同事务按当前技能检查全部方向、只追加首次达标证据，返回{revision,discoveredKeys}。每次新请求检查增加一条审计；重放同一UUID返回原结果；不自动选择/恢复已拒绝方向。严格schema拒绝evidence/资格/奖励等客户端伪造字段。
- POST /api/hidden-careers/preferences：{revision,requestKey,bindings,rejectedKeys,activeKey}，bindings必须含三个方向全部槽位，每值是本人skill key或null。阈值只在服务规则中；拒绝/恢复必须已发现，新激活/切换必须已发现/未拒绝/当前eligible。拒绝当前方向同事务清空activeKey，取消/停止可设null；已选方向条件回落仅展示变化，不自动删除用户选择。
- GET /api/hidden-careers/history：{versions,discoveries}，只读检查/偏好审计与全部首次证据，无删除/回滚/任务发布/发奖入口。
- 全部接口认证及职业LV10封印；写操作同源JSON。旧revision/异内容重用请求409，输入/条件错误400，未知身份401，等级/跨站403。所有身份/事务使用原store端口，普通职业关注与技能不被修改。
