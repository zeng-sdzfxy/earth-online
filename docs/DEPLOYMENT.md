# 本地运行、预览与服务器部署准备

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
