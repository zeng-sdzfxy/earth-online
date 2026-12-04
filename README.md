# 地球 Online · Earth Online

中文 · [English](README.en.md)

**把现实目标拆成任务，做完一章，留下一张属于自己的海报。** 地球 Online 是一套以游戏章节组织日常行动的单用户成长应用。它把主线规划、任务、能力档案和系统对话放在同一个工作区，由你决定记录什么、如何推进。

![雨夜城市背景中的动态登录界面](docs/images/login.png)

## 可以做什么

| 模块 | 体验 |
| --- | --- |
| **人生主线** | 写下目标并排列任务，预览对应章节。结算后可回看章节回忆、下载 PNG，并继续下一章。 |
| **任务委托台** | 查阅优先任务、本周任务和支线，管理个人安排并登记已完成的行动。奖励按规则到账，完成操作支持撤销。 |
| **系统通讯** | 和系统对话，创建会话并回看历史。配置模型后可使用 AI 评估、行动评奖和建议。 |
| **个人档案** | 查看九项核心能力、初始评估与当前记录，以及游戏经验、觉醒和试炼。 |
| **记账与奖励** | 记录支出、查看月度分类汇总，用系统币兑换自己设置的奖励。 |

## 界面一览

| 任务委托台 | 章节回忆 |
| --- | --- |
| ![带有优先任务与筛选栏的委托台](docs/images/commission-desk.png) | ![包含本章行动、奖励和下一章的结算海报](docs/images/chapter-memory.png) |

| 手机端系统通讯 | 奖励商店 |
| --- | --- |
| <img src="docs/images/system-dialogue-mobile.png" alt="手机上的系统会话列表与聊天界面" width="245"> | ![带有奖励陈列卡与余额的商店界面](docs/images/reward-shop.png) |

配图使用隔离测试数据和未登录页面。

## 本地启动

需要 **Node.js 22.13.0 或更新版本**。克隆后在项目根目录运行：

```bash
npm ci
npm run dev
```

打开 [本机应用](http://127.0.0.1:3000/)，首次启动按提示创建宿主档案。数据默认存放在 `.data/`，应用默认监听 `127.0.0.1`。日常启停与备份见[本机使用手册](docs/LOCAL_USE.md)。

想先看无需账号的独立交互样片，可以运行以下命令，然后打开 [3197 样片](http://127.0.0.1:3197/)。

```bash
node --import tsx scripts/awakening-preview.ts
```

## 技术与数据

- 前端使用 React、TypeScript、Vite，动效使用 Canvas 和 Three.js。
- 服务端使用 Express 和 SQLite。任务奖励、兑换、章节结算和历史由服务端保存。
- 聊天、模型评估和 AI 评奖需要在本机另行配置模型。请将 API Key 留在本机凭证存储或环境变量中。配置和备份说明见[运行与部署](docs/DEPLOYMENT.md)。
- `.data/`、本地环境文件、SQLite 数据库和密钥文件已加入 Git 忽略规则。

## 开发与文档

```bash
npm run check
npm test
npm run build
```

[文档中心](docs/README.md) · [系统架构](docs/ARCHITECTURE.md) · [API](docs/API.md) · [数据库](docs/DATABASE.md) · [开发计划](docs/PLAN.md) · [验收与测试](docs/TEST_REPORT.md)
