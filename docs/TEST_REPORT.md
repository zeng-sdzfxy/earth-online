# 测试报告与证据

更新：2026-10-14。此文档记录实际运行，不将测试计划视为通过。

## 1. 环境

- Windows / PowerShell，工作区 D:/地球online。
- Node v22.19.0，npm 10.9.3，Git 2.53.0.windows.1。
- 项目 TypeScript + tsx + Node test runner，SQLite 内存库。
- Node 输出 SQLite experimental 提示；当前测试未因该提示失败。

## 2. 最近实际结果

### 最新阶段核验（2026-10-14，优先于下方旧基线）

- 本次 `npm run check` 退出 0；`npm test` 16 项、16 通过、0 失败；`npm run build` 退出 0。
- 新测试覆盖初始评估、一次觉醒、失败不造分、等级与迁移、任务去重与天赋奖励、调整保留完成、过日不发奖、08:00 时区、路线批准/拒绝与过期确认。
- 构建有 Hologram 约 550 kB 延迟加载块大小提示；不是错误，性能优化待评估。
- 已有 system-browser/result.json 为隔离模拟传输：12 类流程通过，页面异常 0。它没有覆盖最新主线复盘 UI，下一会话补测；不是本次重新运行浏览器的结果。
- 百炼北京 deepseek-v4.1-flash 一次真实连接已成功；不代表用户问答评估质量已验收。3000 健康请求成功，但后端仍较早版本。
- 本次文档修改前覆盖检查通过；修改后另行检查。完整交接见 [HANDOFF.md](HANDOFF.md)。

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
