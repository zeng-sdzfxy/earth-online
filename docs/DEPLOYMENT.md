# 本地运行、预览与服务器部署准备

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


## G009-01 BUG工单隔离运行（2026-11-04）

新`node --import tsx tests/bug_tickets_preview.ts`运行3173/#feedback，密码BugTickets-preview-2026，每次新UUID合成LV1库；runtime在artifacts/bug-tickets/runtime.json。恢复先核对真实PID/端口，不重复启动、不删除/覆盖旧库。浏览器已留下两单与合成附件，非正式资料，不复制至正式。PNG/文本附件保存在SQLite，随完整加密恢复一并保留，不需要静态文件目录；现有64MiB恢复限制保持。

正式仍3000/schema19，7b04014的v19源码快照继续运行，本轮无重启/正式迁移或业务测试；健康和只读登录页通过。当前根启动器已为22，不可未经明确授权用于正式库。正式恢复与人工步骤见[G009-01](G009_BUG_TICKETS.md#运行与人工验收)。无push/公开部署/凭证或CI变更，多人暂不做，桌宠语音保持移除。


## G008-01 隔离报告运行（2026-11-04）

代码schema21；正式仍v19，原3000保留运行，ready19/health/initialized和只读登录页复验通过，没有正式登录/业务测试/迁移。正式使用已提交7b04014的v19源码快照，原库/账号/历史与before-v19备份保持；不能用当前schema21根入口未经授权迁移正式库。

新预览`node --import tsx tests/calendar_reports_preview.ts`，3172/#reports、密码CalendarReports-preview-2026，启动新UUID库、合成LV3与模拟日期，非正式数据。恢复先核对runtime.json/PID/端口，不重复启动、不删除或覆盖旧库；浏览器演练已推进合成日期并保存两份版本。模拟接口仅隔离app提供，生产没有该路由。正式恢复命令与人工验收见[G008-01](G008_CALENDAR_REPORTS.md#运行与人工验收)。

v20→21、完整JSON和原密码加密恢复只在隔离库验证；加密恢复v5–v21/现有64MiB限制，不自动切库。没有push/公开部署/凭证或CI变更，桌宠语音保持移除，多人不推进。


## G004-02 当前结构与正式运行边界（2026-11-04）

代码schema20，独立新增random_event_settings（配置）、random_event_records（本人当地日唯一、冻结随机结果/目录/时间/间隔、决定与唯一任务关联）、random_event_operations（revision、UUID、原请求/结果/时间）。不改旧表列，JSON仍version1、59业务表；加密恢复校验v5–v20，恢复到新目录/原密码，不自动切换正式库。v19→20隔离升级和完整恢复已验证。

正式仅执行本轮授权v18→19，原before-v19备份保留；未授权v20迁移。正式v19快照7b04014运行入口及准确恢复命令见[G004-02运行说明](G004_RANDOM_EVENTS.md#人工验收与恢复)，不要直接用当前v20根启动器重启正式库。3171为新UUID合成隔离预览/模拟日期，runtime在artifacts/random-events/runtime.json，重新核对PID/端口后操作，不复制到正式。正式前端Vite过期缓存504已经v19快照重启修复，ready19与只读登录页通过。未来本地正式升级须明确v20授权，非公开部署。


## G004-01 正式升级已授权并完成（2026-11-04）

用户本轮明确授权自动备份后v18→v19及重启保留正式服务。原启动器生成`.data/earth-online.sqlite.before-v19-1793759420692.sqlite`；ready19、initialized=true、health正常，完整性ok/外键0，新隐藏任务三表0行；旧业务表计数/账本总额与备份一致。未正式登录/造业务测试资料；仅计数/总额核对，无逐行或整库hash比较。正常调度继续运行。正式入口http://127.0.0.1:3000/#hidden-tasks，原账号密码；证据artifacts/hidden-tasks/formal-upgrade-authorized.json和formal-start-authorized.log。G004-01仍待人工验收。下方“正式仍18/待授权”为历史，以本节为准。

用户同时要求继续下一项，本轮进入G004-02随机事件（开发中），见[G004-02设计](G004_RANDOM_EVENTS.md)，不代签旧功能或扩大未来迁移授权。


## G004-01 隔离交付与正式升级待授权（2026-11-04）

代码schema19，正式仍18；当前原3000旧进程继续运行，未重启/迁移。旧服务能力缺hidden-tasks时，新页面隐藏入口并显示暂未启用，不冒充已接入。用户长期授权启动本地服务不覆盖任意未来迁移；本轮升级方案仅追加三表，须在隔离验证及提交后单独确认。

操作预览`node --import tsx tests/hidden_tasks_preview.ts`，端口3170、密码HiddenTasks-preview-2026；每次新UUID库、合成初始化/三完成记录，专用fixture控件只绑定该库，生产app不含这些路由。浏览器演练推进了合成日期，不能当真实服务器时间。先查runtime与端口，避免重复启动；不删旧夹具，不复制到正式。

正式如获授权：先核对旧进程、端口及schema18，停止旧进程，经原`node --import tsx server/index.ts`自动保存before-v19副本后迁移，再核对ready19/initialized/完整性/外键和旧历史计数/账本；新三表应空、发现默认关闭，不用正式账号做业务试验。无公开部署/push/凭证或CI修改；恢复仍到新目录、原密码验，不自动切正式库。

## G003-01 本地运行（2026-11-04）

无需迁移，schema18。正式http://127.0.0.1:3000/#directions已按用户长期授权启动，原密码；ready18/health/systemReady/initialized正常，只读登录页验证通过。未正式登录或造建议数据。原每日任务和月度研究调度照常，是否执行依既有设置。

隔离`node --import tsx tests/career_recommendations_preview.ts`运行3168，密码Directions-preview-2026、合成LV1；加`--level10`运行3169独立合成LV10，仅回归职业编辑。每次新UUID库，不替换正式库。runtime.json保存进程/目录，但恢复必须重查。新报告在既有职业JSON内，完整导出/原密码加密恢复已测；不公开部署，不改变外部模型或凭证。

## G002-02 正式启动与迁移授权补充（2026-11-03）

用户明确允许以后启动本项目正式本地服务，并授权本次v17→v18迁移；此前自动审批拒绝已由本次明确授权解决，不再属于当前阻塞。长期授权仅指正式本地服务启动，不等于公开部署或任意未来迁移授权。

原启动器已自动生成`.data/earth-online.sqlite.before-v18-1793704561483.sqlite`并成功升级v18。正式入口 http://127.0.0.1:3000/#interests ，使用原账号密码；服务保持运行。ready18、initialized=true、health正常，integrity=ok/外键异常0，新兴趣三表0行；原表计数和EXP/币/练习总额与v17备份一致。此为计数/总额核对，未作原表逐行或整库hash比较，未正式登录或填写兴趣测试数据。正常日任务/月度研究定时器按既有设置继续运行。

首次验证脚本请求受保护的`/api/session`得到401，随即停止服务；迁移已经成功，修正为`/api/auth/status`后只重启、不重复迁移，1.656秒内完成启动核验。只读正式登录页浏览器验证通过，pageErrors/failedResponses为空。证据artifacts/interests/{formal-upgrade-authorized.json,formal-start-authorized.log,formal-restart-authorized.log,formal-ui-authorized.json}。下方“正式仍17/需另授”的内容为授权前历史，本节优先。隔离3167仍可操作，G002-02仍待人工验收；本轮只完成运行收尾，不继续开发其他功能。

## G002-02 本地预览与恢复

代码最新schema18，正式仍17（升级被自动审批拒绝，需另行授权）。本轮不启动正式服务、不部署。隔离预览`node --import tsx tests/interests_preview.ts`，端口3167、密码`Interests-preview-2026`；每次启动新建artifacts/interests/preview-UUID/test.sqlite，不使用正式库。先核对端口与runtime，避免重复启动。合成LV1/固定mock，不访问外部模型；浏览器操作只对合成库。

JSON仍version1、53业务表，加密包支持v5–v18；恢复仍到新目录、原密码验证，不自动切正式库。新模块无历史删除；清空/撤回保留版本。正式升级如获授权，使用原启动器自动备份和迁移，不将隔离库替换正式库。

## 2026-11-01 当前决定：桌宠全部移除（待人工验收）

用户已明确取消当前桌宠，Windows/网页角色、语音、专属聊天/任务连接、试听及Electron依赖均移除；旧接口关闭。正式账号、历史聊天/记忆、已生成任务和奖励保留，schema仍v9。唯一后续重开发依据见[桌宠停用记录](PET_RETIREMENT.md)。以下涉及原桌宠的混合重构内容仅为历史，不代表当前可用或仍待验收。

验证：保留业务229/229通过；最终类型/构建/格式通过，原Three.js体积提示保持。独立3150浏览器11项流程通过，页面/控制台错误0，覆盖无悬浮桌宠、旧入口410、扫描/属性/归档/手机布局/设置及隔离账号重置。证据artifacts/pet-retirement/{tests.log,build-final.log,format.log,browser-final.log}；文档13项/63需求检查通过。

## 角色下方直接对话（2026-10-25，最新）

回答是独立本地透明全息窗口，右上优先，右边放不下换左上，按工作区钳制，不能抢输入焦点，鼠标穿透；随拖动/大小/屏幕更新。默认进程仍一个Electron主进程，GPU/renderer及必要辅助窗为其子资源；不要将有效投影当垃圾进程误杀。隐藏/退出角色会停止其下方生成/隐藏投影，显示不补播旧消息。关闭历史设置窗口不打断角色输入，所有请求仍共享原聊天连接。

## 1. 当前限制

本地界面已可运行，生产构建通过；单元/HTTP 8 项与浏览器 12 类操作通过。M014 全面人工验收、M013 备份恢复及 M015 生产检查尚未完成。AI 共享服务已接入，真实评估质量待验收；桌宠和多用户尚未实现。

## 2. 所需环境

Node≥22.13.0，建议先固定已测 Node 22.19.0；npm；Git。生产单实例、本地持久化磁盘。数据库目录须允许运行用户读写，不能暴露成静态目录。

SQLite API 当前提示 experimental，升级 Node 前回归数据库操作；未来运行版本以实际验证为准。无 PostgreSQL、Docker 或 Redis 的首版必需依赖。

## 3. 开发运行

执行前读取 AGENTS、PLAN、PROGRESS 和相关验收。

```text
npm ci
npm run check
npm test
npm run dev
```

默认地址 http://127.0.0.1:3000；单端口提供页面与 API。GET /api/health 检查服务。开发使用 Vite 中间件、热更新；数据库默认 .data/earth-online.sqlite。

浏览器验收脚本 `python tests/browser_smoke.py` 默认访问 3101；启动测试服务时另设 PORT=3101、DATABASE_PATH=.data/browser-acceptance-20261014.sqlite。脚本拒绝 3000 正式入口。首次生成测试宿主，重复执行复用独立测试库；截图和 result.json 在 artifacts/browser。测试产物和数据库不提交 Git。

首次由用户本人初始化，代理不得替用户创建正式账号。测试和截图使用不同 DATABASE_PATH，测试记录不混入正式成长数据。

## 4. 生产构建与启动

```text
npm ci
npm run check
npm test
npm run build
npm start
```

启动前由部署环境配置变量，本文不创建或修改 .env、密钥、证书或 CI/CD 文件。

| 变量 | 默认/要求 | 用途 |
| --- | --- | --- |
| PORT | 3000 | Node 监听端口 |
| HOST | 127.0.0.1 | 反向代理后的监听地址 |
| DATABASE_PATH | .data/earth-online.sqlite | 绝对持久化路径更稳妥 |
| PUBLIC_ORIGIN | 生产必填 https://域名 | 同源检查与生产要求，不带尾部路径 |
| SETUP_TOKEN | 初次公开/生产初始化至少 20 字 | 防抢占初始化；通过受控部署环境提供 |
| NODE_ENV | 可设 production | 或 npm start 的 --production |

npm start 仍通过 tsx 执行 TypeScript，因此不能在当前工程使用 `npm ci --omit=dev` 后假定构建工具存在；tsx 是运行依赖，生产 dist 构建在完整依赖环境完成。未来可将服务端编译成独立产物简化部署。

## 5. 服务器结构

浏览器 HTTPS → 反向代理 → 127.0.0.1:3000。反向代理负责 TLS、请求大小/超时和日志脱敏；Node 提供静态资源与 API。不要直接暴露开发模式。数据库位于发布目录之外的持久化路径，更新代码不覆盖用户数据。

此文档只说明要求，不创建代理、服务管理或 CI/CD 配置；需要修改这些配置时遵守用户单独授权规则。

## 6. 进程与健康

生产用服务管理器启动并设置异常重启、工作目录、最小权限和日志轮转。GET /api/health 目前只表示进程存活；未来增加数据库读写和后台队列 readiness。不要在健康响应泄露用户数据。

当前登录限流按 socket 地址；反向代理会使多个来源共用地址。上线前选择代理层限流或严格可信代理配置，不盲目信任外部 X-Forwarded-For。

## 7. 备份和恢复

JSON 导出便于读取，不等于可恢复备份。M013 需实现一致性数据库备份、附件、保留周期、加密及恢复演练。WAL 写入中只复制 sqlite 文件可能漏最新记录，不采用。

恢复：暂停写入 → 备份当前状态 → 在独立路径恢复 → 完整性与余额/历史对账 → 切换数据库路径 → 健康与人工检查。涉及删除或覆盖唯一用户数据必须另行确认。

## 8. 升级与回滚

升级前检查变更、客户端兼容、数据迁移、备份和磁盘余量。先在旧数据副本验证，再维护窗口安装。程序回滚与数据库回滚分开；不可逆迁移需恢复方案，不能简单启动旧代码。

研究到新功能不是已发布更新；只有测试过的正式版本进入授权安装流程。生产部署须用户授权，当前没有部署到外网。

## 9. 上线检查

- [ ] M014 核心人工验收完成。
- [ ] npm build、生产启动、资源与 API 成功。
- [ ] HTTPS、Secure Cookie、同源与初始化保护通过。
- [ ] 持久化路径、权限与服务重启通过。
- [ ] 备份及独立恢复对账通过。
- [ ] 错误、日志、限流与资源监控明确。
- [ ] 升级、兼容、回滚演练通过。
- [ ] 用户明确授权公开上线。

## R006 当前本地回归入口

正式 3000 已运行 server/index.ts 最新 v4；3000 仅供用户操作。隔离测试使用 `node --import tsx tests/system_browser_server.ts` 监听 3101，再运行 `python tests/system_browser.py`。每次全流程重跑先核实并重启隔离服务，服务启动创建 UUID 新数据库，保留旧库；不可复用已完成觉醒的测试状态来冒充首次初始化。测试仅注入模拟传输。最新结果 21 类流程通过，旧 browser_smoke.py 不作为金手指验收。

## R007 回归方式

正式 3000 已加载 v5，只供用户本人操作。tests/system_browser_server.ts 每次启动创建 UUID 新库；TEST_TALENT_ROLL 仅用于该模拟服务，20=NONE、60=D、99.5=S；依次配合 `python tests/awakening_browser.py NONE` / `D` / `S`（每组必须重启新库），再用新库运行 system_browser.py。测试时钟推进入口不属于正式服务。全部旧测试库保留，无真实 API 消费。

## R008 当前本机运行补充（2026-10-15）

正式入口 http://127.0.0.1:3000/#system，最新 server/index.ts，health.systemReady=true。新账号已注册，登录继续，不重复初始化/清空。隔离 3101 仅用于浏览器模拟。

所有者已完成凭证加密，当前无需重新配置或修改 .env。若未来所有者明确要求更换凭证，可在本机运行 powershell.exe -NoProfile -File scripts/configure-model.ps1，由所有者在窗口输入；验证北京固定模型后保存 .data/owner-model.dpapi。服务端在同一 Windows 用户下自动加载，变更轮询约两秒。跨用户、跨机器及 Linux 部署不支持当前 DPAPI 文件，需另行设计密钥配置，不可拷贝密文当成可用凭证。

不要把 .data、artifacts、.git、.env 作为公开静态目录。应用已增加静态回退前拦截，正式私有路径 HEAD 返回 404；生产仍需要 HTTPS、代理、费用限额、恢复演练和验收。当前没有部署、push 或额外工具安装。27 项业务、最新浏览器和构建证据见 TEST_REPORT。

## M012-05 有序迁移契约（2026-10-22，优先于历史记录）

默认本地运行方式不变。启动先只读检查 schema_versions，拒绝未来/缺号/未登记的非空数据库；不得通过删除版本行、重新建库、降级程序或重置账号绕过错误。

旧版本确有待执行迁移时，先用 SQLite backup 保存 .before-v<目标版本>-<时间>.sqlite，再用统一 runner 在单事务应用全部待执行步骤。备份或迁移失败即中止，不提供部分升级服务；检查日志和保留的旧库，在独立副本处理。当前 v5 正常重启不触发迁移归档或重算历史。本次不提供一键恢复/降级，M013 仍待实现；正式发布仍需另获授权。

## M013 本机加密备份与独立恢复（2026-10-24，优先于历史记录）

已有可运行管理工具，不需要部署。使用项目根目录终端，需 Node 22 和 Python 3.11+（sqlite3 serialize/deserialize）；当前验证 Node 22.19.0 / Python 3.11.7。无需新 Python 包。当前 schema v5，数据库上限 64 MiB；超过限制拒绝，不声称已做大库性能验收。

### 创建与核验

```powershell
New-Item -ItemType Directory -Force .data/backups
npm run recovery -- backup .data/earth-online.sqlite .data/backups/earth-20261024.eobackup
npm run recovery -- inspect .data/backups/earth-20261024.eobackup
```

每次选择新文件名。终端隐藏输入独立备份密码（12–256 字），不把密码写进命令或环境。加密使用随机 salt/nonce、scrypt N=32768/r=8/p=1 和 AES-256-GCM；密码遗失无法解密，无重设后门。用 inspect 再次输入同一密码验证备份可读，并将密码与备份分开由本人妥善保管。自动测试可显式 --password-stdin，通过进程 stdin 提供合成密码；正式操作优先交互输入。

备份完整保留 SQLite 的 23 张当前表、密码哈希、会话摘要、schema/规则版本及全部历史，不是个人 JSON 导出。数据从只读源经 SQLite online backup 进入内存，包含已提交 WAL，排除未提交事务；内存序列化后校验 integrity_check、foreign_key_check 和连续 v1–v5，再加密写入新文件，不生成临时明文数据库，不做整库哈希或旧版比较。

### 恢复演练

```powershell
npm run recovery -- restore .data/backups/earth-20261024.eobackup .data/restored-20261024
npm run recovery -- status .data/restored-20261024/earth-online.sqlite
```

目标目录必须不存在，父目录需已存在；拒绝任何已有文件/目录/链接。解密认证、版本、完整性、外键和元数据复核通过后才创建新目录，写入 earth-online.sqlite 与 recovery-report.json。恢复原密码/账号/历史，不重设密码，不自动注销原会话（沿用原到期时间）。密码哈希和会话摘要属于完整恢复所需数据，不能当个人 JSON 下载公开。

报告 switchPerformed=false：工具不会切换 DATABASE_PATH、停正式服务、覆盖/删除源库或加载模型密钥。如确需切换正式库，先另行明确授权维护窗口，保留当前库并按独立副本的登录、余额、主线、历史结果核验后再切换。本轮只在隔离测试源演练，没有用正式账号/正式库作为恢复试验对象，也没有为用户选择正式备份密码。

备份不含 .data/owner-model.dpapi、环境、证书或其他文件。当前没有已实现的附件存储，因此 metadata attachments=not-supported；未来支持附件时须扩展清单与恢复测试，不能直接声称此工具覆盖附件。跨设备模型凭证需由所有者另外配置，不修改或迁移现有密钥。

### 运维、保留与错误处理

- GET /api/health 保持存活/模型配置状态；GET /api/ready 只读检查数据库及版本可用，200 返回 status=ready/schemaVersion，失败 503 返回 status=not_ready，不含账号和路径；不把此探针描述成磁盘可写或全部业务检查。
- 正式服务在数据库同目录追加 operations.jsonl；只记录时间、固定操作类别、HTTP 状态与耗时，不记录密码、Cookie、URL 参数、用户正文或模型密钥。失败的审计写入只报固定错误，不撤销已成功的业务。
- 管理命令在输出所在父目录追加 recovery-audit.jsonl，记录 backup/inspect/restore 的成功或失败和耗时；不存储备份密码与账号正文。日志是本机运维记录，不是防篡改审计平台。
- 建议每天手动创建备份、至少保留最近 7 份日备份及 4 份周备份，并在本人授权的独立介质另存一份；本轮不创建定时任务、不自动删除/轮转。保留周期是操作建议，不声称自动定时已启用。删除仍须用户明确授权。
- 目标文件独占创建；磁盘写入/审计失败可能留下新建但不完整的输出，保留现场，不自动删除或覆盖重试。先 inspect；失败产物不算有效备份，换新文件名/新目录重试。Windows mode 参数不等于已配置 NTFS ACL，恢复目录是明文数据库，必须选本人私有目录（建议 .data 内），不要放入公开静态目录。
- 当前仅支持由本工具创建的当前 v5 加密包；个人 JSON、旧/未来 schema、错误密码、篡改/截断、外键损坏拒绝。保留原文件，先核查兼容性，不清空账号或改版本行绕过。

M015 公开部署按用户最新要求暂不执行；HTTPS、生产代理、自动备份调度、异地可用性及 RPO/RTO 仍无生产验收结论。本轮完成本地备份恢复开发和隔离演练后，下一方向为第二阶段 AI 与长期记忆。

## A004 本地升级与恢复兼容（2026-10-24）

当前最新schema v6。既有启动器在升级前保存独立的`.before-v6-<timestamp>.sqlite`，然后追加记忆表；不切数据库路径、不重设账号或密钥。M015上线部署仍暂不执行。

M013加密工具现支持v5和v6，命令/密码传递/新目录恢复边界保持。v6完整包包含记忆正文/授权和提取次数；同样应保存在本人受控目录。旧v5包仍能检查/恢复，恢复报告注明v5，正常启动时再迁移为v6。64 MiB上限、Node22/Python3.11+、不含模型密钥/附件、不自动切库、不提供忘记密码重设的限制保持。记忆删除不自动修改已创建的包；恢复较早包可能带回备份时存在的记忆，使用前应检查设置中的授权和有效期。

## A003 本地v7与独立体验（2026-10-24）

最新应用schema v7，沿用启动前before-v7副本及事务追加迁移。完整加密工具兼容v5/v6/v7，既有Node22/Python3.11+、64MiB、独立新目录恢复、保留原密码/不含模型密钥/不自动切库的边界保持。永久记忆仍NULL且可停用/纠正/删除，不批量改变现有记录。

正式入口 http://127.0.0.1:3000/#decision，既有LV20解锁；未达等级不改正式账号。独立演示启动：先npm run build，再node --import tsx tests/decision_browser_server.ts --preview。入口http://localhost:3117/#decision（与正式127.0.0.1使用不同Cookie主机），密码Decision-preview-2026，合成账号LV20，输出明确模拟，不调用真实模型，不读取正式库或所有者密钥。夹具每次启动创建新UUID库，旧文件保留；不能将演示结果写入正式业务。M015上线部署仍暂不执行。

## A005 本地v8（2026-10-24）

最新schema v8，启动先保存before-v8副本，再同事务追加三表，不改账号/密码/等级/记忆期限。M013备份兼容v5–v8，仍Node22/Python3.11+、64MiB、新目录恢复、原密码/会话保留、不含模型密钥、不切正式库。

正式入口http://127.0.0.1:3000/#reports，成长报告内弱点扫描LV3。独立模拟启动：npm run build后，node --import tsx tests/weakness_browser_server.ts --preview；http://localhost:3118/#reports，密码Weakness-preview-2026，隔离UUID数据库与模拟模型，不加载正式密钥。每次启动新夹具，旧文件保留；不用于评价真实模型质量或正式成长。localhost与正式127.0.0.1分开cookie，不覆盖正式登录。M015上线仍暂不执行。

## A001 本机模型配置和费用记录（2026-10-24，最新）

用户确认只统计费用并提醒，不因金额阻断AI。模型密钥仍使用原.data/owner-model.dpapi，下面命令不接受密钥。普通网页宿主只看费用统计，不显示供应商配置。默认模型/地域/超时/输出参数保持原值；本轮没有保存真实配置文件或自动换模型，单价与提醒金额默认null，待所有者填写。

在仓库根目录执行：

```powershell
node --import tsx scripts/model-settings.ts example
node --import tsx scripts/model-settings.ts show .data/model-settings.json
# 把example的JSON内容另存到自选candidate.json，编辑非敏感参数后先校验：
node --import tsx scripts/model-settings.ts validate .data/model-settings.json candidate.json
# 明确要应用该配置时再执行，之后重启本地服务：
node --import tsx scripts/model-settings.ts save .data/model-settings.json candidate.json
```

show在文件缺失时只显示默认值，不创建文件；validate不写文件，save严格校验、写同目录临时文件再原子替换（失败临时文件可能留存，不删除现有目标）。目标父目录须已存在。参数：region=beijing/singapore/hongkong/virginia、model、timeoutMs=1000–180000、jsonMaxTokens/streamMaxTokens=16–32768、temperature=0–2、enableThinking；inputCnyPerMillion/outputCnyPerMillion单位CNY/百万tokens，null表示未知；monthlyReminderCny为正数或null，null不提醒。jsonMaxTokens同时用于非流式chat。价格需本人据实际模型/地域合同填写，不内置猜测；模型/JSON/思考参数兼容性和地域凭证可用性需实际验证，不能跨地域默认为通用密钥。配置重启生效，凭证加载不会覆盖所选模型。

费用库位于业务库同目录model-usage.sqlite；独立于业务schema v8和奖励账本，只保留运维元数据，无业务正文或密钥。按UTC月/自启用累计，历史不补算，单价改变不重算旧调用。不计缓存优惠/阶梯/额外工具费/其他客户端消费，以供应商账单为准。没有强制上限、自动价格更新或后台费用推送，打开设置并刷新查看提醒。未知费用不参与已知估算总额。

M013业务加密备份及个人JSON不包含model-usage.sqlite或model-settings.json。若需保存完整运维记录，可停止服务后另行复制这两个非密钥文件到本人控制的备份位置；不要把它们误认为已包含在业务恢复中。模型凭证仍不在业务包中。本轮测试临时数据与进程按新授权清理，验证日志/截图保留，真实数据和原预览不纳入测试垃圾清理。

## 第二阶段v9本地运行与恢复（2026-10-24，最新）

正式服务仍使用原.data/earth-online.sqlite，正常启动只追加v9并先存before-v9副本；不清空/重注册或重置原密码。A001本机配置与原DPAPI密钥不变，费用金额/单价未填时未知，不自动换模型。M015/生产/HTTPS部署未执行。

加密备份工具支持v5–v9，v9完整36表包含对话元数据/归档、AI报告和工具调用；恢复到新目录后旧未完成工具授权因运行实例变化失效，已执行结果/审计保留，原密码/会话/永久记忆按原规则恢复。旧备份可能带回当时的记忆授权，使用前核对；不能把独立费用运维库说成已随业务包恢复。

独立整阶段演示采用tests/phase2_browser_server.ts --preview，创建新UUID合成库、明确模拟标记，不加载正式库/原密钥；可提供合成LV20体验决策，等级/用量单价均为夹具。重新启动演示不会恢复临时测试业务。正式入口与演示使用127.0.0.1/localhost分cookie主机。

测试进程使用直接node子进程和身份核对后停止，避免Windows助手只终止包装壳而留下node。按本轮授权清理已停止且路径/创建时间可确认的临时数据和一次性助手，保留必要日志/截图/当前演示库与正式数据；不自动删除正式历史、原备份、密钥或Git记录。
