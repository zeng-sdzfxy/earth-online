# 地球 Online

个人 AI 成长操作系统。2026-11-01 已按用户要求移除全部桌宠与专属语音功能，后续重新规划，见[停用与重开发记录](docs/PET_RETIREMENT.md)。核心成长、系统对话、任务、记忆与历史继续保留。

**当前主系统可本地操作。** 本次移除后229项业务测试、11项隔离浏览器流程及类型/构建/格式通过。运行 `npm run dev` 后访问 http://127.0.0.1:3000。请先阅读 [文档中心](docs/README.md)、[开发计划](docs/PLAN.md) 和 [当前进度](docs/PROGRESS.md)。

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
