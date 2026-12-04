# Earth Online · 地球 Online

[中文](README.md) · English

**Turn real-life goals into quests, then keep a poster for each chapter you finish.** Earth Online is a single-user personal growth application with game-inspired chapters. Plan goals, track actions, review your progress, and talk to the system in one workspace.

![The sign-in screen against an animated city at night](docs/images/login.png)

## Features

| Area | What you can do |
| --- | --- |
| **Life chapters** | Write a goal, order its tasks, and preview the resulting chapters. After settlement, revisit the chapter memory, download its PNG poster, and continue to the next chapter. |
| **Quest desk** | See priority, weekly, and side quests, manage your own schedule, and record completed actions. Rewards follow the task rules, and task completion can be undone. |
| **System conversations** | Start a new conversation and revisit previous ones. A configured model enables AI assessments, action reviews, and suggestions. |
| **Personal profile** | Review nine core ability areas, initial and current assessments, game experience, awakenings, and simulated trials. |
| **Expenses and rewards** | Record spending, review monthly category totals, and use earned coins to redeem rewards you set for yourself. |

## Screenshots

| Quest desk | Chapter memory |
| --- | --- |
| ![Quest desk with a priority task and filters](docs/images/commission-desk.png) | ![Chapter poster with the completed action, rewards, and next chapter](docs/images/chapter-memory.png) |

| Mobile conversations | Reward shop |
| --- | --- |
| <img src="docs/images/system-dialogue-mobile.png" alt="Conversation history and messages on a phone" width="245"> | ![Reward shop with item cards and the current coin balance](docs/images/reward-shop.png) |

Screenshots use isolated test data or show the signed-out screen.

## Run locally

Install **Node.js 22.13.0 or later**. After cloning the repository, run these commands from its root:

```bash
npm ci
npm run dev
```

Open the [local application](http://127.0.0.1:3000/) and create a profile on first launch. Data is stored under `.data/` by default, and the server binds to `127.0.0.1`. The [local operations manual](docs/LOCAL_USE.md) covers startup, shutdown, and backups.

To explore the standalone interactive demo without an account, run the command below and open the [demo on port 3197](http://127.0.0.1:3197/).

```bash
node --import tsx scripts/awakening-preview.ts
```

## Stack and data

- The frontend uses React, TypeScript, and Vite, with Canvas and Three.js for animation.
- Express and SQLite handle server-side persistence for tasks, rewards, chapter reports, and history.
- Chat, model assessments, and AI reward reviews require a locally configured model. Keep API keys in local credential storage or environment variables. See the [deployment guide](docs/DEPLOYMENT.md) for configuration and backup details.
- Git ignores `.data/`, environment files, SQLite databases, and credential files.

## Development

```bash
npm run check
npm test
npm run build
```

Most engineering documentation is currently in Chinese. [Documentation index](docs/README.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Database](docs/DATABASE.md) · [Roadmap](docs/PLAN.md) · [Test results](docs/TEST_REPORT.md)
