# 系统架构与五年以上演进

## UI010 按句同步与去爆音（2026-10-27，开发中）

LiveReplyVoice按当前requestKey提取前240字符并切最多8段；OnlineSpeech共享ID/取消控制器串行合成、增量排队，renderer按音频时钟ACK当前段，投影显示同步。PCM保留8ms尾样本以平滑真正末端，首次淡入/句末淡出/取消先降增益，AudioContext在角色窗生命周期内复用，退出关闭。

## UI009 首片播放链路（2026-10-26）

Chelsie synthesizer追加可选AsyncIterable PCM流，同模型通过X-DashScope-SSE输出，不做额外OSS下载。HTTP在首片到达时写同源NDJSON；SpeechBridge增量解析而不arrayBuffer等待全部，OnlineSpeech逐片IPC，preload仅增加audio-pcm/audio-done。沙箱Web Audio按音频时钟连接16-bit LE/24kHz/单声道样本，首次实际时间线播放才ACK，done且所有音源结束才end；取消关上下文、停止所有source和迟到回调。旧Blob路径保持兼容，未扩展网络白名单或账号权限。

## UI008 在线语音（2026-10-26）

`server/speech/chelsie.ts` 隔离固定阿里云端点、只读凭证、安全音频下载/校验；`server/http/speech.ts` 管鉴权、同源、当前文字上限、去重与取消。默认使用基础千雪，不发送不受支持的表达指令。服务端生产 CSP 允许 self/blob 音频，renderer 不持有密钥或签名URL。

网页 `companion/online-voice.ts` 管单播放器、Blob释放、音量、停止和迟到抑制；原生 `speech-bridge.cjs` 使用独立 speech 临时会话，`online-speech.cjs` 管合成/取消，沙箱内 `online-audio.js` 播放并通过严格ACK报告真实生命周期。未连接/失败保留文字，本机语音只作明确选择的离线备选。启动、连接不合成，语音与任务写权限分开；在线语音费用尚未并入聊天用量。

## UI001–UI007 全息前端与受控操作（2026-10-26）

用户确认保留React19+Three.js。host-panel.ts是九项映射/评语/扫描时序的纯逻辑；HostOverview从现有Dashboard/SystemProfile显示真实身份/账本/荣誉，HologramView管理单次扫描/OrbitControls/减少动画/上下文丢失回退，holographic-scene只管网格/骨架/Shader/符文/粒子与资源释放。holographic-theme覆盖原菜单与面板外观，不改变路由或服务数据结构；旧anatomy原件保留，不为重构删除文件。

companion/Companion是独立网页悬浮任务界面；voice是可替换的本机语音适配器，第三方无配置不联网。server/companion/tasks保管有界10分钟候选，快照/拥有者/主线/预算校验后由原publisher批准执行；local-tasks保管持久随机提案、未来排期与改期事务，旧账本完成规则负责奖励。原生只增加固定网页任务入口、规范尺寸滚轮、置顶与投影同步，不扩大原聊天/提醒session白名单。

ConfirmDialog共享可访问确认、焦点/Escape/忙碌处理；conversation服务拥有归档删除与记忆来源断开，account-reset服务拥有密码/限流/短时会话nonce，store的窄resetAccount复用现有完整事务清除。所有危险写入仍鉴权/同源，不经AI自由文本执行。新功能没有数据库迁移，也不更换凭证/部署设置。

## P004 直接输入与独立回答投影（2026-10-25）

index/inline-renderer在原角色窗下方提供默认可见输入，独立prepare锁防止读取会话状态期间重复提交；Enter显式提交，isComposing/keyCode229不提交，生成中允许编辑新草稿但不排队。初次连接保留输入并要求本人再次发送；单次上下文复位。原chat-window控制器接受请求owner，所有入口共用同一独立聊天session/并发锁/取消/重试，辅助窗口关闭不影响角色owner。主窗口隐藏/退出取消其请求，防迟到声音或幽灵投影。

reply-window是独立透明、不可聚焦、alwaysOnTop且鼠标穿透的本地沙箱窗口，懒创建、隐藏后不补播；reply-layout按屏幕workArea/DIP和规范比例计算右上优先/左上回退/边界钳制，跟随拖动与尺寸变化，不扩大角色透明矩形，也不使用原生回读尺寸累积放大。投影只有只读订阅、严格CSP/禁止导航弹窗，纯textContent；生成/未完成/完整AI/本机提示分开标记。主窗reaction留作屏幕阅读器文本，视觉回答只在上方投影，不恢复旧面板。

流式完整才保存/朗读，长回复保留原始全文用于历史与超长提示，语音/投影前240字；本机点击和只读任务提醒仍用同一投影显示，保存错误仍可见。角色下方输入未增加任何后端任务、记忆、工具能力；3000/3120无需重启。

## P004 白龙对话边界（2026-10-25）

chat-window.cjs管理本地沙箱输入窗、关闭/停止/重开与回调；专用chat-preload只暴露固定act/onEvent，主进程逐次核对chat窗口、本地URL和mainFrame。chat-renderer以textContent呈现模型/历史，禁止HTML解释，CSP禁止renderer联网；窗口只有本人右键/托盘打开，不恢复常驻面板。

ChatBridge复用TaskBridge的固定登录窗口框架，但purpose=chat采用独立非persist session、登录页/验证路径及网络白名单；永不允许任务/记忆/system/command，任务会话白名单没有新增聊天接口。登录页无preload，Cookie不交给本地renderer。主进程流式解析完成标记，失败/取消/关闭/撤回抑制迟到声音与结果；关闭立即重开由窗口closed事件后重建，退出时不重开。朗读仅完整回答前240字，全文留在聊天窗。

server/pet/chat.ts使用最小Store依赖，不调用SystemService.command，不取dashboard/profile/memories/工具；模型只见当前text及单次勾选的当前白龙recentMessages。复用conversations语气/revision/归档、现有BailianProvider用量计量和system_messages历史；chat-repository按pet-user/pet-ai隔离历史/上下文。主站最近上下文排除白龙来源，避免跨用途混入。schema9不迁移，没有第二套聊天文件或账本；主站全部历史/导出/备份保留。

本进程有限时幂等缓存保护重复提交与失败重试；重启未知retry拒绝，不承诺持久全局exactly-once。上游已接收内容/费用不能撤回；非流式provider取消只抑制迟到，不保证停止上游计算。主动提醒保留P003独立时段/冷却/权限，P005更新不在本轮。

## P003 本机语音与最小任务连接（2026-10-25）

motion-model.js纯网格变形同时用于实际WebGL和测试；mesh.js以30fps上限变形立绘，停播/隐藏取消RAF，WebGL不可用回退本地img。renderer仅接收固定语音事件/脱敏状态，不接触任务列表或认证Cookie；语音口型跟随start/end，可取消。固定IPC与主frame/本地URL校验继续存在。

speech.cjs创建隐藏WindowsPowerShell运行固定speech.ps1，System.Speech选择安装的中文声线，纯文本经UTF-8 stdin JSON发送，不经shell/SSML，不访问网络或麦克风。替换/停止会终止旧子进程并忽略迟到事件，失败/静音保留文字。测试通过RenderPath写WAV，正常才输出默认音频设备。

task-bridge.cjs专用非持久Electron session隔离原账号连接，固定127.0.0.1:3000页面/接口白名单、权限全拒、远程页无preload。server/pet/tasks.ts只查最小今日id/title投影，不引入新账本/数据库/凭证。companion.cjs与reminders.cjs管理08–22/小时冷却/日内去重与epoch中断，隐藏/休息/离线/睡眠/撤回的迟到读取不播报；先保存去重元数据，失败关闭主动播报。标题只存在读取/本机气泡与语音内存，不写偏好。

preferences包含motionEnabled/voiceEnabled/remindersEnabled/dnd和lastAt/day/ids，位置与缓存仍独立于业务备份。启动选项固定Electron路径+脚本参数，仅用户主动菜单触发setLoginItemSettings；默认只读状态，无安装/签名/更新服务。以下P001/P002内容是历史边界，当前新增任务单一用途按本节；不扩展聊天/长期记忆或自由AI权限。

## P002 动画/交互边界（2026-10-25）

interaction.js是浏览器与测试共用的纯状态机；单个可取消定时器驱动眨眼/短回应，CSS处理轻微呼吸/姿态，隐藏/减少动画/暂停控制调度，不排队补播。renderer指针捕获与6DIP阈值区分点击/拖动，controls.cjs DragSession只接主进程真实光标，renderer无坐标/任意URL接口；失焦/隐藏/超时结束并投影回工作区。

主进程保持发送主frame/本地URL验证和动作白名单；preload仅固定动作、状态、去掉Electron事件对象的状态/固定命令订阅。原生菜单固定打开正式浏览器路由，身份和等级仍由既有系统裁决，客户端不读取业务详情/聊天/记忆、不复制凭证/账本。preferences.json只存本机动画开关，错误反馈不阻断基础互动，业务schema/API不变。P004另行授权数据/对话，P003提醒与自启动、P005更新未因本轮接入。

## P001 原生桌宠边界（2026-10-25）

新增desktop/pet独立Electron入口，本地静态渲染器通过sandbox/contextIsolation隔离，preload只暴露固定动作和状态；主进程核验发送主frame及本地URL，拒绝任意动作、导航、弹窗和权限请求。只固定轮询127.0.0.1:3000/api/health（超时、无凭证、不跟随重定向），打开浏览器也固定正式入口；不加载远程主站到有preload的窗口。业务API、模型、SQLite、schema v9及各授权服务均未改动。

policy.cjs集中DIP坐标/工作区最近投影、位置文件解码与动作白名单；Windows分数缩放增加边界留量以容纳原生取整。位置与Chromium缓存独立于业务持久化，单实例/托盘/显示器事件/resume由主进程管理。未来P004仍必须复用业务会话与逐用途权限，当前健康状态连接不等于已接入授权业务。设计与官方依据见[ADR002](adr/002-windows-pet.md)。

更新：2026-10-14。区分当前实现与目标架构。需求参见 F059，任务 M012。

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
