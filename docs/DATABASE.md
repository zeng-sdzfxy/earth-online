# 数据库设计、约束与迁移

## P012 人生章节与结算 / schema v28

v28 追加 `life_chapters`。每行归属账号与目标，包含创建请求键、顺序、宿主任务、章名及可空的完成记录、完成修订和冻结报告 JSON。账号、请求和顺序组合唯一，目标内顺序唯一，完成记录只能归入一章。结算在读到当前有效账本记录后事务写入，既有任务和账本由原流程维护。

个人导出纳入新表。加密备份兼容 v5–v28，v28 验证包含新表。问卷 v3 沿用现有版本化答案 JSON。

## P009 工作台与个人主页（2026-11-15）

P009待接入schema27：仅追加user_profiles(user_id PK/FK users,bio TEXT,avatar TEXT nullable标准化WebP base64,revision INTEGER>0)。初始不回填；昵称仍由identity拥有的users字段保存，资料与昵称同事务。头像随数据库加密备份/独立恢复，JSON导出纳入user_profiles，账号重置沿原所有者表事务清理。v26→v27隔离验证旧表保全通过；本人已明确授权后正式迁移完成，79张旧业务表摘要核对一致。

详见 [P009实现与验收](P009_WORKSPACE_PROFILE.md)。

## F064 个人支出 / schema v26

迁移 v26 仅追加 `expense_records`，不改写既有表、游戏账本或能力评分。字段包含 `id`、`user_id`、`request_key`、`amount_fen`、`description`、`local_date`、可空 `category_key`、`category_source`（rule/manual/unclassified）、`revision` 和创建/更新时间。`amount_fen` 为正整数；类别受固定 key 检查约束；`(user_id,request_key)` 唯一，记录通过 `user_id` 外键归属用户，并按 `(user_id,local_date)` 建索引。

个人 JSON 导出 allowlist 增加 `expense_records`；完整加密备份/恢复支持 v26 并要求该版本包含新表。账号重置沿用按 `user_id` 和外键拓扑发现待删用户数据，新测试确认记账记录随重置一并清除。金额和分类汇总都使用整数分，日期是账号本地日历日期；不通过账本或 `observations` 保存。

正式 v25→v26 接入（2026-11-09）：启动前 SQLite backup 校验通过；迁移后旧 78 张表的行数与排序 SHA256 全部一致，`expense_records` 0 行，`schema_versions` 原 25 条历史保留并追加 v26，integrity `ok`、外键 0。记录：`artifacts/f064/formal-before-db.json`、`formal-after-db.json` 和 `formal-migration-server.log`。未向正式用户写入测试支出。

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

目前自动验证：401项业务测试（以最终日志为准）、构建含tsc、Prettier；8组隔离浏览器流程与5项本机备份恢复检查，手机390px最终截图已复核，无横向溢出、pageErrors与意外控制台错误为空。证据 artifacts/personal-release/{business-final,build,format-final,browser-final}.log、browser/result.json、maintenance-test.json。测试夹具首次UUID格式错误已修正后复验，不代表产品故障。

开发交付、正式接入、人工验收分开：正式当前仍P001/schema22，本次v23已获用户授权，下一步先备份验证再接入；本节不提前声称已迁移。设计/验收见[个人日程](PERSONAL_RELEASE.md)，本机启动/停止/备份/新目录恢复见[使用手册](LOCAL_USE.md)。仅本机长期使用，完成范围后暂停，不继续职业/研究/模拟器/插件/多人，不push/公开部署，不改凭证/CI，不删除历史。


## P001 正式整合（2026-11-04，待人工验收）

本节覆盖下方历史运行状态。用户明确授权本次自动备份、验证后的正式 v19→v22 迁移、重启并保留运行；已执行成功。正式统一入口 http://127.0.0.1:3000/#system ，使用原账号密码。随机事件 /#random-events、日历事实报告 /#reports、BUG工单及附件 /#feedback 已接入同一正式服务，原功能仍待本人验收。

迁移前停止并核实原3000的v19源码快照进程，SQLite online backup 后先检查备份完整性/外键及逐表逐行摘要，再由根启动器另存迁移备份并升级。迁移前后原业务表（包括账号密码hash、主线、任务、历史、会话）逐行排序 SHA256 全部一致，账本总额一致；完整性ok、外键0、新增8表0行。未正式登录或造测试资料；正常调度保持。证据 artifacts/personal-release/v22-integration.json，详细备份路径保存在该记录和 .data 中，不纳入Git。

本轮最终目标限定为本机长期使用、个人日程及独立支线；不自动追加研究/职业/模拟器/插件/多人或外网部署。补录规则已经本人确认：今天及过去7天、同任务行动日唯一、零EXP/币、撤销留痕。下一阶段开发中，不能当成已正式接入。v22之后的专用日程迁移另行确认，不视为任意未来授权。


## G009-01 schema22（2026-11-04，隔离交付）

追加bug_tickets（本人单）、bug_ticket_versions（正文/状态/原因/确认/schema与时刻，ticket+version主键）、bug_ticket_attachments（名称/类型/字节数/SHA256/base64原字节）、bug_ticket_operations（本人/UUID唯一、请求hash与原结果）。版本/附件/操作通过ticket_id+user_id复合外键绑定本人；旧反馈和其他表无改列。

创建全部附件/版本/审计同事务；修订/状态按当前revision检查、旧版不可修改。操作只保存请求指纹而非重复日志/附件正文；正文确认与媒体确认进入对应版本，状态版consent=null，不新增正文/媒体授权。附件不落静态目录/任意路径，认证下载校验原字节；PNG或文本原数据保留，不自动去除元数据或历史。

JSON仍version1，业务allowlist64表含附件base64；加密恢复支持v5–v22，原密码与原文件字节保留，现有64MiB限制不变。v21隔离升级/重启/完整导出恢复已验证。正式仍v19，未授权或执行后续迁移；精确运行恢复入口见[G009-01](G009_BUG_TICKETS.md#运行与人工验收)。


## G008-01 schema21（2026-11-04，隔离交付）

仅追加calendar_reports：id主键、user_id外键、request_key、request_json、snapshot_json、created_at，UNIQUE(user_id,request_key)。一份记录冻结窗口/时区/截止、calendar_facts_v1、事实指纹、日分布、任务/完成/账本/主属性及绑定定义原值；无编辑/删除接口。旧表无改列，JSON仍version1，业务allowlist增至60表；完整加密恢复校验支持v5–v21，原密码保留。v20→21隔离升级/重启/导出恢复通过，现有64MiB加密备份限制保持。

保存要求同意、UUID、窗口与预览指纹，事务内重捕获事实核对；已保存同UUID/同正文重放原报告，不同正文409。100份保存上限、每次2000条依据先检查再过滤，不能静默截断。保存截止点为实际核验时刻，后续撤销不重写历史。未知精确时刻但原当地日明确的旧完成/账本/排期按原日期计入，原时刻不补造；观察按有效保存时刻归窗，未知不填零。

正式仍schema19，由7b04014 v19源码快照运行；本轮未迁移正式v20/v21。切勿直接用当前根启动器自动升级正式库；运行方式见[说明](G008_CALENDAR_REPORTS.md#运行与人工验收)。


## G004-02 当前结构与正式运行边界（2026-11-04）

代码schema20，独立新增random_event_settings（配置）、random_event_records（本人当地日唯一、冻结随机结果/目录/时间/间隔、决定与唯一任务关联）、random_event_operations（revision、UUID、原请求/结果/时间）。不改旧表列，JSON仍version1、59业务表；加密恢复校验v5–v20，恢复到新目录/原密码，不自动切换正式库。v19→20隔离升级和完整恢复已验证。

正式仅执行本轮授权v18→19，原before-v19备份保留；未授权v20迁移。正式v19快照7b04014运行入口及准确恢复命令见[G004-02运行说明](G004_RANDOM_EVENTS.md#人工验收与恢复)，不要直接用当前v20根启动器重启正式库。3171为新UUID合成隔离预览/模拟日期，runtime在artifacts/random-events/runtime.json，重新核对PID/端口后操作，不复制到正式。正式前端Vite过期缓存504已经v19快照重启修复，ready19与只读登录页通过。未来本地正式升级须明确v20授权，非公开部署。


## G004-01 正式升级已授权并完成（2026-11-04）

用户本轮明确授权自动备份后v18→v19及重启保留正式服务。原启动器生成`.data/earth-online.sqlite.before-v19-1793759420692.sqlite`；ready19、initialized=true、health正常，完整性ok/外键0，新隐藏任务三表0行；旧业务表计数/账本总额与备份一致。未正式登录/造业务测试资料；仅计数/总额核对，无逐行或整库hash比较。正常调度继续运行。正式入口http://127.0.0.1:3000/#hidden-tasks，原账号密码；证据artifacts/hidden-tasks/formal-upgrade-authorized.json和formal-start-authorized.log。G004-01仍待人工验收。下方“正式仍18/待授权”为历史，以本节为准。

用户同时要求继续下一项，本轮进入G004-02随机事件（开发中），见[G004-02设计](G004_RANDOM_EVENTS.md)，不代签旧功能或扩大未来迁移授权。


## schema v19：可追溯隐藏任务（2026-11-04）

只追加三表，旧DDL/旧表列不改：hidden_task_settings（user_id主键、config_json非空、authorization_revision>=0、updated_at）；hidden_task_records（id主键、user_id外键、rule_key/version>0/authorization_revision>0、pending/accepted/rejected、rule_json/evidence_json非空、task_id唯一并引用tasks、created_at/decided_at/reason，UNIQUE本人/规则/版本）；hidden_task_operations（本人/revision主键、本人唯一request_key、规范request_json/result_json和时间）。源证据冻结在JSON，不回填或猜测旧完成历史。

GET用SAVEPOINT一致读取；POST在现有事务内核对revision/UUID、权限和证据，候选/任务/审计一起回滚。关闭/范围改变让待选授权失效；主动检查仅重新授权原证据仍在窗口且完成revision有效的待选。拒绝不重置。任务使用稳定id/type=side/origin=event/当天/5分钟和现有固定账本；重排仅更新同任务scheduled_date，不复制任务、不额外发奖。已接受任务不因关闭或来源后来变化而被自动取消。

JSON仍version1、56业务表，账号清理自动识别新表依赖；加密恢复支持v5–v19，隔离v18升级/全表导出/重启/原密码恢复通过。正式仍v18、1账号、新三表0，完整性ok/外键0，仅只读盘点，无正式迁移、测试写入、整库hash或原表逐行比较。正式升级需另行授权，再使用原启动器自动before-v19一致性备份；不得直接启动新版正式服务触发未经授权的迁移。证据artifacts/hidden-tasks/formal-readonly.json。

## G003-01 职业建议JSON版本扩展（2026-11-04）

schema保持v18，无迁移或旧数据回填。既有career_versions.state_json在{routes,activeKeys}之外可含recommendation（单份当前报告）及recommendationOperation（generate/decide与规范输入hash）；旧行缺字段即无建议。报告含方法/来源/限制/生成时间/输入/路线与可选已关联技能快照、候选决定原因/时间。每次生成/决定追加一行、共享revision/UUID唯一键；旧报告和每次决定可按对应版本复查，不在当前行堆积完整报告数组。

普通职业保存保留最新recommendation，不复制recommendationOperation，历史索引只识别生成/决定事件；原配置重放只比对路线/关注投影并拒绝建议操作标识，防止跨操作同键重放。读取以SAVEPOINT一致快照，不抢写锁；生成/决定在既有事务锁内核对revision、源资料和数量边界。新建议不改activeKeys/旧业务表。50报告/300建议操作上限，清除历史非本轮范围。

JSON仍version1、53业务表，加密备份/恢复仍v5–v18，不改变旧表列或备份协议。隔离原密码/全部业务表与新报告决定重启恢复通过；正式只加载代码，启动前后计数/账本总额一致，未作逐行或整库hash比较、未造正式报告。证据artifacts/career-recommendations/formal-runtime.json。

## G002-02 正式启动与迁移授权补充（2026-11-03）

用户明确允许以后启动本项目正式本地服务，并授权本次v17→v18迁移；此前自动审批拒绝已由本次明确授权解决，不再属于当前阻塞。长期授权仅指正式本地服务启动，不等于公开部署或任意未来迁移授权。

原启动器已自动生成`.data/earth-online.sqlite.before-v18-1793704561483.sqlite`并成功升级v18。正式入口 http://127.0.0.1:3000/#interests ，使用原账号密码；服务保持运行。ready18、initialized=true、health正常，integrity=ok/外键异常0，新兴趣三表0行；原表计数和EXP/币/练习总额与v17备份一致。此为计数/总额核对，未作原表逐行或整库hash比较，未正式登录或填写兴趣测试数据。正常日任务/月度研究定时器按既有设置继续运行。

首次验证脚本请求受保护的`/api/session`得到401，随即停止服务；迁移已经成功，修正为`/api/auth/status`后只重启、不重复迁移，1.656秒内完成启动核验。只读正式登录页浏览器验证通过，pageErrors/failedResponses为空。证据artifacts/interests/{formal-upgrade-authorized.json,formal-start-authorized.log,formal-restart-authorized.log,formal-ui-authorized.json}。下方“正式仍17/需另授”的内容为授权前历史，本节优先。隔离3167仍可操作，G002-02仍待人工验收；本轮只完成运行收尾，不继续开发其他功能。

## schema v18：私有兴趣探索（2026-11-03）

追加三表，不改旧表列：interests_assessments（id主键、user_id外键、catalog_version=1、status=draft/confirmed/superseded/withdrawn、version>0、created_at/updated_at、id/user唯一）；本人confirmed部分唯一索引。interests_versions（assessment_id/version主键、本人复合外键、非空answers_json/result_json、created_at）。interests_operations（本人/revision主键、本人唯一request_key、非空request_hash、assessment_id复合外键、kind/time）。result_json冻结{analysis,catalog}，规则结果含generatedAt，不在读取时重新生成。

保存、替换当前、追加版本、操作审计同事务；revision从本人操作序列读取，读取使用一致快照。清空只追加空输入版本；撤回保留历史，不恢复旧当前。上限每人100份/每份100版本，无历史删除。JSON version仍1、53业务表，账号清理表清单自动覆盖；加密恢复支持v5–v18，隔离原密码/所有表与历史恢复通过。

正式库仅只读核对为v17、1账号、无兴趣表。自动审批拒绝本次正式启动/升级，被拒命令未执行；不要把代码迁移或隔离验证说成正式已升级。后续正式迁移须单独授权，再走原启动器自动一致性备份。未做正式逐行/整库哈希比较或测试写入。

## schema v17：私有性格情境问卷（2026-11-03）

仅追加personality_assessments（id、本人、questionnaire_version=1、status、当前问卷version、建立/更新时间，id/user唯一）、personality_versions（assessment_id/version主键、本人复合外键、answers_json/result_json可空、保存时间）、personality_operations（本人/revision主键、本人唯一request_key、request_hash可空、assessment_id复合外键、kind/time）。当前confirmed本人部分唯一索引。版本result_json冻结{analysis,questionnaire}，原题/方法版本随答案保存；不修改旧画像、能力、任务、账本等表。

确认/撤回只更新本模块状态；修改追加问卷版。明确删除在事务内清空所选全部版本JSON及此前操作指纹，状态deleted保留最少审计；旧保存不可重放复活。此为应用层清除，未承诺WAL/磁盘或旧备份安全擦除。JSON导出仍version=1，共50业务表；账号隔离清理与加密恢复纳入新表，支持v5–v17，原密码/所有剩余版本和删除标记恢复通过。

正式原启动器自动before-v17备份后v16→v17，新三表0行、ready17、integrity ok/外键0，20类关键计数及经济总值与升级前/备份一致，无hash/逐行比对或正式问卷/删除测试。就绪后停止，避免定时发布。证据artifacts/personality/formal-upgrade.json，详见 [G002-01](G002_PERSONALITY.md)。

## schema v16：主属性定义与新观察关联（2026-11-03）

仅追加attribute_definition_versions（本人/attribute_key/version复合主键、definition_json、created_at）、attribute_definition_operations（本人/revision主键、本人唯一request_key、request_json、created_at）、observation_definition_links（observation_id主键/观察外键、本人/attribute_key/definition_version复合定义外键）。所有新自评与绑定同事务；原observations仍唯一分数存储，不添加用户属性列、不改原表数值或source。

迁移为既有本人种入11个当前定义v1，不给旧观察回填外键；种子时间是配置时间。注册在原同一事务内先创建定义再保存自评。内置语义协议不可改写；自定义unit分、parent空、0–100整数，方法变化按修订链派生新阶段，元信息/启停不切换阶段。定义只追加，无删除。

JSON导出仍version=1，新增三表共47业务表；账号隔离清理自动依外键覆盖，备份恢复校验支持v5–v16。测试v15升级、重启、完整导出/加密新目录恢复原密码通过；正式原启动器before-v16备份后升级，11种子/0绑定、ready16、完整性ok/外键0。关键历史计数与余额/备份一致，无整库hash/逐行比较或正式业务测试写入。证据artifacts/attribute-definitions/formal-upgrade.json，详见 [G001-03](G001_ATTRIBUTE_DEFINITIONS.md)。

## G001-02：保持schema v15（2026-11-02）

本轮仅只读投影，无迁移、新表、回填、删除或旧记录重写。observations保留id/user_id/attribute/score/source/created_at；system_profiles初评JSON和assessment_revisions原档案分开读取，不猜测外键。created_at为保存时间，独立观察时间未保存；初评updated_at不是可靠评估时间。source为入口版本，不证明逐次模型/量表一致。未知/缺失不补0，历史小数/来源原样保留。

个人JSON仍version=1、44业务表，加密备份仍支持v5–v15；原迁移、完整导出、备份恢复测试随本轮287项全量通过。本轮正式库仅readOnly盘点（11项各1条AI初评，1档案，无手动/复评），无整库哈希或正式业务测试/升级操作。详见 [G001-02](G001_ATTRIBUTE_HISTORY.md)。

## schema v15：身体/专业子维度（2026-11-02）

仅新增metric_definition_versions（本人/metric_key UUID/version复合主键、definition_json、保存时间/操作修订）、metric_entry_versions（本人/entry_id UUID/revision复合主键、metric_key/definition_version复合外键、观察日期/value REAL可空/note/source=manual/保存时间/操作修订）及metric_operations（本人/revision主键、本人唯一request_key、request_json、created_at）。原表不改列、不重写记录。

原始值有限±1e9，且满足该定义范围；NULL明确未知、0保留，禁止未来日期。定义追加版本，记录纠正追加revision；单位/方法/父级/范围变化保留旧数据并分开比较。停用不删除、禁止新记录但可纠正历史。三表同事务回滚，按user_id纳入原隔离账号清理与JSON导出；导出version=1共44张业务表，加密备份校验支持v5–v15，新目录恢复保留原密码及所有版本。正式原启动器先自动备份再v14→v15，新三表0行；无正式写测试/哈希比对。详见 [G001-01](G001_SUBDIMENSIONS.md)。

## schema v14：定期公开研究（2026-11-02）

仅追加四表，不改原表列：research_schedule_versions保存user_id/revision主键、本人唯一request_key、config_json和created_at；配置默认暂停无需初始写。research_runs保存id、user_id、请求/设置revision、manual/scheduled、当地年月、running/success/failed/cancelled、起止/120秒租约时间、new_count和脱敏error；本人running唯一索引、本人请求唯一。research_release_records以本人/source_key/release_id主键及本人/source_key/tag唯一，保留发布/收录时间、research_id/suggestion_id与复合外键run_id/user_id。research_notifications保留id、本人、releases/failure、唯一dedupe_key、message、created_at/read_at；已读COALESCE幂等。

入档/建议/游标/成功运行/通知同一事务，设置改变不覆盖旧版本或既有建议决定；失败/取消保留运行，不留半批资料。JSON导出仍version=1，新增四表共41张业务表；加密备份校验支持v5–v14，独立新目录恢复原密码、暂停设置/运行/通知已读与档案。原启动器v13→v14先自动备份，正式四表0行未启用研究。按用户要求无正式整库哈希/原表比对；迁移恢复依据为52项定向业务验证。详见 [G007-02](G007_MONTHLY_RESEARCH.md)。

## schema v13：手动研究快照（2026-11-02）

只新增research_versions，不修改原表列或历史。字段：user_id（users外键）、revision（正整数，与user_id组成主键）、request_key（本人唯一UUID）、request_json（校验后的操作/原revision）、state_json（当时全部records/suggestions）、summary_json（标题/类型与决定原因）、created_at（UTC时间）。旧版本不可变，客户端只传内容/决定，不能写审计时间或开发/安装状态。每次有效新UUID都追加修订，同UUID同内容重放；失败/冲突不追加。档案研究日期与保存时间分别保留。

records保存id/topic/date/sources/analysis/scope/limitations；每个source含title/url/claim/verification/basis。suggestions保存id/researchId/title/proposal/value/cost/risk/decision/reason/development/installation。最后两项固定unplanned/not_installed。建议修订会重置待评估，旧决定在快照历史保留；没有删除接口。JSON导出version=1新增此表（共37张业务导出表），敏感用户字段与会话仍排除。加密备份验证支持v5–v13，恢复到新目录保留原密码及所有修订。正式启动器先自动备份v12再升级，结果见TEST_REPORT/G007。较大规模快照/无分页限制见 [G007](G007_RESEARCH.md)。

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

用户已明确取消当前桌宠，Windows/网页角色、语音、专属聊天/任务连接、试听及Electron依赖均移除；旧接口关闭。正式账号、历史聊天/记忆、已生成任务和奖励保留，schema仍v9。历史pet-user/pet-ai来源标识、已有event/rescheduled任务及既得奖励继续读取/导出，既有来源隔离保持；没有新增桌宠消息写入入口。唯一后续重开发依据见[桌宠停用记录](PET_RETIREMENT.md)。以下涉及原桌宠的混合重构内容仅为历史，不代表当前可用或仍待验收。

验证：保留业务229/229通过；最终类型/构建/格式通过，原Three.js体积提示保持。独立3150浏览器11项流程通过，页面/控制台错误0，覆盖无悬浮桌宠、旧入口410、扫描/属性/归档/手机布局/设置及隔离账号重置。证据artifacts/pet-retirement/{tests.log,build-final.log,format.log,browser-final.log}；文档13项/63需求检查通过。

## UI001–UI007 数据兼容（2026-10-26）

schema保持v9，无迁移、新表或原字段删除，导出version=1保持。九项面板只在前端映射11项初始评估，语言原分/依据保留，情绪与韧性等权展示，不写回observations/AI评估或账本。

- `tasks.origin`新增来源值`event`（每日可选探索）、`rescheduled`（保留原奖励的改期实例）；原列无枚举CHECK，可兼容追加。查询仍按非legacy的scheduled_date展示；system/event/rescheduled完成均要求账号当地今天匹配。普通批次调整只替换system未完成任务，event/rescheduled及已完成记录保留；发布预算扣除完成时长与独立预留未完成时长。
- 随机事件ID由user_id/当地日/规则版本1确定，初次提案存archived=1，rationale保存可读“待接受/已接受/已拒绝”；接受才取消归档，拒绝保留以阻止刷新重抽。奖励快照15EXP/5币，完成仍唯一流水；不向客户端授予任意发币权。
- 改期在同事务中归档原无完成历史的系统实例、新建rescheduled实例；保留标题/关联目标/难度/属性/EXP/币/时长，rationale记录旧日期和理由。未来日期仅显示排期，无法提前完成。失败不留下部分归档或新实例；旧实例已归档后重复请求拒绝。
- 归档删除按拥有者/generation删除system_messages与conversation_message_meta；conversation_archives保留只含删除墓碑的result_json及操作标识，列表/历史排除墓碑，旧归档重放410。memory_items保留内容/用途/期限，source_message_id置空并提升revision，界面提示来源不可用；全局对话revision提升，使旧在途回复/候选失效。
- 账号重新觉醒复用resetHost拓扑排序按user_id清关联业务表、最后删users，全事务校验外键；会话一并清除。60秒确认nonce仅内存哈希/会话绑定，未写数据库或日志；密码不存新文件。独立owner-model.dpapi、model-settings及运维model-usage.sqlite不属于个人账号清除范围。
- 原生偏好新增alwaysOnTop布尔值，旧文件默认true，与位置/大小及业务库隔离。候选批准/归档删除回放为有界进程缓存，不能当持久跨重启队列。

正式服务已重启加载，健康只读返回schema9；未在正式账号执行测试删除、重置、随机事件或任务写入。完整验证见TEST_REPORT顶部。

## 1. 持久化与基本类型

默认 `.data/earth-online.sqlite`，可通过 DATABASE_PATH 指定。SQLite 外键开启、WAL 日志、busy timeout 5000ms。运行目录被 Git 忽略。内存数据库仅用于自动测试。

ID 为 UUID 文本；时间点 ISO UTC 文本；日历日期 YYYY-MM-DD；EXP、币、练习经验整数；未知能力无 observations 记录，API 返回 null。首版所有个人表具有 user_id 外键。

## 2. 当前表字典

### users

`id` 主键；`singleton` 默认 1、唯一且 CHECK=1，确保单用户；`nickname` 文本；`password_hash` 存 scrypt 盐与哈希；`timezone` IANA 时区；`created_at` UTC。

密码不出现在 API 或导出。未来多用户必须显式迁移 singleton，新增身份映射/恢复机制；不能直接复用此限制运行多人。

### sessions

`token_hash` 主键 SHA-256；`user_id` 外键；`expires_at` UTC。原始随机 token 仅通过 HttpOnly Cookie 交给用户，数据库不保存原值。有效期 7 天；退出撤销该会话。过期清理任务尚未实现。

### goals

`id`、`user_id`、`title`、`description`、`target_date`（可为空字符串）、`status`（active/completed）、`created_at`。目标日期在 API 校验。当前只创建和标记达成；编辑、里程碑和归档后续扩展。

### tasks

`id`、`user_id`、可空 `goal_id` 外键；`title`；`type` CHECK main/side/daily；`difficulty` CHECK easy/normal/hard；`attribute` 方向 key；`exp`、`coins` 创建时奖励快照；`rule_version` 默认 1；`archived` 默认 0；`created_at`。

关联目标在应用层检查同一拥有者及 active 状态。现有 goal_id 外键尚未形成复合拥有者约束，M012/M013 需加强。属性 key 目前由 API 校验，不是定义表外键。

### completions

`id`、`user_id`、`task_id`；`occurrence`：daily 为当地日期，其他为 once；`local_date` 完成归属日期；`completed_at`；`reversed` 默认 0；`revision` 默认 1。

唯一 `(task_id, occurrence)`。撤销标记 reversed，重新完成增加 revision。每次奖励/冲正的不可变审计依赖 ledger，completion 是当前发生状态；未来需独立 completion_events 记录每次行为，避免仅最新 completed_at 表示所有历史。

### ledger

`id`、`user_id`、`source` 全局唯一；`exp`、`coins`、`practice` 可正可负；可空 `attribute`；`rule_version`；`local_date`；`created_at`。

来源例：`complete:<completion_id>:<revision>`、`undo:<completion_id>:<revision>`、`redeem:<redemption_id>`。不修改既有流水，纠正追加反向流水。余额和有效经验通过 SUM 聚合；大量数据后可加入事务维护的 balance 投影并定期对账。

### observations

`id`、`user_id`、`attribute`、`score` CHECK 0–100；`source` 默认 self_report；`created_at`。每次自评追加记录。最新及前一次按时间和 rowid 排序。练习经验不会改变该表。

正式检测需补充 method_version、原始数值、单位、证据引用和质量；不能把现有表视为完整检测模型。

### unlocks

联合主键 `(user_id, achievement)`；`unlocked_at`。INSERT OR IGNORE 去重。初版荣誉永久保留，即使相关任务后来撤销；没有附加货币奖励。正式条件应保存规则版本与触发证据。

### reward_items

`id`、`user_id`、`title`、`cost` CHECK>0、`created_at`。API 限定 cost≤100000。初始默认三项个人奖励，不自动生成任务或伪造学习记录。

### redemptions

`id`、`user_id`、`item_id` 外键；`request_key`；`title`、`cost` 快照；`created_at`。唯一 `(user_id, request_key)`。相同 key 不同商品拒绝，标题和价格不依赖当前商品。

初版无退款/兑现状态；后续新增状态、履约时间、退款流水和理由。

### skill_progress

联合主键 `(user_id, skill)`；`level` CHECK 0–5；`updated_at`。当前定义与前置在代码中。应用层校验前置已入门，以及撤掉前置时不存在已发展后续技能。

### feedback

`id`、`user_id`、`type` suggestion/bug（API 校验）、`content`、`status` 默认 recorded、`created_at`。私人文本记录，不代表已发送或处理。后续后台状态必须另有角色与历史。

### schema_versions

`version` 整数主键、`applied_at`。当前有序 runner 管理 v1–v5，执行规则见本文 M012-05。改变既有列须追加新版本，不能单改历史 CREATE IF NOT EXISTS。

## 3. 索引

当前：tasks(user_id,archived)、ledger(user_id,local_date)、completions(user_id,local_date)、observations(user_id,attribute,created_at)；唯一键由数据库建立索引。

未来按实际查询增加，不为所有字段盲目建索引。长历史统计应基于时间范围查询和读模型，避免持续取全部记录；以 10,000 条和更大数据分别测量。

## 4. 核心事务

### 完成任务

BEGIN IMMEDIATE → 检查拥有者、归档 → 定位 occurrence → 已完成则成功返回 → 写或更新 completion → 唯一 source 奖励流水 → 成就去重 → COMMIT。任一步失败 ROLLBACK。

### 撤销

读取当前有效 completion → 检查余额能退回奖励币 → 标记 reversed → 追加负 EXP/币/练习经验 → COMMIT。币已消费导致不足时拒绝，原记录保持有效。非货币处罚或自动删成就均不在首版规则内。

### 兑换

查询 request_key → 已有相同商品则返回 → 检查拥有者、价格和余额 → 写快照历史 → 写负币流水 → COMMIT。事务与唯一约束提供重试及并发保护。

## 5. 未来正式模型

| 模块 | 目标表组 | 引入原因 |
| --- | --- | --- |
| 多用户 | auth_identities、workspaces、workspace_members | 多身份、个人/协作空间 |
| 属性 | attribute_definitions、assessment_methods、assessment_runs、assessment_results、evidence_records | 可扩展维度、方法版本、证据 |
| 任务 | task_definitions、task_instances、completion_events、schedule_versions | 周计划、休息、暂停、历史模板 |
| 规则 | rule_versions、level_curves、reward_policies | 历史一致与解释 |
| 钱包 | wallet_accounts、wallet_entries、fulfillment_events | 独立经济边界及兑现 |
| 技能 | skill_definitions、skill_edges、career_templates、career_requirements | 可配置多前置 DAG |
| 报告 | report_runs、report_snapshots | 可重复引用的历史报告 |
| AI | conversations、messages、ai_runs、memory_items、memory_sources、action_proposals、action_approvals | 记忆、成本、授权与追踪 |
| 异步 | outbox_events、consumer_receipts、scheduled_jobs | 重试与消费去重 |
| 通知/更新 | notification_preferences、notification_deliveries、release_manifests、update_approvals | 免打扰与授权安装 |
| 社交 | public_profiles、guilds、guild_members、channel_messages、ranking_periods | 公开投影及治理 |
| 模拟 | scenarios、scenario_versions、simulation_runs | 真实与情景数据隔离 |
| 审计 | audit_logs、consent_records | 高影响行为、授权撤回 |

核心关系字段用关系表，JSON 仅用于有 schema 校验的配置和扩展元数据。不提前创建所有未来表。

## 6. 导出、备份和恢复

当前 JSON 导出：format=earth-online-export、version=1、exportedAt、安全 user 字段及十个个人表。排除密码、sessions 和初始化口令。导出无导入器，不能承诺直接恢复。

SQLite WAL 模式不能在写入时只复制主文件作为完整备份。后续采用 SQLite backup API 或受控暂停写入与完整检查点方案；备份需恢复到独立路径、执行完整性检查、对账后再切换。用户文件删除仍需授权。

目标：每日自动备份、独立存储、加密、保留周期和定期恢复演练。RPO/RTO 在实际测试前仅是目标。附件与密钥恢复需要单独方案。

## 7. 迁移与删除

### 最新迁移状态（2026-10-14）

v3 增加 system_publish_jobs：user_id/local_date 联合主键、attempts、next_at、error，记录调度尝试，最多 3 次/日，失败间隔 15 分钟。v4 增加 route_proposals：id、user_id、route_json、status、created_at，保存 pending/approved/rejected/superseded 状态；不覆盖初始评估。批准新路线才暂停旧 goal，保留原记录。R006 已重启正式运行服务并加载 v4；启动程序检查 v4 并在升级前创建一致性备份。

JSON 导出新增 system_profiles、system_messages、quest_batches、system_publish_jobs、route_proposals；仍排除密钥、会话、密码。已有升级前备份不等于恢复体系已验收。详见 [HANDOFF.md](HANDOFF.md)。

### v2 金手指迁移

R003 使用 system_profiles 保存答案、初始评估与一次性天赋；初始分数追加 observations，source=ai_initial_v1，旧自评保留。路线批准与创建 goal 同事务，goal_id 作为重复确认去重。system_messages 保存业务提示和后续对话；API Key 不保存到任何表。

版本号 2，BEGIN IMMEDIATE 原子执行，只执行一次。tasks 新增 origin（legacy/system）、scheduled_date、rationale、minutes；原有任务归档，完成和 ledger 保留。新增 system_profiles（问答、评估、天赋、路线确认）、quest_batches（每日版本）、system_messages（对话）。当前身份和余额不变。文件数据库首次升级前通过 SQLite backup API 保存 before-v2 副本，副本与数据库不入 Git；这不等同于完整定期备份/恢复体系。

迁移每次有唯一版本、前置版本、步骤、验证与失败恢复；测试从旧数据升级而非只测试空库。不可逆迁移需备份和恢复，不盲目执行 down。

归档任务与撤销业务记录不等于删除用户个人数据。正式个人数据删除需覆盖 AI 记忆、索引、附件和派生数据，并说明备份保留周期。日志最小化，避免为审计无限保留隐私。

### R006 正式迁移核验

2026-10-14 升级前使用 SQLite backup 额外保存 .r006-before-1791988086167258800.sqlite 副本，启动程序另存 before-v4 副本。v3→v4 成功，16 张原业务表逐表有序行哈希完全一致，完整性检查 ok，新 route_proposals 表为空。用户、会话、问答、自评、经验与历史保留；没有插入测试数据。证据 artifacts/r006-migration.json（不提交 Git）。没有新增 schema 变更；不等于完整恢复演练。

## R007 / v5 数据模型与升级证据

追加五张表：interview_drafts(user_id 主键、answers_json、updated_at)；assessment_revisions(id、user_id、answers_json、assessment_json、request_hash、created_at)，唯一(user_id,request_hash)；talent_growth(user_id 主键、rank、updated_at)；talent_challenges(id、user_id、from_rank、target_rank、required_steps、status、created_at)，每用户最多一个 active；talent_challenge_steps(id、user_id、challenge_id、local_date、proof、created_at)，唯一(user_id,local_date)。全部带用户外键且加入私人导出。

挑战记录与升阶在 BEGIN IMMEDIATE 同一事务内执行。原 system_profiles 的初始 answers/assessment/talent JSON 不因补充评估或成长而覆盖；新评估追加 observations，旧记录保留。读取时合并最新评估与成长等级，当前主线由既有确认机制管理。

正式 v4→v5 前已保存 earth-online.sqlite.r007-before-1791990084674458500.sqlite，启动另存 before-v5 副本。迁移后 17 张旧业务表有序行哈希完全一致，integrity_check=ok，5 张新表为空，没有写入测试账号或记录。证据 artifacts/r007-migration.json。定期备份与完整恢复演练仍未实现。

## R008 一次性宿主清理与凭证（2026-10-15）

无 schema 变化，版本 1–5 保留。用户明确授权重测后，已停止预览并仅对核实的原账号执行一次事务清理；server/maintenance.ts 按外键依赖顺序删除目标 user_id 关联记录与用户，校验不存在及完整性；不清理其他账号、不删除数据库文件。脚本 scripts/reset-host.ts 同时要求准确 user id 和 --confirm-delete-host，每次新清理都需要另获授权。

回执 artifacts/r008-reset.json：用户 1、会话 2、observations 11、rewards 3、system_profiles 1、system_messages 11，其余关联表 0。清理后业务表为空、完整性 ok。用户后来重新注册，最新 r008-final-state.json 证明原账号不存在、当前账号数 1、完整性 ok。禁止恢复会话时再次清理。

历史备份文件保留，账号清理不等于擦除备份。所有者凭证保存在 .data/owner-model.dpapi，属于当前 Windows 用户的 DPAPI 密文，不在 SQLite/导出/Git/前端；更换机器或 Windows 用户需所有者重新授权配置。当前单用户 singleton 约束保持，共享模型没有实现多人注册。

## M012-01 技能成长模块（2026-10-15，优先于历史记录）

本次无 schema 变更，版本仍 v1–v5。skill_progress 的存储结构不变；写入由技能模块负责，拒绝非整数或范围外等级；重复相同等级不更新 updated_at。正式重启前后 23 张表哈希一致、账号数 1、完整性 ok。隔离持久化测试数据库位于 artifacts/skill-tests，所有旧文件保留。

## R010 页面职责与流式对话（2026-10-15，优先于历史记录）

无 schema 变化。聊天仍使用 system_messages：user 消息先写入，system 消息仅完整回答成功后写入一次；中断部分只保留在当前页面，不当作完整回复入库。原消息、画像、任务和奖励不重置。正式服务重启前后 23 表哈希一致。

## M012-02 奖励兑换模块（2026-10-15，优先于历史记录）

无 schema 迁移，版本仍 v1–v5。reward_items/redemptions 由奖励模块负责写入，默认奖励仅在新用户初始化事务中创建，不给旧账号重复补种。兑换快照和账本扣款同事务；历史标题价格不随奖励定义变化重算。测试中的修改价格及故障触发器仅在 artifacts/reward-tests 独立库中。正式 23 表哈希未变化，账号数 1、完整性 ok。

## M012-03 任务生命周期模块（2026-10-15，优先于历史记录）

无 schema 或版本变更，仍 v1–v5。任务生命周期拥有 completion 修订更新，完成/冲正通过账本接口与成就回调参与同一事务。归档仅设置 archived，不删除任务、完成、成就或流水。独立测试在 artifacts/task-tests 注入故障触发器验证两类回滚；正式库未注入。重启前后 23 表哈希一致，现有 1 用户、完整性 ok。

## M012-04 统一账本模块（2026-10-22，优先于历史记录）

无 schema、索引或版本变化，仍 v1–v5；旧 ledger 的 id/source/created_at/金额均保留，不回填、不重算。新增业务写入口集中于 ledger/service.ts；source 仍为 complete:<completion_id>:<revision>、undo:<completion_id>:<revision>、redeem:<redemption_id>。同来源同内容返回，不同拥有者或金额/属性/日期/版本冲突拒绝 409。

冲正精确取反原发奖的 exp/coins/practice 并继承 attribute/local_date/rule_version；缺原流水时拒绝，不按任务当前定义猜测。任务状态和冲正记录同事务，兑换历史和负币记录同事务；账本内 SAVEPOINT 不提交外层业务。余额、EXP 与练习仍为既有流水 SUM。隔离测试触发器不写正式库。

真实旧库一致性副本的新 store 验证 23 表不变、聚合一致、完整性 ok；正式账号 1 个，未清空或重新初始化。备份仅为本次保护措施，M013 完整恢复演练尚未完成。

## M012-05 有序迁移契约（2026-10-22，优先于历史记录）

运行时从 server/db/migrations.ts 注册的 v1–v5 顺序执行；schema.ts 的 baseSchema 为 v1 冻结建表语句，schema 仍作为旧调用兼容出口。server/system/migrations.ts 的 migrateSystem 只委托统一执行器。未新增 v6、表、列、索引或版本 metadata 字段，applied_at 历史值不回写。

预检为只读：数据库非空但没有版本记录、记录缺号/无效、版本高于当前程序均拒绝，不自动补号或补建表。预检通过后配置外键/WAL/busy timeout；BEGIN IMMEDIATE 获取写锁后再次读取版本，只应用未执行步骤。DDL、数据变换和版本标记在同一事务；检查外键后提交；失败统一回滚并关闭失败 store 连接。历史 v1→v2 归档规则只执行一次，不能再归档已处于 v2+ 的用户任务。

server/index.ts 对现存库先以 readOnly 连接预检；存在已登记旧版本且需升级时才通过 SQLite backup API 保存 before-v<目标版本>-<时间> 副本。备份失败即中止启动。v5 启动无待执行迁移，不改任何业务表；正式副本两次启动及正式预览数据保护证据见 TEST_REPORT.md。

该版本表尚无迁移 SQL 校验和，也不提供 downgrade 或自动修复损坏库；完整恢复流程属于 M013，不能凭本次保护副本宣称完成。

## M012-06 系统任务发布模块（2026-10-23，优先于历史记录）

无 schema/索引/版本变化，仍 v1–v5，23 张表。发布批次使用既有 UNIQUE(user_id,local_date,revision)；事务内按 MAX(revision)+1 追加，普通发布已有当日批次则不写入。调整保留已完成系统任务及其完成/账本，只归档当天未完成系统任务；不修改普通 legacy 任务或删除历史。

任务奖励快照仍按既有难度规则与当前关联天赋加成确定，旧任务 exp/coins 不回算。批次、任务快照、归档及发布成功消息同事务提交/回滚；无模型请求进入数据库长事务。完成结算及 ledger 仍分别由生命周期和账本模块拥有。

正式库副本两次打开 schema/23 表不变，账号、密码哈希与奖励历史保持，完整性及外键正常。测试故障触发器只注入 artifacts/publishing-tests 的 UUID 独立库。

## M012-07 成就模块（2026-10-23，优先于历史记录）

无 schema、索引或版本变化，仍 v1–v5 / 23 表。unlocks 继续使用 (user_id,achievement) 主键与 unlocked_at；模块仅为新达标项执行 INSERT ... ON CONFLICT(user_id,achievement) DO NOTHING，不覆盖首次时间，不删除撤销后的荣誉。未知历史 key 保留在库和导出。

成就进度从当前未撤销 completions 计数，包含已归档任务/过去日期；查询本身不补发、不写入。成就刷新通过 SAVEPOINT 参与同连接任务事务；失败回滚新荣誉并由外层回滚完成和账本，不修改已有奖励或产生额外流水。独立内部刷新跨多项解锁也原子回滚。

正式副本两次打开的 23 表哈希一致，完整仪表盘与 599461e 相同，账号/密码哈希/余额/流水/历史荣誉保留。独立测试的故障表和触发器不在正式库；没有为成就规则版本/触发证据新增列，完整持久化扩展仍待后续设计。

## M012-10 能力自评写入边界与 GitHub 参考（2026-10-23，优先于历史记录）

M012-10 已实现，待人工验收；M012 整体仍开发中。注册/手动自评和首次/后续系统评估统一使用 observations 模块，保持来源、时间、历史及真实能力/游戏经验分离；HTTP、schema v1–v5 和导出格式不变。

无迁移版本或表结构变更。observations 的唯一业务 INSERT 迁入 server/observations/service.ts，显式保留三类既有 source；初始/手动按属性定义顺序、模型按原输入键顺序插入，逐条使用原 UTC clock().toISOString()，created_at + rowid 的相邻查询口径不变。

新增写入仅接受已知维度和 0–100 整数，但不把历史 SQLite INTEGER 亲和列视为已清洗；未知旧 source、旧小数 score 与原 rowid 全部保留。SAVEPOINT 与注册/画像/assessment_revisions 外层事务共同保证原子性，画像/复评错误不留部分 observations。不新增唯一键或历史去重规则，手动相同分数可多次记录。

正式副本与两次重开/正式重启核对 schema 和 23 表哈希不变；未对正式库执行测试写入或数据迁移。完整备份恢复 M013 尚未交付。

## M012-11 个人数据导出与反馈边界（2026-10-23，优先于历史记录）

M012-11 已实现，待人工验收；M012 整体仍开发中。反馈写入和个人数据导出拆为独立模块，保持现有 HTTP、导出 version=1 和历史记录；新增反馈内部校验及导出一致性读取。

无 schema/迁移版本变化。feedback 的 INSERT 迁入独立模块，新记录状态沿用数据库默认 recorded；旧类型/状态/内容不回填。

导出固定读取当前用户的 20 张业务表，凭证/会话/所有者密钥不在清单；保留各表原始字段、规则版本、source、修订、归档与冲正。SAVEPOINT 只提供一致性读取和外层事务兼容，不创建备份文件或新增存储。查询失败释放快照；用户级过滤应用于每张业务表。M013 完整备份恢复未实现。

本轮按用户要求不执行整库哈希或正式副本比较，所有写入测试使用独立库；没有迁移或清空正式数据。

## M012-12 身份与会话边界（2026-10-24，优先于历史记录）

M012-12 已实现，待人工验收；M012 整体仍开发中。单用户注册、密码验证、身份读取和会话创建/过期/撤销迁入 identity 模块，保持原 HTTP、凭证编码和 7 天会话规则，不新增改密、重置或恢复接口。

不新增 schema 或迁移版本。users/sessions 的业务 SQL 迁入 identity；安全用户读取明确排除 password_hash。新密码编码沿用 16 字节随机盐的十六进制文本和 64 字节 scrypt 结果，历史合法编码不重写。

会话沿用 32 字节随机 token、原摘要存储和固定 7 天期限；查询使用 expires_at > 当前 UTC ISO 时间，撤销按摘要精确删除当前会话行，不清理其他会话/用户记录。初始化用户、自评、默认奖励仍同一事务。凭证损坏故障/到期测试均使用隔离库，没有修改正式凭证。

按用户要求，本轮不执行整库哈希/正式副本对比，运行验证聚焦业务、HTTP、重开和页面操作；完整恢复 M013 尚未实现。

## M012/M013 收口持久化（2026-10-24）

不新增 schema 版本，当前仍 v1–v5/23 表。systemRepository 仅组合 assessment/talent/routes/messages/scheduling/profile 端口，画像容器的评估字段与天赋字段由各自边界管理；observations 仍唯一追加维度，账本仍唯一结算入口。注册外层事务允许嵌套 SAVEPOINT，用户/初始自评/默认奖励/欢迎/会话一起提交。首次及后续评估的画像/版本、观察记录和完成提示同事务，失败可重试；其他模型调用继续在数据库事务外，不声称所有系统请求都构成单一事务。

M013 加密包以 SQLite online backup 的完整内存镜像保存全部表及 schema/规则/历史，包含恢复账号所需密码哈希和会话摘要；与 version=1 个人导出不同。恢复保留原密码/会话到期规则，不提供忘记密码重设，不加载所有者密钥。仅新目录恢复，不切正式库、不删文件、不重放发奖；校验摘要包含表行数和账本净 EXP/币/练习总额，没有执行整库哈希。

元数据/完整性/外键在加密前和恢复前复核；支持当前 v5、64 MiB 上限。备份/恢复不新增内部凭证表，操作审计是单独 JSONL 文件；当前无附件存储，密钥文件不在包内。命令、保留策略和失败产物处理见 DEPLOYMENT.md。

## A004 授权长期记忆 / schema v6（2026-10-24）

追加v6，不改v1–v5既有表/历史和奖励规则。启动先按现有online backup机制保存迁移前副本，再在原迁移事务中新增两表；不创建新账号、不重设密码/等级/模型密钥。

- `memory_items`：id、user_id、content（1–1000字）、kind（manual/user_statement/inference）、sensitive、status（pending/confirmed/disabled）、purposes（JSON用途列表）、source_message_id、created_at、updated_at、expires_at、confirmed_at、revision。到期状态由读取时按实际时间投影为expired，不靠后台任务延迟失效。来源只允许本人宿主消息；手动项可无消息来源。纠正覆盖当前记忆正文、清空确认/用途并增版本，不另存旧记忆正文。
- `memory_context`：user_id、generation、fingerprint、cutoff、suggestion_day、suggestion_count。fingerprint仅含授权版本/ID，不存正文；授权变化或到期后重新取模型上下文时截断旧消息上下文，原始消息仍供界面查看。后台提取每UTC日最多3次，失败计次，次数跨重启保留；不等于全模型累计费用预算。
- 删除是按本人ID和revision逻辑删除当前记忆行，立即退出查询/导出/检索；同步增加generation，使迟到候选/旧模型请求不能再次保存。无向量索引或外部记忆库。原始聊天、已保存/批准的评估/计划、旧备份保留；不承诺磁盘/WAL安全擦除，也不自动改写已经执行的业务历史。
- 单用户最多100条记忆、40条当前生效记忆。个人JSON仍version=1，业务allowlist追加memory_items（21张业务表），不导出memory_context/密码/会话/密钥。完整加密备份包含v6全部25张表。备份工具兼容v5/v6，旧v5包恢复后保持v5，正常启动时再升v6。

## A003 决策版本 / schema v7（2026-10-24）

v7只追加`decision_cases`和`decision_versions`，不改v1–v6表/用户/密码/等级/奖励和记忆有效期。正常启动沿用迁移前online backup，备份名before-v7；迁移仍同事务可回滚。

- decision_cases：id、user_id、created_at；(id,user_id)唯一。
- decision_versions：id、user_id、decision_id、version、request_key、input_json、result_json、model、created_at；(decision_id,user_id)复合外键约束归属，(decision_id,version)和(user_id,request_key)唯一。输入和输出为完整快照，追加新版本，不覆盖旧版本。
- 相同请求键/规范化输入/修订范围重试复用已存结果；换条件/范围复用键409。版本号在事务内复核，旧baseVersion不能覆盖新分析。首次案例和首版同事务写入，失败不留下空案例；生成失败不写库，前端保留本次未保存输入。每UTC日最多10个成功保存版本，失败不计数；此限制不是全模型累计费用预算。
- JSON导出仍version=1，allowlist增加两表，共23张业务表；不导出密码/会话或memory_context。完整加密备份27表，工具兼容v5/v6/v7；旧包恢复后保持原版本，正常应用启动时才升级。永久记忆继续以expires_at=NULL表达，不因升级自动延长/缩短。

## A005 弱点扫描 / schema v8（2026-10-24）

v8只追加weakness_scans、weakness_feedback、weakness_proposals三表，正常启动前保留before-v8副本，不修改v1–v7、账号/密码/等级/奖励或原记忆期限。

- weakness_scans：id/user_id/request_key/snapshot_json/result_json/memory_token/created_at（memory_token仅授权代次/ID指纹，不是认证凭证）；(id,user_id)和(user_id,request_key)唯一。窗口、时区、截止点、事实计数、原证据、AI结果为历史快照；不把AI观察写回记忆或自评。
- weakness_feedback：user_id/scan_id/finding_id/state(accepted/rejected)/revision/updated_at，复合主键并关联本人scan；接受只在具体候选生成成功时记下，失败不伪称采纳成功，拒绝记录本人判断且使未批候选失效。
- weakness_proposals：id/user_id/scan_id/finding_id/request_key/tasks_json/target_json/status(pending/approved/rejected)/revision/created_at；请求键按本人唯一、复合外键归属。target_json只含相关日期/主线/时间预算/天赋/今日任务状态，不做整库哈希。

批准在事务内复核相关目标和记忆令牌，通过原issueQuests发布保存的具体候选；任务/批次/成功消息/候选状态同事务，失败完整回滚，重复批准不重复发布。取消或修改判断不自动回滚已批准历史。记忆撤回/过期阻止新使用和未批候选，旧报告仍按当时快照供查看/导出，不自动重写或作为当前事实。

memory purposes扩展weakness，需本人逐条另勾选，最多4种用途；原JSON授权不变，永久仍NULL。导出version=1业务allowlist新增三表，共26表；完整加密库30表。恢复工具兼容v5–v8，仍恢复到新目录；保留原密码/会话/历史，不自动切正式库或携带模型密钥。

## A001 独立费用运维库（2026-10-24，最新）

业务数据库仍schema v8，无业务迁移/新表/历史重算。正常服务在业务库同目录创建model-usage.sqlite（独立SQLite），只有model_calls：id、started_at、finished_at、kind、model、region、input_rate、output_rate、input_tokens、output_tokens、cost_cny、status(pending/succeeded/failed)。不存user_id/提示词/回复/聊天/记忆/密钥；只用于本机所有者费用运维，不发给模型。

调用前插pending；回包/异常/取消在finally按id仅结算一次，原单价快照不重算。输入输出tokens均为非负安全整数、两单价均配置才估算，公式(tokens_in*rate_in+tokens_out*rate_out)/1e6；否则cost_cny=NULL。价格单位CNY/百万tokens。HTTP请求成功与后续AI业务结构验证是不同层，成功传输但业务验证失败仍可能有费。pending在重启后保留未知，不假称上次调用免费或成功；跨月按started_at UTC聚合。

写记录失败不阻断AI，本进程degraded提示统计不完整；读故障503、创建失败available=false。没有自动删除/轮转；用户本轮授权仅清理测试临时库，不自动清理真实费用历史。运维库/模型设置独立于业务JSON和M013加密备份，业务恢复不恢复或重置外部运维库；不把业务恢复说成完整费用恢复。

## v9 对话、报告与受限工具（2026-10-24，最新）

追加迁移9，仅新增6张业务表，不ALTER/删除原system_messages或重写账号/密码/等级/账本/记忆/历史。完整业务SQLite现36表，个人JSON仍version=1，业务导出32表；原v1–v8升级兼容，正常启动前保存before-v9副本。独立费用运维库不在这36表/业务备份内。

- conversation_preferences：user_id主键、generation、personality、revision；无行时默认代0/companion/revision1。切换语气递增revision，归档递增代与revision。
- conversation_archives：id/user_id/generation/request_key/base_revision/result_json/created_at；本人请求键和代唯一，用于归档原子性与网络重试，不删除原消息。
- conversation_message_meta：message_id主键指向原消息，user_id/generation/personality/personality_version/source。旧消息无元数据按代0/legacy投影；新消息正文和元数据同SAVEPOINT，角色/来源/语气版本可查，原5列消息格式保留。
- growth_reports：id/user_id/request_key/days/snapshot_json/result_json/created_at，(user_id,request_key)唯一。冻结当地窗口/截止点/规则/事实和证据，不读聊天记忆；生成结果无任务执行权限。
- tool_requests：id/user_id/request_key/tool/args_json/reason/context_json/runtime_id/status/revision/expires_at/result_json/created_at/updated_at；(id,user_id)及(user_id,request_key)唯一。runtime_id为本运行实例标识，不是模型密钥或登录凭证；重启/恢复后旧未完成授权投影expired，原记录不删除。
- tool_events：id/user_id/request_id/event/created_at，复合外键归属本人申请，保留申请/批准/拒绝/撤回/失败/成功审计。未批准不调用执行工作；候选、采纳反馈、工具结果和成功审计同事务，失败回滚。

对话归档保留长期记忆独立授权；记忆撤回/到期仍按既有规则处理。旧报告与已执行工具结果保留快照，不会因后来撤回重写；新请求/候选批准必须重新检查有效性。数据恢复仍到新目录、不自动切正式库；v5–v9加密包兼容，不带模型密钥/费用运维库。

## G006 数据口径

schema 保持 v9，无新表/列/迁移。唯一 (user_id,achievement) 追加 streak_7 / streak_30，首次 unlocked_at 不覆盖。启动补认时间为识别时刻，不伪造历史解锁时间。进度使用 reversed=0 的 local_date，包含归档及旧来源，排除无效/未来日历日期；用户时区只决定今天，不用于改写历史。撤销会降低当前及历史最长，已获荣誉永久保留；没有有效记录或荣誉证据的已撤销旧过程无法重建。累计次数、账本及原完成日期均不重算。写测试仅 artifacts/g006 的 UUID 隔离库。

## G005 v10 技能配置快照

新增skill_tree_versions：(user_id,revision)联合主键、(user_id,request_key)唯一，definitions_json保存整树定义、created_at为保存时间；外键user_id指向users。不迁移或覆盖skill_progress，v0从原SKILLS模板读取，不需要预填正式配置。所有定义版本只追加，不提供删除/回滚；无实际变更不增加版本。原始标识保留，任何新增前置造成非零等级不满足条件均拒绝。重放同key必须同base revision及相同规范化内容，较晚版本不会被旧重放覆盖。配置事务与等级事务都使用BEGIN IMMEDIATE，写入前读取当前树，避免校验旧图后写入。

正常index启动在迁移前在线备份，v9旧库所有原业务表保持；新表纳入个人导出与现有按user_id拓扑重置（只测试隔离库），完整恢复支持v5–v10。未更换账号/密码或模型配置。历史表中定义不包含凭证。

## G005-02 v11 职业快照

career_versions包含user_id外键、revision>0、request_key、state_json、created_at；主键(user_id,revision)、唯一(user_id,request_key)。state_json同时保存路线定义/模板版本/技能关联与activeKeys，所有历史只追加，不复制等级或密码。v0读取版本1静态模板、默认无关注；后续读最新快照并与当前技能只读组合。提交事务重新校验当前版本、关联技能和已有路线保留，旧requestKey原样重放返回原revision、不覆盖较新配置；相同内容不加版本。

仅新增一表，无原数据UPDATE/DELETE，职业选择不入账本或生成任务。个人导出新增career_versions，加密恢复校验支持v5–v11并要求v11含新表，账号清理沿用按user_id拓扑清理机制（本轮不执行正式清理）。index正常启动自动备份升级前库。

## G005-03 v12 隐藏探索证据与审计

hidden_career_records：(user_id,career_key,rule_version)主键，evidence_json与discovered_at；唯一首次证据不覆盖，不随拒绝/等级变化删除。证据包含规则版本、技能配置版本、明确关联skill key/name/自评等级/目标；来源标记skill_self_report。

hidden_career_versions：(user_id,revision)主键、(user_id,request_key)唯一，operation只允许check/preferences、request_json/state_json/result_json/created_at。检查即使没有新发现也记录审计版本，相同请求重放原结果不重复增加；偏好无变更不增加版本。state保留bindings/rejectedKeys/activeKey，客户端不上传首次证据或阈值。发现批次和审计在store同一事务，任一失败全部回滚。

两表user_id外键指向users，纳入个人导出和v5–v12完整加密恢复校验；现有账号清理按user_id识别新表，不执行正式清理。本次不改普通career_versions、技能进度、任务、奖励、成就或聊天/记忆数据。index正常启动先备份升级前库，GET不自动扫描/补记发现。
