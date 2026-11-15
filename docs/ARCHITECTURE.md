# 系统架构与五年以上演进

## P009 工作台与个人主页（2026-11-15）

P009引入profile服务/私有HTTP路由、profile前端会话与主页/角色首页/菜单组件；identity提供rename，profile拥有简介、头像、revision与资料事务，既有账本/任务/AI不依赖profile。头像使用sharp限制输入像素、解码校验、规范化WebP并去元数据，存在SQLite而非公共静态目录。布局与组件样式在profile/workspace.css，保留天命主题。本次明确授权后已正式接入，仍仅本机运行。

详见 [P009实现与验收](P009_WORKSPACE_PROFILE.md)。

## F064 个人支出隔离边界（2026-11-09）

`src/expenses` 与 `server/expenses` 负责真实消费明细，独立于游戏 `ledger`、游戏币余额和 `attributes/observations`。前端以元展示，服务端以整数分写入按用户隔离的 `expense_records`。本地规则只在类别唯一明确时自动归类；可选 AI 操作须针对单笔记录确认，模型只收到描述和类别选项，建议二次确认后再由普通更新接口落库。导出、备份、恢复校验和账号重置均纳入新表。

## G002-01 私有性格自述边界（2026-11-03）

独立personality领域与HTTP入口、PersonalityPage，导航LV1但不强制填写。版本化自编12题/4方面与reflection_v1描述规则在共享纯模块；服务端严格校验后生成并冻结原始问卷、答案与结果，不使用其他业务表生成描述。与conversations/personality对话语气分离，无模型依赖、消息/记忆写入或职业/经济联动。

档案状态draft/confirmed/superseded/withdrawn/deleted，唯一索引保证每人至多一个当前确认。新确认替换旧当前，撤回不自动回退；保存编辑回到草稿、旧回答版本保留。模块revision/UUID请求指纹与同事务写入；删除须显式confirmed，清空所选全部版本内容及旧请求指纹，保留最少状态审计、旧保存不可重放复活。读取档案列表/版本使用快照，前端序号忽略迟到读取响应并提供独立重试。详见 [G002-01](G002_PERSONALITY.md)。

## G001-03 主属性定义与协议边界（2026-11-03）

attributes领域拥有版本化定义及配置操作；默认11项只作为迁移/注册种子与既有AI/经济兼容协议，reports、自评写入、历史选择运行时查询本人数据定义。stable key使旧observations、tasks、ledger、talent/问卷/职业条件无需改写引用。原六维雷达按稳定key选轴，显示排序不变换轴。定义读/观察历史使用读快照，配置/观察与新绑定同事务。

内置key/unit/parent/method/active保护，新增custom_UUID只用于私有主观自评。新观察绑定定义版本，方法阶段从定义修订链派生，方法A→B→A视为三个阶段；名字/排序/说明/启停修订不切换方法阶段。旧观察不推断定义外键或AI档案关联。

防止dashboard新增字段泄漏：路线复盘modelAttributes恢复原11项的规范名称和原响应字段，不发送别名/说明/自定义值；weakness快照在SQL范围内限定内置11项，growth-report与工具复用该快照。AI问卷/初评/复评/任务发布与账本仍遵循原协议，不开放私有属性经济或AI用途。详见 [G001-03](G001_ATTRIBUTE_DEFINITIONS.md)。

## G001-02 原属性历史只读投影（2026-11-02）

server/observations/history.ts按本人查询observations及独立初评/复评容器，单SAVEPOINT读取快照；store只接线，http/growth复用认证及原LV3封印。前端独立AttributeHistoryPanel/series，全部记录先判相邻可比再做来源筛选，防止过滤掉AI后跨方法连线。无模型请求、聊天记忆读取或新写入端口，账本与metrics边界保持。

旧观察表缺少档案外键、独立观察时间与逐次模型版本，不能根据相同分数/时间临近推断关联。独立AI档案呈现原理由/问卷，初评不使用可变updated_at；方法不明只画点，手动仅同口径主观记录连线。详见 [规则和限制](G001_ATTRIBUTE_HISTORY.md)。

## G001-01 子维度领域边界（2026-11-02）

独立metrics领域拥有定义版本、原始记录修订和幂等操作审计，store仅注入本人身份/时钟/事务；http/metrics沿用认证/同源，MetricsPanel在GrowthPage下挂载。新记录不走旧observations的0–100整数入口，不改原11项属性定义/奖励账本/技能职业，也不接模型或记忆。原0–100自评与新原始单位数值明确分开，父级只引用旧自评，不从子项平均。

定义/记录/操作日志同事务，UUID重放原结果、全局revision拒绝并发覆盖；记录冻结定义版本，纠正只能追加原指标/版本的修订。可比条件严格为parent/unit/method/min/max相同，元信息变更不切断可比性；不同方法不换算或连接趋势，未知断开。无自动健康/职业诊断。接口/数据与限制见 [G001-01](G001_SUBDIMENSIONS.md)。

GET定义/记录/修订号使用同一SQLite读取快照；跨连接写入时不会混合两个时点的定义或记录数量，失败会释放读SAVEPOINT。

## G007-02 公开研究监测边界（2026-11-02）

research/public-releases只无凭证GET三个固定GitHub latest release API，10秒超时/250000字节上限/禁止重定向，校验项目与发布链接、排除draft/prerelease。没有任意URL、密钥、代码执行或模型依赖。research/monitor拥有版本设置、月度策略、120秒持久化锁、去重和通知；网络等待在SQLite事务外，收集成功后整批通过原research唯一入口及同一外层事务入档，失败不推进游标。配置变化取消旧结果，租约过期不接纳迟到回调；无变化只记运行，不通知。

index每60秒调用runResearch，默认暂停不联网；createApp只提供调度入口，测试注入合成ReleaseReader，无正式数据或外部模型。React独立ResearchMonitorPanel与导航未读标记，配置编辑修订与轮询读模型分开，避免轮询吞掉并发冲突。现有手动研究/建议采纳/任务/账本接口不扩大权限。实现/限制见 [G007-02](G007_MONTHLY_RESEARCH.md)。

## G007-01 研究模块边界（2026-11-02）

独立research领域拥有研究与建议追加历史，组合根store只注入身份/时钟/事务，http/research沿用认证与同源保护；前端ResearchPage独立请求，不向系统对话/工具提供新能力。research不依赖模型、任务、账本、技能或安装器，GET只读。所有新请求校验后在BEGIN IMMEDIATE内核对UUID/全局revision、关联和标题去重，再原子写一个不可变快照/摘要。失败无部分状态，重放返回原修订；当前研究/建议由最后快照投影。开发未排期、未安装固定展示，无客户端写入这两类状态的入口。设计见 [G007](G007_RESEARCH.md)，完整更新安装仍属后续，不能用手动档案冒充完成。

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

## UI001–UI007 全息前端与受控操作（2026-10-26）

用户确认保留React19+Three.js。host-panel.ts是九项映射/评语/扫描时序的纯逻辑；HostOverview从现有Dashboard/SystemProfile显示真实身份/账本/荣誉，HologramView管理单次扫描/OrbitControls/减少动画/上下文丢失回退，holographic-scene只管网格/骨架/Shader/符文/粒子与资源释放。holographic-theme覆盖原菜单与面板外观，不改变路由或服务数据结构；旧anatomy原件保留，不为重构删除文件。


ConfirmDialog共享可访问确认、焦点/Escape/忙碌处理；conversation服务拥有归档删除与记忆来源断开，account-reset服务拥有密码/限流/短时会话nonce，store的窄resetAccount复用现有完整事务清除。所有危险写入仍鉴权/同源，不经AI自由文本执行。新功能没有数据库迁移，也不更换凭证/部署设置。

## 1. 技术决策与范围

当前选型：React 19 + TypeScript + Vite；Node 22 + Express 5 + Zod；Node 内置 SQLite；Lucide 图标。Node v22.19.0 上 SQLite API 会显示 experimental 提示，生产前应固定兼容版本并验证；不得假定未来升级完全兼容。

选择原因：单用户服务器可只运行一个 Node 进程，SQLite 本地持久化无需额外数据库服务。它支持当前事务需求。未来多人、并发、多实例需求通过正式迁移到 PostgreSQL 处理，不能宣称只换一个连接字符串就完成。

最初架构建议中的 NestJS/PostgreSQL 是候选方案；当前实际工程采用更轻量实现。此次差异作为 ADR-001 记录。部署简单不意味着业务代码允许永久集中。

## 2. 当前目录

```text
server/
  index.ts          # 启动、环境校验、静态资源或 Vite 中间件
  app.ts            # API、鉴权、输入校验、安全响应
  store.ts          # 数据库生命周期、事务与领域模块接线
  db/schema.ts      # v1 表与约束
  domain/rules.ts   # 成就、技能、时区与等级规则
src/
  main.tsx          # React 入口
  App.tsx           # 当前页面与交互，后续按功能拆分
  styles.css        # 响应式布局、界面样式与减少动画
  api.ts            # 同源请求与错误处理
  shared.ts         # 类型、属性与任务奖励
tests/
  domain.test.ts
  api.test.ts
  browser_smoke.py   # 独立数据库 Chromium 操作与截图
docs/               # 需求、计划、验证和运维
```

当前 store 已迁为领域模块组合根；App 仍集中，系统仓库内的其余职责尚需复核。不能把它描述为所有模块已完全可插拔。

## 3. 目标模块边界

| 模块 | 拥有的数据和写入职责 | 对外契约 |
| --- | --- | --- |
| identity | 用户、会话、空间、权限 | 身份上下文、授权检查 |
| profile | 昵称、时区、初始化、偏好 | 档案读写 |
| assessment | 方法、问卷、原始证据、结果 | 评估与历史查询 |
| goals | 目标、里程碑、路线 | 创建、调整、达成 |
| tasks | 定义、实例、完成、归档 | 完成用例、事实事件 |
| growth | EXP、等级、练习经验 | 规则结算与查询 |
| economy | 钱包、流水、兑换 | 唯一余额修改入口 |
| achievements | 定义、解锁、证据 | 规则消费与解锁查询 |
| skills-careers | 图、熟练度、职业模板 | 前置校验与路线查询 |
| reports | 快照、周期、统计投影 | 汇总与生成任务 |
| ai-memory | 模型请求、记忆、行动建议 | 授权工具与建议 |
| notifications | 通知计划、去重、免打扰 | 提醒事件消费 |
| feedback | 工单、投票、状态 | 私人提交与后台处理 |
| updates | 研究建议、正式版本、授权 | 检索与安装分开的流程 |
| social | 公共投影、公会、频道、竞技 | 独立公开权限与治理 |

模块内部：接口 → 应用用例 → 领域规则 → 存储/外部适配器。禁止通过另一模块的内部存储随意写数据。允许受控报表读模型，避免为每个查询制造大量同步调用。

## 4. 运行结构

```mermaid
flowchart TD
  Web[React Web] --> API[API 身份验证与用例]
  Pet[未来桌宠] --> API
  Mobile[未来移动端] --> API
  API --> Modules[业务模块]
  Modules --> DB[(当前 SQLite / 未来 PostgreSQL)]
  Modules --> Files[附件存储适配]
  DB --> Jobs[未来后台任务与 Outbox]
  Jobs --> Reports[报告与通知]
  Modules --> AI[未来模型适配器]
```

开发：Express 挂载 Vite 中间件，单端口 3000，同源 Cookie。生产：构建 dist，Node 提供 API 与静态文件，HTTPS 在反向代理终止。数据库本地磁盘，不以浏览器缓存作为权威记录。

Vite HMR 复用当前 HTTP server，独立测试服务 3101 不争用默认 24678。代码使用项目本地 Prettier 格式化，npm run format:check 验证；格式化不改变业务契约。

## 5. 核心一致性

任务完成在 BEGIN IMMEDIATE 事务内写完成记录、奖励流水与成就解锁。钱包余额由流水聚合，兑换在同一事务检查余额和写历史。唯一约束应对重试；冲正追加流水。首版同步成就较少，不引入消息中间件。

未来 Outbox 与业务写入同事务，后台可能重复投递；消费者记录事件标识去重。通知与模型请求不进入数据库长事务。不要承诺传输层绝对只投递一次。

## 6. 五年演进的兼容策略

1. 配置扩展：属性、成就、技能、职业与奖励规则版本化。
2. 内部模块扩展：通过稳定应用接口和事件，仍可集中部署。
3. 独立服务：AI、报告、通知、实时社交出现实际负载或隔离需求时拆分。
4. 第三方插件：声明身份、版本、依赖、权限、兼容、存储、迁移；隔离执行与资源限制。
5. 多端同步：请求标识、记录版本、删除标记与冲突协议。游戏余额不可客户端合并。

公开 API 和事件独立版本；新增字段保持兼容；改变语义新版本。客户端在兼容窗口内工作，旧客户端不可误解释新规则。数据库采用先新增、迁移、再淘汰；不可逆迁移不能靠旧程序回滚解决。

## 7. PostgreSQL 迁移条件与工作

触发：多人负载、多个写入实例、需要更强运维或大型报表，而非某个年份到了。步骤：定义 repository 契约 → 双存储契约测试 → 字段/日期/约束转换 → UUID 和归属核对 → 分批迁移 → 冻结写入或受控切换 → 余额与完成对账 → 恢复演练。

多人需要空间与拥有者字段、跨用户引用约束、对象授权；单用户 singleton 限制必须通过迁移移除。可以增加数据库行级隔离作为额外保护，但应用权限仍然必需。

## 8. 风险与技术债

- store 与 App 集中：M012 分离，禁止继续无界增长。
- v1–v5 已统一有序执行，见 M012-05；未来 schema 变化必须追加迁移版本，不能改写历史建表语句。
- 固定规则：属性与技能需可配置及历史版本，不能长期靠发布代码增加内容。
- 对话、附件、报告快照、Outbox、审计未实现。
- JSON 导出未实现导入和恢复，不等于备份系统。
- 单进程限流为初期措施；反向代理会共享来源地址，生产前需明确可信代理与限流设计。
- 目前没有服务器压力与恢复实测，不能宣称生产就绪。

## M012-01 技能成长模块（2026-10-15，优先于历史记录）

server/skills/service.ts 提供 list/update，独占技能进度读写与前置关系校验；使用现有数据库连接、注入时钟及只读用户查找。update 的检查与写入在 BEGIN IMMEDIATE 事务内完成。server/domain/error.ts 提供共享业务错误，store 继续导出 DomainError 保持导入兼容。store 仍负责组合模块和跨模块导出，不宣称全系统模块化完成。

## R010 页面职责与流式对话（2026-10-15，优先于历史记录）

SystemConsole 的 dashboard 分支独立渲染行动摘要；system/goals/tasks 分别承载能力、主线确认、任务操作。SystemDialogue 负责流接收/打字队列/取消/滚动；responseLines 复用 UTF-8 分片读取。BailianClient.chatStream 读取上游 SSE，SystemService 负责对话并发及最终持久化，Express 将 delta 转发为 NDJSON。上游和浏览器连接均不把凭证传入前端。

## M012-02 奖励兑换模块（2026-10-15，优先于历史记录）

新增 server/rewards/service.ts，拥有 reward_items 和 redemptions 的初始化、创建、读取和兑换规则。注入 requireUser、clock、transaction、balance 和 debit 接口，避免直接写账本。createStore 保持组合根和兼容方法，任务发奖/撤销/经济聚合仍在 store 内，后续逐步拆分。

## M012-03 任务生命周期模块（2026-10-15，优先于历史记录）

新增 server/tasks/service.ts：createTaskOperations 组合任务创建/完成/撤销/归档，taskOccurrence 提供 daily/once 的统一发生标识。注入时钟、当地日期、事务、余额、账本追加和成就回调，不重复实现账本聚合。store 保留兼容入口和组合职责。系统任务发布快照、批次、任务调整仍在 store.issueQuests 中，后续继续拆分；当前不是任务模块全部职责已迁出。

## M012-04 统一账本模块（2026-10-22，优先于历史记录）

server/ledger/service.ts 的 createLedger 拥有三类记账入口：awardCompletion(userId, completionId, revision)、reverseCompletion(userId, completionId, revision)、debitRedemption(userId, redemptionId)。各入口从同一连接读取所属业务记录和快照，任意金额 append 为模块私有函数。store 为组合根，将受控端口注入 tasks/rewards；dashboard 的余额、属性练习与每日经验统一调用 ledger 的查询。exportData 仍是只读跨表导出。

任务模块拥有 completion 状态/修订及外层 BEGIN IMMEDIATE；奖励模块拥有兑换幂等、快照及外层事务。账本 SAVEPOINT 与外层共用连接，不做嵌套 BEGIN，不在内部提前提交业务事务；校验来源冲突、金额安全整数与净余额，唯一来源保留数据库约束。发奖读取任务已保存快照；冲正读取对应 complete 原流水，保留其日期/版本，旧记录只追加不覆盖。兑换重试先由奖励模块拦截，账本入口本身也去重并保持原扣款日期。

当前不引入 Outbox、投影余额、分页、迁移 runner 或新玩法；系统任务发布与成就/报表等剩余职责仍待后续拆分。

## M012-05 有序迁移契约（2026-10-22，优先于历史记录）

迁移统一至 server/db/migrations.ts：声明式 Migration 注册提供 version/name/up，inspectMigrationState 只读预检，runMigrations 在写锁内复检并按顺序执行，migrateDatabase 负责连接配置和组合。注册与已有记录均须从 v1 连续递增；任何未来版本在 bootstrap 之前拒绝。全部待执行步骤和 schema_versions 同事务，保留原 v1–v5 SQL 与业务变换。

createStore 仅调用新入口，失败关闭连接；旧 migrateSystem 委托新入口保持兼容。index 在创建 store 之前只读判断是否需要升级前备份。M012 本次只交付迁移契约，系统任务发布、成就和报表的集中职责仍需后续拆分；并非全架构整改或 M013 恢复完成。

## M012-06 系统任务发布模块（2026-10-23，优先于历史记录）

server/tasks/publishing.ts 的 createQuestPublisher 负责 quest_batches、origin=system 的任务快照及调整归档；通过 today/clock、transaction、profile、message 端口组合，store.issueQuests 保留兼容入口。SystemService 只编排外部模型与提示预算，复用 questPublicationSchema；模型调用不持有数据库事务。

发布以 BEGIN IMMEDIATE 锁住当前状态；事务内复核日期、拥有者/活动主线、模型生成时的 expectedGoalId、当前完成记录、预算与当天总批次。内部只读完成记录/主线，不重算或写入 ledger。成功消息由受控端口参与同一连接事务，失败无部分任务、归档或成功提示。hasBatch/batchCount 仍是 system repository 的只读兼容查询；调度及模型失败重试工作继续留在 SystemService，不宣称整个系统模块已拆分完成。

普通发布按用户/日期幂等；调整沿用旧请求语义，每次明确确认产生新修订，最多每日 5 个总批次。没有稳定 requestKey 的旧调整请求不能承诺跨进程超时重试只执行一次。后续成就/报表仍待拆分。

## M012-07 成就模块（2026-10-23，优先于历史记录）

server/achievements/service.ts 的 createAchievements(db,{requireUser,clock}) 提供 list/refresh，拥有 unlocks 的业务查询/追加及有效完成计数；定义仍取共享 domain/rules.ts 的 ACHIEVEMENTS。store 注入 achievements.refresh 到任务生命周期，dashboard 委托 list；exportData 仍是只读跨表导出。

正常完成在任务模块 BEGIN IMMEDIATE 内先结算账本，再刷新荣誉。成就 SAVEPOINT 嵌入同一连接，不提交外层事务；任一解锁失败会撤销本轮新增荣誉并传播错误，使任务和账本一起回滚。独立内部刷新也以 SAVEPOINT 保证多项解锁原子性；不向 HTTP 开放刷新、任意荣誉或奖励入口。

有效计数沿用 completions.user_id + reversed=0，不过滤已归档任务或过去日期，也不按连续日判定；已解锁记录只保留，不因进度降低删除或覆盖时间。list 只读，不启动补发，不写账本。未知旧成就不会在当前定义列表中展示，但数据库及导出保留。后续继续报表/聚合职责，M012 仍非整体验收完成。

## M012-08 报表/聚合边界（2026-10-23，优先于历史记录）

M012-08 已实现，待人工验收；M012 整体仍开发中。仪表盘统计迁入只读报表模块，保持历史统计口径、HTTP 结构和 schema v1–v5，不新增指标或重算历史。

server/reports/service.ts 的 createReports 通过注入 requireUser、clock 和 ledger 三个只读端口（balance/practice/dailyExp）生成投影。只 SELECT 业务表，不写账本、完成、自评或成就，不持有结算/补发权限。任务发生规则复用 taskOccurrence；同一 read 只取一次当地日期。

投影拥有任务可见性/完成标记、目标计数、相邻自评、活动/streak、等级/features 和反馈查询；store.dashboard 组合它与 achievements/rewards/skills 列表，HTTP 继续负责 LV 封印。Map/Set 复用完成/日期/目标关联计数，避免每条任务重复遍历完成记录；不新增持久化聚合或缓存，没有分页/大历史负载基准。

exportData 保留原只读跨表导出，所有写入仍归原业务模块。本次不是 M012 全部职责完成；后续目标/自评等生命周期与账户/导出边界仍需逐项梳理。

## M012-09 目标生命周期边界（2026-10-23，优先于历史记录）

M012-09 已实现，待人工验收；M012 整体仍开发中。目标创建、完成与系统路线确认迁入独立模块，保留主线同意、幂等、旧目标状态和任务历史；无 schema 或 HTTP 结构变化。

createGoals(db,{requireUser,clock,transaction,profile,approve}) 拥有 create/finish/approveRoute。create/finish 为单 SQL 写入；approveRoute 复用组合根 BEGIN IMMEDIATE，将创建新目标、暂停旧目标和系统画像/方案确认置于同一事务。profile/approve 是受控同步端口，仍由 systemRepository 拥有画像/提案存储。store 只保留兼容方法绑定，不再含 goals 写 SQL。

目标读取与计数继续归 reports 投影；完成任务不自动完成目标，目标切换/完成不写任务或账本。旧 paused/completed 转换与没有 proposalId 时的内部兼容行为保留。下一步自评写入等其余集中职责尚未迁出，不等于 M012 整体完成。

## M012-10 能力自评写入边界与 GitHub 参考（2026-10-23，优先于历史记录）

M012-10 已实现，待人工验收；M012 整体仍开发中。注册/手动自评和首次/后续系统评估统一使用 observations 模块，保持来源、时间、历史及真实能力/游戏经验分离；HTTP、schema v1–v5 和导出格式不变。

createObservations(db,{clock}) 独占 observations INSERT，暴露 selfReport/initialAssessment/followupAssessment，来源由方法固定。私有 append 先检查用户和所有新维度/整数值，再用 SAVEPOINT 多行追加，直接调用亦原子；注册、首次画像、复评版本沿用各自外层事务，出错不会提前提交外层状态。

store.createUser 与 assess 委托自评入口；systemRepository 的 saveAssessment/saveRevision 继续拥有画像/版本及其幂等和事务，委托同一 observations 模块写维度，不新增对外 AI/来源写入接口。每个工厂实例复用同一数据库连接，不持有投影缓存。模型 reason/答案仍保留原 JSON 容器，不把观察表当客观检测证明。

reports 仍只读最新/上一次自评，不改相同时间 rowid 排序；ledger 仍独占经验/币/练习。GitHub 参考见 SYSTEM_DESIGN 第 10 节，不作为替换架构或提前建设多人系统的理由。

## M012-11 个人数据导出与反馈边界（2026-10-23，优先于历史记录）

M012-11 已实现，待人工验收；M012 整体仍开发中。反馈写入和个人数据导出拆为独立模块，保持现有 HTTP、导出 version=1 和历史记录；新增反馈内部校验及导出一致性读取。

server/feedback/service.ts 的 createFeedback(db,{requireUser,clock}).create 拥有反馈校验与单条 INSERT，没有网络发送端口；历史查询继续归 reports 只读投影。store 保留 feedback 兼容方法。

server/data-export/service.ts 的 createDataExport(db,{clock}).read 拥有固定业务表清单与安全用户字段。先建立 SAVEPOINT 并读取用户以固定快照，再取其余业务表，成功 RELEASE，失败 ROLLBACK TO/RELEASE；兼容已有外层事务。动态 SQL 仅使用模块私有表名，不接收客户端表名。

数据导出不依赖报表等级，不做经济结算/模型调用/历史改写，也不读取凭证文件或认证表；保留旧 SELECT 字段和原行顺序。未来业务 schema 变化须显式审查导出清单。账户/会话仍在 store，后续 M012-12 处理；完整恢复仍归 M013。

## M012-12 身份与会话边界（2026-10-24，优先于历史记录）

M012-12 已实现，待人工验收；M012 整体仍开发中。单用户注册、密码验证、身份读取和会话创建/过期/撤销迁入 identity 模块，保持原 HTTP、凭证编码和 7 天会话规则，不新增改密、重置或恢复接口。

createIdentity(db,{clock,transaction,initialize}) 拥有 users/sessions 业务读写。注册在 BEGIN IMMEDIATE 内读取单用户状态、插入用户并调用 initialize(id,attributes)；组合根将 observations.selfReport 和 rewards.initializeDefaults 接入回调，失败全部回滚。回调在模块接线完成后才执行，不在工厂构造时运行。

store.ts 现在负责数据库生命周期、有序迁移、事务和领域模块接线，保留原 Store 方法。身份模块不写任务/经济/自评 SQL，只通过初始化回调协作；HTTP Cookie/CSRF/初始化口令/限流仍留在 app.ts。认证只读，不自动升级凭证；会话只保存摘要，退出只撤销当前会话。

本次不代表全部模块已可插拔；App.tsx 仍集中，systemRepository 中评估/天赋/路线等职责与跨模块契约还需复核。下一步 M012-13 明确剩余范围与集成证据，再决定 M012 退出；M013 备份恢复独立后续。

## M012-13 当前边界与剩余范围（2026-10-24，优先于历史记录）

本阶段交付跨模块契约证据与反向依赖修正，不改变 HTTP、schema、奖励、密码或会话规则。DomainError 直接取自 domain/error，store 保留同一类的兼容 re-export；app 与 SystemService 只以 type Store 引用组合接口。新增 AST 导入检查阻止服务端模块通过静态运行时 import 反向加载 store；此检查不等于完整插件依赖解析，也不覆盖动态 import/运行时注入。

| 入口 | 合理保留的职责 | 仍需处理的职责 | 后续范围 |
| --- | --- | --- | --- |
| store.ts | 连接生命周期、迁移、同步事务、模块接线、dashboard 只读组合；无业务写 SQL | Store 类型仍暴露完整 system 仓库，系统编排尚非最小端口 | M012-14 |
| app.ts（HTTP） | JSON/CSRF/认证、限流、Cookie、响应与错误映射、等级保护 | 单文件集中身份/系统/任务等路由，直接构造 SystemService；模块路由注册与最小依赖尚未分离 | M012-15 |
| systemRepository | 系统数据持久化、兼容查询 | 画像/问卷草稿/复评幂等、天赋挑战规则与事务、路线提案状态、消息、批次查询混在同一工厂；需按拥有者拆分及受控端口组合 | M012-14 |
| src/App.tsx | 入口加载、导航、响应式布局、错误呈现 | Auth、公共组件、各领域页面/表单、Report 与请求状态仍集中；残留手动 task/goal 表单虽无正常入口，HTTP 禁止契约必须继续保留 | M012-16 |

M012-14 优先拆评估/天赋生命周期，再复核路线与消息；保持首次/后续来源、原始抽签、同日挑战、路线同意与旧历史，避免一次重写全部仓库。当前 assessment 保存与完成提示、注册与欢迎/会话分别提交，故障时可能业务已成功但请求报错；本轮没有注入这些故障或将它们修复，后续应先明确重试/补偿契约再测试实现，不宣称所有系统操作已原子化。模型调用继续在 SQLite 事务外。

M012-15 按领域注册 HTTP 路由，保留中间件顺序、身份/CSRF/封印和错误响应；M012-16 按领域提取页面与状态，保留导航、服务端权威余额/等级及 401 清理。均不引入新玩法、插件加载器、微服务或多人系统。通知/更新/社交属于原计划后续，不要求在 M012 提前实现。

### M012 整体退出条件

1. 当前已实现业务的写入拥有者明确；store 仅接线，系统评估/天赋/路线写入由对应边界管理，跨域只用明确同步端口或受控只读投影。
2. HTTP 与前端按领域分离，新增一个功能不必修改所有旧模块；身份、错误、流式取消、等级封印与旧禁用接口契约保留。
3. 依赖可检查；关键跨域事务、重试、失败后恢复、认证/权限与重开持久化有测试。声明每项原子范围，不把单模块成功扩大为整个请求的原子承诺。
4. v1–v5 有序迁移、未知/缺号版本拒绝、历史保留测试通过；后续确需 schema 变化时追加版本。本轮无 schema 变化，不再做整库哈希或旧版比对。
5. 全量业务/类型/构建/格式/文档与必要浏览器回归通过，模块矩阵和限制同步，提供可运行预览；用户明确验收后才标已验收。

M012-13 满足本阶段自动交付条件，尚未满足以上第 1/2 项完整拆分及人工确认。最终契约收口为 M012-17，随后按原计划进入 M013。完整备份/账户恢复、审计观测是 M013；生产/HTTPS/部署验收是 M015，JSON 导出不能代替可恢复备份。受控第三方插件及禁用隔离属于 X005，当前没有插件运行时，不声称已验证禁用插件。

## M012 收尾与 M013 本地运维边界（2026-10-24，优先于此前待办）

按用户最新指令，之前 M012-14～17 不再作为后续多轮交接，合并本轮收尾。store 仅组合身份/目标/任务/结算/荣誉/自评/投影/导出等端口和数据库事务；system/repository.ts 只接线，实际写入分别在 assessment.ts、talent-repository.ts、routes.ts、messages.ts、scheduling.ts，profile.ts 是只读跨域系统投影。assessment 通过 observations 与消息端口同事务；天赋规则沿用共享定义。SystemService 仅依赖 system/dashboard/issueQuests/approveSystemRoute，不持有整个 Store 写入能力。

HTTP 拆分 http/contracts.ts（请求校验）、identity.ts、system.ts、growth.ts，app 保留安全/认证/等级中间件顺序、服务组合和错误映射。src/App.tsx 保留导航与壳；auth/Auth、ui/components、pages 下的成长/技能/成就/商店/报告/反馈/设置、WorkspaceModal 分域，useWorkspace 独立拥有登录/加载/轮询/请求互斥/401清理/提示状态。不可达旧手动 task/goal 表单代码已移除，服务器禁用契约保留；系统页继续委托已有 SystemConsole。

本轮 M012 的完成范围是当前单用户内置模块的写入拥有者、可检查依赖、路由/页面分域、事务/重试/迁移及回归；X005 第三方插件加载/禁用隔离、可配置职业/新游戏机制不是 M012 退出前提，仍属原长期计划。无需为未来抽象继续无限拆分。待自动回归与人工验收交付完成后，M012 状态为待人工验收，不能代用户标已验收。

M013 在 server/recovery/service.ts 与 sqlite_snapshot.py 实现一致性快照/加密/校验/新目录恢复；使用 Python 3.11+ 标准库进行内存 SQLite online backup/serialize，Node 执行 scrypt/AES-GCM，不引入第三方 Python 依赖，不产生临时明文库。脚本 scripts/recovery.ts 是本机管理入口，密码从遮蔽终端或显式 stdin 读取，不放命令参数/环境，不接入网页恢复权限。当前 schema v5、64 MiB 限制、无附件/模型密钥/密码重设/自动切库。

运行审计是数据库旁的脱敏 JSONL；管理审计在包/目标的父目录，尚非防篡改集中审计。/api/ready 是只读版本与核心表查询，health 保留原语义；不借此宣称磁盘可写/真实模型/生产可用。恢复写入失败保留现场，无删除/覆盖/自动回滚切换。M014 通过恢复后的真实 HTTP/页面与各模块全面回归收口，M015 暂不实施，下一阶段 AI 与长期记忆。

## A004 记忆边界（2026-10-24）

`server/memory/service.ts`拥有候选/确认/纠正/停用/删除、来源校验、数量限制、到期判断与上下文撤回；store仅组合，`server/http/memory.ts`接现有会话/同源保护。`src/memory/MemoryPanel.tsx`在设置中提供独立管理，系统对话提供入口；不把删除功能按等级封印。

AIProvider/百炼、流式传输及奖励账本沿用既有实现。SystemService按dialogue/assessment/tasks读取记忆，以带ID/kind/确认/有效期的结构化数据传入，系统指令明确它们是数据、推断仍是推断。评估/任务生成前后的token复核防止撤回期间保存旧结果。自动提取是独立best-effort请求，仅从本次完整对话的宿主原文提出候选；同步记账或异步模型失败均不改变已完成回复，迟到结果按generation拒绝。

当前采用最多40条生效项直接注入，没有嵌入、向量搜索、自动合并冲突或后台事实晋升。授权变化/到期会把旧消息排除出后续模型上下文，界面历史保留；任务/复盘上下文不发送旧AI画像的总结/理由原文，用户已确认的主线与历史数值仍保留。原始问答/当前消息继续是本次功能输入，不能把删除记忆解释为删除所有来源数据。已保存/已批准的结果不会自动重算；相同问卷的既有幂等缓存仍保持。

## A003 智能决策边界（2026-10-24）

`server/decision/contracts.ts`校验输入与模型输出，`repository.ts`拥有版本/归属/事务/幂等/成功次数，`service.ts`串联LV20、模型、结构校验、并发锁和二次权限复核；`http/decision.ts`接线到现有AIProvider，复用百炼90秒超时，不改密钥或协议。store仅组合。模型只获得本次input，不读取历史分析/聊天/长期记忆，不扩大现有授权，输出只用于保存分析而不写任务/账本/主线。

`src/decision/DecisionPage.tsx`在既有导航新增智能决策，封印逻辑沿用FEATURE_LEVELS.decision=20。页面分为条件编辑/私有记录、假设/未知、四维方案比较和条件性建议，支持输入快照/历史版本切换和修改条件重算。移动端表格局部横向滚动，正文不溢出；失败不重置表单，重试键与本次载荷绑定，避免网络丢回包重复生成。

UI明确AI输出/未实时核查/未执行，不提供应用按钮。无实时搜索、加权评分、自动择优、版本差异算法或跨案例记忆；真实质量待人工验收。独立3117预览只加载tests中的UUID合成库和模拟模型，--preview模式显示独立演示标记并预置LV20；生产app不注册夹具控制路由。

## A005 证据扫描与候选批准（2026-10-24）

server/weakness/snapshot.ts在SAVEPOINT读取同一快照，按用户时区精筛窗口、保留原证据ID和口径；repository.ts拥有快照/判断/候选及事务、请求键、额度、版本和归属；service.ts负责LV3/明确授权、模型结构与证据校验、记忆撤回复核和相关目标比较，候选批准调用原issueQuests而不是复制奖励规则。http/weakness.ts只接线。store组合模块。

src/weakness/WeaknessPanel.tsx放在成长报告的常规统计之后，分离“系统事实计数”“AI待核实观察”“替代解释”“候选任务”。允许接受/拒绝；接受只生成可审阅候选，批准才发布，具体内容从存储读取，客户端不能夹带任务替换。原常规报表仍是确定性统计，弱点扫描明确另行授权。

A004用途新增weakness，原三用途不自动扩大；每次扫描另勾选是否使用这类记忆，始终不读聊天。保留推断来源，严格令牌防止撤回/到期后新生成或批准旧候选；历史报告保留快照而不作索引再次送给模型。候选不改主线，只调整今天未完成系统任务，旧手动任务/已完成记录不被扫描模块重写；批准事务包含原批次/消息和候选状态。

当前仅结构与引用有效性验证，不证明AI语义与证据一致、因果关系或建议正确；无实测耗时/学习时段，不能据计划分钟/完成时间贴标签。原始观察/任务多于窗口上限则拒绝缩窗，不抽样后冒充全量；A001累计费用和A002人格/清理缺口仍保留。

## A001 模型配置与计量边界（2026-10-24）

server/ai/settings.ts负责严格非密钥配置校验/原子替换，server/ai/meter.ts负责独立SQLite用量记录与只读聚合；BailianClient在统一传输入口计量，不散落到决策/扫描/记忆/任务模块。owner-model读取本机配置并沿用原DPAPI凭证，凭证刷新不会重设模型参数。index给费用运维库独立路径，业务store不依赖费用库。

配置错误只禁用AI，任务/历史仍可用；计量失败仅警告、保持AI响应。网页只读费用汇总，本机管理CLI才能改模型/单价。阈值只用于提示，不进行配额预占/停机；既有每天成功次数限制继续原语义。四个既有百炼端点不支持任意URL，防止误发送凭证；可替换同协议模型，不宣称任意厂商/模型已实测兼容。

## 第二阶段剩余模块边界（2026-10-24，最新）

server/conversation拥有对话代/语气revision/归档与分页，messages负责原消息+元数据原子写。SystemService只拼接固定语气指令，并在模型返回及记忆提取返回后复核对话版本；memory.prompt只选当前代与既有授权截断后的消息，历史显示走独立只读接口，归档不连带改长期记忆。

server/growth-report拥有冻结快照与原子保存，复用weakness/captureSnapshot的当地日期和证据上限，再读取同截止点账本净值。GrowthReportService负责LV3/逐次同意/模型结构与证据/幂等/并发，源数据只在批准范围内；UI在既有ReportsPage分开显示确定性事实、待核实解读与未执行建议，不改变原即时统计。

server/tool-auth以严格discriminatedUnion固定两项工具，ToolService只允许模型复用用户选定参数提出申请；业务明细不进入规划请求。repository拥有一次性授权、期限/运行实例、状态/审计及事务；查询只读，候选复用与HTTP共享的WeaknessService，新增可选commit回调在模型返回后包住saveProposal和工具成功结果，使撤回/过期/故障无部分反馈或候选。无动态函数/SQL/进程/安装工具，也无奖励或主线写权限。

src/conversation、src/growth-report、src/tool-auth放在既有系统对话/成长报告内，沿用项目主题与移动布局。X003自主/等级人格进化、外部搜索/OS工具/插件运行时仍不属于第二阶段；本轮做的是已确认的三种表达语气和两项固定内置工具。

## G006 模块职责

server/achievements/streak.ts 为日历连续纯函数，报表与成就模块共用。成就 list 只读，kind=count 使用累计有效次数，kind=streak 使用当前连续作进度、历史最长作解锁条件。任务完成仍经原事务回调 refresh，撤销无需新增写入，即时读取最新有效完成。store 启动在单个事务内仅补认新增连续荣誉，失败关闭连接，普通 GET 不补发。个人称号仅从原 count 成就选择，不受新增连续成就顺序影响。

## G005 技能树配置职责

skills模块独占快照定义与自评进度的校验/写入；store只组合snapshot/save/history，HTTP只校验请求和既有权限，不暴露任意SQL或AI改树。DAG校验对所有节点检查引用与环，拓扑排序后显示；编辑按不可变skill key关联原进度。SkillsPage保留编辑时的版本和节点快照，失败保留输入；相同请求重试沿用requestKey，更改内容生成新key。多页冲突明确提示取消重开，不能静默合并覆盖。历史只读显示旧定义，不以旧配置覆盖当前等级。

## G005-02 职业探索边界

careers/catalog.ts冻结版本1探索模板和非认证说明，service拥有配置/选择历史，注入skills只读快照、身份、时钟和store事务。职业服务不依赖任务、奖励、记忆、AI或技能写入；模板条件不作为资格标准。CareersPage通过独立API读取当前等级计算进度，技能变化或窗口重新获得焦点时刷新；编辑保留打开时的配置与revision，冲突保留输入，不自动覆盖。新导航/接口同为LV10，隐藏职业本轮未接入。

## G005-03 隐藏探索模块

hidden-careers/catalog冻结v1透明条件，service只注入身份、只读技能snapshot、时钟与store事务，不依赖任务、账本、普通职业写入、聊天、长期记忆或AI。首次证据表与审计版本表分开；read只计算当前条件，check显式采集冻结证据并原子写版本。拒绝/恢复/激活为偏好快照，激活重新核对当前条件；重放先核对操作及规范化原请求，不能覆盖后来版本。

职业页默认为普通职业；隐藏入口挂载HiddenCareersPanel，有独立加载/失败状态，不额外创建普通路线入口。关联编辑保留打开时快照与revision，冲突保留输入；当前条件与首次证据并排可追溯，历史只查看。技能变化/窗口聚焦刷新只读状态，不暗中触发发现。所有条件可见，“隐藏”仅游戏叙事。
