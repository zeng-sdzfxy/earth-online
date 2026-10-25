# 本地运行、预览与服务器部署准备

## 角色下方直接对话（2026-10-25，最新）

`npm run pet`默认显示角色和下方输入条，输入后Enter/↑发送；「连接」使用原密码，不注册，登录不会补发草稿，须再次发送。下方Enter发送，历史设置窗仍是Enter换行/Ctrl+Enter发送。本次带上文默认关闭、发送后复位；■停止。⋯或右键「聊天历史与设置」进入原完整历史/语气/归档辅助窗。不要按下方旧P004说明把辅助窗当唯一聊天入口。

回答是独立本地透明全息窗口，右上优先，右边放不下换左上，按工作区钳制，不能抢输入焦点，鼠标穿透；随拖动/大小/屏幕更新。默认进程仍一个Electron主进程，GPU/renderer及必要辅助窗为其子资源；不要将有效投影当垃圾进程误杀。隐藏/退出角色会停止其下方生成/隐藏投影，显示不补播旧消息。关闭历史设置窗口不打断角色输入，所有请求仍共享原聊天连接。

本轮仅客户端，无新依赖/业务接口/schema变更或真实模型调用，正式3000和统一3120保留不重启。退出重开临时聊天/任务会话分别重连，原业务库/历史/记忆/密钥保持；桌宠不具备网页端发布或修改任务等能力。`npm run pet:full-smoke`继续3140独立合成夹具，两进程测试已加入直接输入/真实Return事件/左右投影；每进程上限90秒以容纳新增完整流程，不是生产超时配置。

## P004 本机对话运行（2026-10-25）

启动仍`npm run pet`，角色右键/Shift+F10或托盘「互动与主系统→和她聊天」打开输入窗，点「连接对话」输入原密码，不重新注册，不在聊天中提供密码。聊天连接与任务提醒独立；退出桌宠后分别重连，登录/打开历史本身不调用模型。输入窗默认只发本次输入，勾选才附当前白龙最近12条，单次发送后清除勾选。Enter换行、Ctrl+Enter发送，停止生成/停止朗读独立；Escape生成中停止，否则关闭输入窗。

语气沿用主站三种设置；归档需二次确认，会同时开启主站和白龙新对话，保留历史与独立长期记忆。旧历史可分页查看但不可直接继续发送；重新选当前对话。费用显示原计量摘要，未知单价/提醒金额不填零或猜测，不按金额阻断AI。长回答全文保留，本机语音/桌宠气泡最多前240字，不是云端动漫音色。完整AI回复才自动朗读，窗口关闭或断开不读迟到回复。

主服务需重启加载新固定路由，仍原.data/earth-online.sqlite/schema9，不能换成测试库。桌宠配置只保留原位置/大小/开关/提醒元数据，不存聊天、密码或token；聊天保存在业务历史表，随原导出/M013备份恢复。没有安装/签名/更新或真实开机验收。

验证：`npm run pet:full-smoke`启动3140独立合成任务/聊天服务、原生两进程，全程不使用正式库或真实模型；语音写WAV、启动项stub。`python tests/pet_chat_layout.py`为520/390真实浏览器布局测试，使用stub桥接，不替代原生IPC验证，静态3141随脚本关闭。`node --import tsx tests/pet_chat_real.ts`是明确执行的一次真实模型合成验证，独立业务库/usage.sqlite，会产生真实调用费用，不纳入npm test。本轮只执行一次，未知计价，不代表账单准确度/语义质量验收。

2026-10-25尺寸选项：`npm run pet`后右键/菜单「桌宠大小」选择75/100/125/150%，`.data/pet/preferences.json` version1新增sizePercent，旧配置默认100；异常值回100，保存失败显示桌宠偏好提示。仅重启桌宠加载本次修复，无需重启3000/3120；重启会清除临时任务连接，原密码重新连接即可。位置与规范尺寸分别计算，拖动不累计增长，物理多屏DPI仍待验收。

## P003 本机语音/任务连接运行（2026-10-25）

新版仍`npm run pet`，本机需Windows自带System.Speech和已安装中文声线；当前检测Microsoft Huihui Desktop zh-CN，缺少时只显示气泡，不自动下载声线/调用外部服务。声音走默认音频设备，静音/停止可从面板/菜单操作；音色由Windows提供，不保证拟真动漫声线。

主服务需加载本轮代码以提供`/pet-connect`与`/api/pet/tasks/today`；已用原路径`.data/earth-online.sqlite`重启3000，schema仍9，未切库/改密钥。3120模拟保留。点击连接按钮在专用窗口输原密码，不重新注册、不在聊天提供密码；退出桌宠后内存会话失效，重开手动连接。正常启动没有主动说话/补播；可手动读一下，自动需满一小时且当地08–22、可见/非休息/非免打扰。

`.data/pet/preferences.json` version1兼容旧motionEnabled，新增voiceEnabled/remindersEnabled/dnd及reminderHistory lastAt/day/ids，不含任务标题/密码/token。原子保存失败可见并抑制自动提醒；位置/偏好不是业务M013备份内容。开机启动默认不改，仅菜单主动切换注册固定当前Electron路径+main.cjs；移动项目后需本人重新切换，实际开机尚未验证。

`npm run pet:full-smoke`自动启停3140独立合成服务、原生两个独立进程，语音只写WAV、启动项stub，不触碰正式库/真实启动设置；`tests/pet_connect_browser.py`配合with_server测试连接UI。测试产物在artifacts/p003与p001/native-*，清理确认已退出的本轮夹具/缓存，保留截图/日志/必要语音证据。实际预览与3000/3120保留。无生产部署、安装包、签名或自动更新。

## P002 动态桌宠本机偏好（2026-10-25）

启动仍npm run pet，无需重启主服务。角色左键/Enter/空格互动、拖动移动，右键/菜单/Shift+F10打开操作；托盘也可进入互动与主系统菜单。暂停动画保存在.data/pet/preferences.json（version=1、motionEnabled布尔），原子替换，重启保持；读损坏文件回默认开启，写失败界面明确提示。系统减少动画优先于本机动画开启，当前无声音/通知/自启动。

位置与动画偏好、Chromium缓存均为本机独立配置，不包含模型密钥/账号/账本，不在业务JSON/M013加密包中；丢失文件只影响桌宠位置/动画偏好。备份恢复正式业务不等于已恢复本机桌宠偏好。npm run pet:smoke使用独立artifacts目录，两进程验证后自行退出；为避免物理输入干扰，自动测试窗口鼠标穿透/等待不抢焦点，正常npm run pet不启用这些限制。闭眼和招手PNG随项目提供，无需运行时联网取素材或生成图片。

## P001 Windows 桌宠本地启动（2026-10-25）

在项目目录运行 `npm run pet`；主服务无需重启，仍为http://127.0.0.1:3000。窗口下方或系统托盘均可退出；隐藏用托盘显示或双击找回。重复运行只显示现有桌宠。该命令是本地开发预览，不是安装/部署；无开机启动、模型配置或登录资料写入。

首次环境需 `npm install`；Electron45.0.0运行时由官方包获取，首次启动可能额外下载约158MB压缩包。若下载器失败，不能用部分包或跳过SHA256校验冒充可运行；本机已从相同官方地址取得并校验运行时。独立安装包、签名、其他机器、离线分发与升级另行处理。

位置文件为 `.data/pet/position.json`（version/x/y），`.data/pet/chromium`保存运行缓存，均不加入Git。无正式SQLite接线，不进入业务JSON/M013备份；丢失位置文件只回默认主屏位置，不影响账号/成长数据。`npm run pet:smoke`使用artifacts/p001下全新独立目录，两次启动后自行退出，不停止正式服务；其离线/事件注入是合成测试，不能替代真实多屏和睡眠验收。高级隔离启动：`npm run pet -- --state-dir=D:/pet-test-state`，该目录仅作为桌宠运行目录，不填正式数据目录。

更新：2026-10-14。当前为部署准备说明，不代表已成功发布。实际脚本见 package.json，启动校验见 server/index.ts。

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
