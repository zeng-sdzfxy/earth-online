# 地球 Online

个人 AI 成长操作系统，按核心成长 → AI → 桌宠 → 游戏化扩展 → 多人系统逐步建设。

**当前核心版本可本地操作，尚未整体验收或上线。** 类型检查、构建、8 项自动测试和 12 类浏览器操作通过。运行 `npm run dev` 后访问 http://127.0.0.1:3000。请先阅读 [文档中心](docs/README.md)、[开发计划](docs/PLAN.md) 和 [当前进度](docs/PROGRESS.md)。

## 文档

- [完整需求（63 项）](docs/REQUIREMENTS.md)
- [功能状态](docs/FEATURE_LIST.md)
- [系统架构](docs/ARCHITECTURE.md)
- [数据库](docs/DATABASE.md)
- [API](docs/API.md)
- [开发规则](docs/DEVELOPMENT_RULE.md)
- [验收手册](docs/ACCEPTANCE.md)
- [测试证据](docs/TEST_REPORT.md)
- [运行与部署](docs/DEPLOYMENT.md)
- [变更日志](docs/CHANGELOG.md)

## 运行准备

Node≥22.13.0，执行 npm ci。运行前阅读 AGENTS.md 和相关计划。命令：npm run check、npm test、npm run build、npm run dev。默认本地端口 3000，数据在服务器 .data 中。详细要求与当前限制见部署文档。
