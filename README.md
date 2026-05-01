# Triage-SeasonPass — 急诊分诊闯关季票训练器

急诊分诊判断训练闯关游戏，护士通过病例闯关积累经验值（XP），解锁更高难度关卡。季票进度条可视化个人成长轨迹，让分诊技能提升看得见。

## 功能特性

- **闯关模式**：20 个难度递进的病例关卡（新手 5 关 → 初级 5 关 → 高级 5 关 → 专家 5 关），从基础到专家逐步挑战
- **季票进度系统**：XP 累积、等级解锁、进度条可视化，每个关卡完成有星级评价
- **多维计分**：基础分 + 时间奖励 + 连胜加分，激励又快又准
- **计时挑战**：每题限时作答，时间越短奖励越高，超时自动提交
- **详细反馈**：每道题提交后立即显示对错、得分明细（基础分/时间奖励/连胜奖励）、分诊依据解释、错误选项辨析
- **训练报告**：薄弱环节分析、分数趋势折线图、分诊级别正确率柱状图、综合统计
- **季票通行证**：20 关节点可视化进度，已通关/可挑战/锁定状态一目了然
- **LLM 辅助生成**（可选）：使用 AI 生成多样化病例场景；未配置 API Key 时自动使用内置 15 例硬编码病例库离线训练
- **匿名使用**：无需邮箱注册，本地存储进度，即开即用
- **多角色支持**：护士、进修生、实习生三种身份，训练数据独立统计
- **管理员后台**：病例管理（增删改查 + LLM 批量生成）、数据统计大盘

## 快速开始（开发模式）

```bash
# 1. 安装后端依赖
npm install

# 2. 安装前端依赖
cd frontend && npm install && cd ..

# 3. 启动开发服务器（后端 :3001 + 前端 :5173 同时启动）
#    开两个终端分别运行：
#    终端 1：后端
npm run dev
#    终端 2：前端
cd frontend && npm run dev
```

打开浏览器访问 **http://localhost:5173** 即可开始训练。

> 前端开发服务器会自动将 `/api/*` 请求代理到后端 `localhost:3001`。

## 生产构建与部署

```bash
# 一键全量构建（编译后端 + 构建前端）
npm run build

# 启动生产服务器（默认端口 3001，访问 http://localhost:3001）
npm run start:prod
```

生产模式下，Express 后端自动托管前端构建产物（`dist/public/`），访问单一端口即可使用完整应用。

### 环境变量配置

复制 `.env.example` 为 `.env` 并修改：

```bash
cp .env.example .env
```

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3001` | 后端端口 |
| `NODE_ENV` | `development` | 运行模式（production 启用静态文件服务） |
| `CORS_ORIGIN` | `http://localhost:5173` | 开发环境 CORS 允许源 |
| `ADMIN_KEY` | 无 | 管理员密钥（必填，用于保护管理接口） |
| `OPENAI_API_KEY` | 无 | OpenAI API Key（可选，用于 AI 生成病例） |
| `ANTHROPIC_API_KEY` | 无 | Anthropic API Key（可选，用于 AI 生成病例） |

## 使用指南

### 新手入门

1. **登录**：输入用户名，选择角色（护士/进修生/实习生），即可进入系统
2. **查看季票**：在季票页面查看全部 20 个关卡、当前进度和解锁条件
3. **开始闯关**：从已解锁的关卡中选择一个，开始答题

### 闯关规则

- 每个关卡呈现一个急诊病例场景（主诉、生命体征、病史等）
- 从 I/II/III/IV 四个分诊级别中选择正确答案
- **计时器**：各难度限时不同（TRAINEE 120s / JUNIOR 90s / SENIOR 60s / EXPERT 45s）
- 提交后立即获得详细反馈和得分明细
- 关卡通关后会获得星级评价（基于正确率）

### 计分规则

| 项目 | 说明 |
|------|------|
| **基础分** | 答对获得该难度基础分（TRAINEE=100 / JUNIOR=200 / SENIOR=300 / EXPERT=500），答错为 0 |
| **时间奖励** | 答对越快奖励越高（极速答题可获得最高 20/40/60/100 额外分），超时无奖励 |
| **连胜奖励** | 连续答对 2 题开始累加（2连+10 / 3连+25 / 4连+50 / 5连+80 / 6连+100 封顶），答错中断 |

### 训练报告

- 在报告页面查看：总答题数、正确率、最高连胜、平均分、最高分
- 各难度/分诊级别表现统计
- **薄弱环节分析**：自动识别正确率最低的病例类别，标注具体需要加强的方向
- **趋势折线图**：训练分数的变化趋势
- **打印报告**：报告页面可直接打印或导出为 HTML

## 技术架构

```
┌─────────────┐     API (/api/*)     ┌──────────────────┐
│  React 前端  │ ──────────────────→  │  Express 后端     │
│  (Vite + TS) │                     │  (TypeScript)     │
│              │ ←────────────────── │                  │
│  localhost   │     JSON Response    │  localhost:3001   │
│  :5173(dev)  │                     │                  │
└─────────────┘                      └──────────────────┘
        │                                    │
        │ 生产模式                           │
        │ (build合并)                        │
        ▼                                    ▼
┌─────────────────────────────────────────────────────┐
│             单一端口 :3001                           │
│   Express 托管 API + 静态文件 (dist/public/)          │
└─────────────────────────────────────────────────────┘
```

### 核心模块

| 模块 | 路径 | 说明 |
|------|------|------|
| **计分引擎** | `src/engine/scoring.ts` | 基础分、时间奖励、连胜奖励的计算逻辑 |
| **赛季进度** | `src/engine/season.ts` | 20 关 XP 阈值、解锁条件、进度百分比 |
| **难度分级** | `src/engine/case-template.ts` | 4 级难度配置、复杂度/完整性评估 |
| **病例库** | `src/data/cases/` | 15 例硬编码急诊病例（覆盖 4 难度） |
| **LLM 管线** | `src/llm/` | 客户端封装、提示词模板、病例生成验证 |
| **API 层** | `src/api/` | Cases/Attempts/Season/Report/Admin 路由 |
| **前端** | `frontend/src/pages/` | Login/Dashboard/SeasonPass/Challenge/Report/Admin |

## 截图

> （截图待补充 — 欢迎提交 PR 添加界面截图）
>
> 可添加的截图页面：
> - 仪表盘概览
> - 季票通行证进度
> - 病例闯关答题
> - 答题反馈与得分
> - 训练报告
> - 管理员后台

## 技术栈

- **后端**：Node.js + Express 5 + TypeScript 6
- **前端**：React 19 + TypeScript + Vite 8 + Recharts 3
- **测试**：Jest 30 + Supertest
- **LLM 集成**：OpenAI / Anthropic API（可选）

## 目录结构

```
triage-seasonpass/
├── src/                         # 后端源码
│   ├── index.ts                # Express 入口（路由注册 + 静态文件服务）
│   ├── api/                    # API 路由
│   │   ├── cases.ts           # 病例 CRUD
│   │   ├── attempts.ts        # 答题提交与计分
│   │   ├── season.ts          # 赛季进度与排行榜
│   │   ├── report.ts          # 训练报告
│   │   └── admin.ts           # 管理统计
│   ├── engine/                 # 核心逻辑
│   │   ├── scoring.ts         # 计分引擎
│   │   ├── season.ts          # 赛季进度系统
│   │   └── case-template.ts   # 难度分级与模板
│   ├── llm/                    # LLM 集成
│   │   ├── client.ts          # API 客户端（OpenAI/Anthropic/Mock）
│   │   ├── prompts.ts         # 提示词模板
│   │   └── case-generator.ts  # 病例生成管线
│   ├── data/cases/             # 硬编码病例库（15 例）
│   └── types/                  # TypeScript 共享类型
├── frontend/                    # React 前端
│   └── src/
│       ├── pages/              # Login / Dashboard / SeasonPass / Challenge / Report / Admin
│       ├── components/         # Button / Card / Loading / ErrorBoundary / NetworkStatus / ProgressBar / Feedback
│       ├── services/           # API 服务层（含 Mock）
│       └── hooks/              # useAuth
├── dist/                       # 后端编译输出（gitignore）
├── dist/public/                # 前端构建产物（生产模式，gitignore）
├── .env.example                # 环境变量模板
├── tsconfig.json               # TypeScript 配置
├── jest.config.js              # 测试配置
└── package.json
```

## 开发

```bash
# 安装依赖
npm install && cd frontend && npm install && cd ..

# 运行测试（后端 365 个测试用例）
npm test

# 启动开发后端
npm run dev

# 启动开发前端（新终端）
cd frontend && npm run dev
```

## 许可证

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
