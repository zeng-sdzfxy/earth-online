# 测试报告与证据

更新：2026-10-14。此文档记录实际运行，不将测试计划视为通过。

## 1. 环境

- Windows / PowerShell，工作区 D:/地球online。
- Node v22.19.0，npm 10.9.3，Git 2.53.0.windows.1。
- 项目 TypeScript + tsx + Node test runner，SQLite 内存库。
- Node 输出 SQLite experimental 提示；当前测试未因该提示失败。

## 2. 最近实际结果

| 命令 | 结果 | 范围 |
| --- | --- | --- |
| node --experimental-strip-types --test tests/domain.test.ts（实现前） | 失败 | 缺 store 模块，确认测试先于实现 |
| node --experimental-strip-types --test tests/domain.test.ts（实现后） | 通过 7/7 | 领域不变量 |
| npm run check | 通过 | TypeScript 无错误 |
| npm test | 通过 8/8，0 失败 | 7 领域 + 1 HTTP 集成 |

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

- 完整界面、初始化动画、弹窗、移动布局、键盘和用户人工操作。
- 生产构建、静态资源、Secure Cookie 与 HTTPS 反向代理。
- 服务重启文件持久化、备份恢复、旧 schema 升级。
- 等级所有边界、技能前置、归档、无效自评、成就边界完整测试。
- 真正并发与大数据性能、夏令时、多时区复杂日程。
- 客户端兑换请求结果未知时原 key 重试。
- AI、桌宠、更新、社交和模拟器，均未实现。

## 5. 文档任务验证

已执行 `node scripts/check-docs.mjs`，退出 0：13 份必需文档存在，F001–F063 在需求章节、功能状态行和验收矩阵行全部匹配，本地 Markdown 链接有效。脚本另检查文档冲突标记。`git diff --check` 无报错；新文件提交前另执行 staged 检查，避免未跟踪文件未被该命令覆盖。

## 6. 后续测试计划

界面任务：type check → unit/API → build → 本地健康检查 → 独立测试数据库浏览器流程 → 桌面/移动截图 → 正式空库入口 → H01–H06 用户验收。

发布任务：使用旧数据迁移、生产模式、HTTPS、权限、持久化与恢复演练；记录硬件和样本数后再比较 P95/RPO/RTO 目标。
