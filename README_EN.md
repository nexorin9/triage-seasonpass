# Triage-SeasonPass — Emergency Triage Season Pass Trainer

An emergency triage judgment training game where nurses earn experience points (XP) by working through cases, unlocking increasingly difficult levels. The season pass progress bar visualizes personal growth, making triage skill improvement tangible.

## Features

- **Challenge Mode**: 20 progressively difficult case levels (Novice 5 → Junior 5 → Senior 5 → Expert 5), gradually advancing from basics to expert
- **Season Pass Progress System**: XP accumulation, level unlocking, visualized progress bar, star ratings upon completing each level
- **Multi-Dimensional Scoring**: Base score + time bonus + streak bonus, rewarding both speed and accuracy
- **Timed Challenges**: Each question has a time limit — the faster you answer correctly, the higher the bonus; auto-submit on timeout
- **Detailed Feedback**: Instant feedback after each submission — correct/incorrect, score breakdown (base/time bonus/streak bonus), triage rationale, and incorrect option analysis
- **Training Report**: Weakness analysis, score trend line chart, triage-level accuracy bar chart, comprehensive statistics
- **Season Pass**: Visualized progress across 20 checkpoints — clearly shows completed, challengeable, and locked status
- **LLM-Assisted Generation** (optional): AI-generated diverse case scenarios; falls back to a built-in library of 15 hardcoded cases for offline training when no API key is configured
- **Anonymous Usage**: No email registration required, local progress storage, ready to use immediately
- **Multi-Role Support**: Three roles — Nurse, Trainee, Intern — with independent training statistics
- **Admin Dashboard**: Case management (CRUD + LLM batch generation) and data statistics overview

## Quick Start (Development Mode)

```bash
# 1. Install backend dependencies
npm install

# 2. Install frontend dependencies
cd frontend && npm install && cd ..

# 3. Start dev servers (backend :3001 + frontend :5173)
#    Run in two terminals respectively:
#    Terminal 1: Backend
npm run dev
#    Terminal 2: Frontend
cd frontend && npm run dev
```

Open your browser and visit **http://localhost:5173** to start training.

> The frontend dev server automatically proxies `/api/*` requests to the backend at `localhost:3001`.

## Production Build & Deployment

```bash
# One-command full build (compile backend + build frontend)
npm run build

# Start production server (default port 3001, visit http://localhost:3001)
npm run start:prod
```

In production mode, the Express backend automatically serves the frontend build artifacts (`dist/public/`), so the full application is accessible on a single port.

### Environment Variables

Copy `.env.example` to `.env` and modify:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Backend port |
| `NODE_ENV` | `development` | Runtime mode (`production` enables static file serving) |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for development |
| `ADMIN_KEY` | None | Admin secret key (required, protects admin endpoints) |
| `OPENAI_API_KEY` | None | OpenAI API Key (optional, for AI-generated cases) |
| `ANTHROPIC_API_KEY` | None | Anthropic API Key (optional, for AI-generated cases) |

## Usage Guide

### Getting Started

1. **Login**: Enter a username, select a role (Nurse/Trainee/Intern), and enter the system
2. **View Season Pass**: See all 20 levels, current progress, and unlock conditions on the season pass page
3. **Start Challenging**: Pick an unlocked level and begin answering questions

### Challenge Rules

- Each level presents an emergency case scenario (chief complaint, vital signs, medical history, etc.)
- Choose the correct triage level from I/II/III/IV
- **Timer**: Each difficulty has a different time limit (TRAINEE 120s / JUNIOR 90s / SENIOR 60s / EXPERT 45s)
- Detailed feedback and score breakdown are displayed immediately after submission
- Star ratings are awarded upon level completion (based on accuracy)

### Scoring Rules

| Item | Description |
|------|-------------|
| **Base Score** | Correct answer earns the difficulty's base score (TRAINEE=100 / JUNIOR=200 / SENIOR=300 / EXPERT=500); incorrect = 0 |
| **Time Bonus** | Faster correct answers earn higher bonuses (up to 20/40/60/100 extra points for quick responses); no bonus on timeout |
| **Streak Bonus** | Accumulates after 2 consecutive correct answers (2x=+10 / 3x=+25 / 4x=+50 / 5x=+80 / 6x=+100 max); resets on wrong answer |

### Training Report

- View on the report page: total questions answered, accuracy rate, longest streak, average score, highest score
- Performance statistics by difficulty and triage level
- **Weakness Analysis**: Automatically identifies case categories with the lowest accuracy, highlighting specific areas for improvement
- **Trend Line Chart**: Score trends over training sessions
- **Print Report**: The report page supports direct printing or HTML export

## Technical Architecture

```
┌─────────────┐     API (/api/*)     ┌──────────────────┐
│  React Front │ ──────────────────→  │  Express Backend  │
│  (Vite + TS) │                     │  (TypeScript)     │
│              │ ←────────────────── │                  │
│  localhost   │     JSON Response    │  localhost:3001   │
│  :5173(dev)  │                     │                  │
└─────────────┘                      └──────────────────┘
        │                                    │
        │ Production Mode                    │
        │ (build merge)                      │
        ▼                                    ▼
┌─────────────────────────────────────────────────────┐
│              Single Port :3001                       │
│   Express serves API + Static Files (dist/public/)    │
└─────────────────────────────────────────────────────┘
```

### Core Modules

| Module | Path | Description |
|--------|------|-------------|
| **Scoring Engine** | `src/engine/scoring.ts` | Base score, time bonus, and streak bonus calculation logic |
| **Season Progress** | `src/engine/season.ts` | 20-level XP thresholds, unlock conditions, progress percentage |
| **Difficulty Levels** | `src/engine/case-template.ts` | 4-level difficulty configuration, complexity/completeness assessment |
| **Case Library** | `src/data/cases/` | 15 hardcoded emergency cases (covering all 4 difficulties) |
| **LLM Pipeline** | `src/llm/` | Client wrapper, prompt templates, case generation validation |
| **API Layer** | `src/api/` | Cases/Attempts/Season/Report/Admin routes |
| **Frontend** | `frontend/src/pages/` | Login/Dashboard/SeasonPass/Challenge/Report/Admin |

## Screenshots

> (Screenshots pending — PRs welcome to add UI screenshots)
>
> Suggested screenshot pages:
> - Dashboard overview
> - Season pass progress
> - Case challenge answering
> - Answer feedback and score
> - Training report
> - Admin dashboard

## Tech Stack

- **Backend**: Node.js + Express 5 + TypeScript 6
- **Frontend**: React 19 + TypeScript + Vite 8 + Recharts 3
- **Testing**: Jest 30 + Supertest
- **LLM Integration**: OpenAI / Anthropic API (optional)

## Directory Structure

```
triage-seasonpass/
├── src/                         # Backend source
│   ├── index.ts                # Express entry (route registration + static file serving)
│   ├── api/                    # API routes
│   │   ├── cases.ts           # Case CRUD
│   │   ├── attempts.ts        # Answer submission & scoring
│   │   ├── season.ts          # Season progress & leaderboard
│   │   ├── report.ts          # Training report
│   │   └── admin.ts           # Admin statistics
│   ├── engine/                 # Core logic
│   │   ├── scoring.ts         # Scoring engine
│   │   ├── season.ts          # Season progress system
│   │   └── case-template.ts   # Difficulty levels & templates
│   ├── llm/                    # LLM integration
│   │   ├── client.ts          # API client (OpenAI/Anthropic/Mock)
│   │   ├── prompts.ts         # Prompt templates
│   │   └── case-generator.ts  # Case generation pipeline
│   ├── data/cases/             # Hardcoded case library (15 cases)
│   └── types/                  # TypeScript shared types
├── frontend/                    # React frontend
│   └── src/
│       ├── pages/              # Login / Dashboard / SeasonPass / Challenge / Report / Admin
│       ├── components/         # Button / Card / Loading / ErrorBoundary / NetworkStatus / ProgressBar / Feedback
│       ├── services/           # API service layer (incl. Mock)
│       └── hooks/              # useAuth
├── dist/                       # Backend compiled output (gitignore)
├── dist/public/                # Frontend build artifacts (production mode, gitignore)
├── .env.example                # Environment variable template
├── tsconfig.json               # TypeScript configuration
├── jest.config.js              # Test configuration
└── package.json
```

## Development

```bash
# Install dependencies
npm install && cd frontend && npm install && cd ..

# Run tests (365 backend test cases)
npm test

# Start dev backend
npm run dev

# Start dev frontend (new terminal)
cd frontend && npm run dev
```

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
