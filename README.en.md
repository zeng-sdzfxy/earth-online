# Earth Online · 地球 Online

[中文](README.md) · English

> **System online. Welcome, protagonist.**

Earth Online brings the feeling of an AI comic or a fantasy system novel into everyday life. **You are the protagonist.** Write a main quest, complete real actions, earn EXP and system coins, and build a personal record of the abilities you are developing. An awakening, a promotion, or a chapter poster gives each milestone its own scene.

**Choose a goal → accept a quest → complete an action → earn rewards → revisit your growth.**

## Illustrated feature tour

Screenshots use isolated test data, the signed-out screen, or the standalone demo. Demo screens and earlier builds are identified below.

### 01 · Host sign-in

An animated city opens onto your command center. New players can answer 22 questions to establish an initial ability profile.

![Host sign-in](docs/images/login.png)

### 02 · Main quest · Write your own story

Enter a real goal and two to five tasks. Reorder them to preview the resulting chapters. A course, a thesis, or a 10K run can each become your main quest.

![Main quest · Write your own story](docs/images/main-quest.png)

### 03 · Quest desk · Earn rewards through action

Follow priority quests, weekly work, and side quests, or schedule your own tasks. Completions can earn EXP and system coins, and reversals follow the reward rules. AI can propose rewards for logged actions for you to confirm.

![Quest desk · Earn rewards through action](docs/images/commission-desk.png)

### 04 · Talent awakening · Discover a growth direction

Complete your ability assessment to unlock an awakening sequence. Talents have ranks and the sequence can be replayed. Talent bonuses apply to eligible game rewards, while ability assessments are tracked separately.

![Talent awakening · Discover a growth direction](docs/images/awakening.png)

### 05 · Talent promotion · Unlock the next rank through action

Start a promotion challenge, log actions on separate dates, and advance when you meet the stage requirements. Players without an initial awakening can unlock one through action. The screenshot shows a promotion from an earlier isolated test build.

![Talent promotion · Unlock the next rank through action](docs/images/talent-promotion.png)

### 06 · Ability codex and trials

Browse 48 fictional abilities across 12 families, see their targets and constraints, and try them in a simulated chamber.

![Ability codex and trials](docs/images/trial.png)

### 07 · Titles · Collect milestones

The 3197 demo shows a title unlock. The demo lets you unlock and equip titles and inspect their effects. Your profile in the main app collects your earned honors and achievements.

![Titles · Collect milestones](docs/images/titles.png)

### 08 · Achievements · Look back on milestones

From finishing a first task to accumulating completions and keeping a streak, qualifying actions unlock honors. The screenshot shows the achievement page for an isolated test account.

![Achievements · Look back on milestones](docs/images/achievements.png)

### 09 · Profile · Compare your starting point with today

The nine-area profile displays initial estimates, current scores, and practice EXP separately so you can see where you have put in the work.

![Desktop profile showing initial scores, current scores, and practice EXP for nine ability areas](docs/images/profile-desktop.png)

### 10 · System communications · Message your guide

Start a conversation, revisit earlier threads, and discuss actions or next steps. Model-powered features require local configuration and use your own conversation history.

![Desktop system communications with the session list on the left and the conversation and composer on the right](docs/images/system-dialogue-desktop.png)

### 11 · Chapter memories · Give your progress a cover

Use a credited action to settle a chapter. The goal, task, and completion record shape its poster. Download the PNG or revisit the original later.

![Chapter memories · Give your progress a cover](docs/images/chapter-memory.png)

### 12 · Reward shop · Give your effort a payoff

Spend earned system coins on rewards you set for yourself, like a movie night. The shop shows your balance, prices, and redemption history.

![Reward shop · Give your effort a payoff](docs/images/reward-shop.png)

### 13 · Expense ledger · See where your money goes

Record expenses, filter by month and category, and review category totals. The screenshot shows the demo layout.

![Expense ledger · See where your money goes](docs/images/expenses.png)

### 14 · Growth reports · See progress over time

Review actions and progress across a period. The screenshot shows the demo report. The main app uses your own account records.

![Growth reports · See progress over time](docs/images/growth-report.png)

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

If Earth Online is a world you would like to follow, give the repository a **Star**.
