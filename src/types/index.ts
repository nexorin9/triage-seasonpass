// ============ Enums ============

export enum Difficulty {
  TRAINEE = 'TRAINEE',
  JUNIOR = 'JUNIOR',
  SENIOR = 'SENIOR',
  EXPERT = 'EXPERT',
}

export enum TriageLevel {
  I = 'I',   // 复苏/即刻（Resuscitation）
  II = 'II', // 危急/10分钟内（Emergent）
  III = 'III', // 紧急/30分钟内（Urgent）
  IV = 'IV',  // 非紧急/可等待（Non-urgent）
}

export enum UserRole {
  NURSE = 'NURSE',
  INTERN = 'INTERN',
  TRAINEE = 'TRAINEE',
  DOCTOR = 'DOCTOR',
}

// ============ Case Types ============

export interface CaseOption {
  id: string;
  label: string;        // 选项标签如 "I级（复苏）"
  triageLevel: TriageLevel;
  description: string;  // 选项详细描述
}

export interface Case {
  id: string;
  title: string;
  description: string;        // 主诉 + 场景描述
  chiefComplaint: string;     // 主诉
  vitals: VitalSigns;         // 生命体征
  medicalHistory?: string;    // 病史
  difficulty: Difficulty;
  triageLevel: TriageLevel;   // 正确答案的分诊级别
  options: CaseOption[];
  correctOptionId: string;    // 正确选项 ID
  explanation: string;        // 解释
  tags: string[];             // 标签（如 "胸痛", "发热", "外伤"）
  timeLimit: number;          // 限时（秒）
  createdAt: Date;
}

export interface VitalSigns {
  temperature?: string;   // 体温（℃）
  heartRate?: string;     // 心率（次/分）
  bloodPressure?: string; // 血压（mmHg）
  respiratoryRate?: string; // 呼吸频率（次/分）
  oxygenSaturation?: string; // 血氧饱和度（%）
  consciousness?: string; // 神志
}

// ============ Attempt Types ============

export interface Attempt {
  id: string;
  caseId: string;
  userId: string;
  selectedOptionId: string;
  correct: boolean;
  baseScore: number;
  timeBonus: number;
  streakBonus: number;
  totalScore: number;
  timeSpent: number;     // 用时（秒）
  difficulty: Difficulty;
  timestamp: Date;
}

// ============ Season Types ============

export interface SeasonLevel {
  id: number;            // 关卡编号 1-20
  name: string;          // 关卡名称
  description: string;
  requiredXp: number;    // 解锁所需 XP
  requiredPreviousCompleted: boolean; // 是否需要前一关完成
  difficulty: Difficulty;
  caseCount: number;     // 本关病例数
  reward?: Reward;
}

export interface Reward {
  type: 'badge' | 'title' | 'theme' | 'xp_boost';
  name: string;
  description: string;
  icon?: string;
}

export interface Season {
  id: string;
  name: string;
  description: string;
  levels: SeasonLevel[];
  xpThresholds: number[];     // 每级XP阈值
  totalXpRequired: number;    // 满级所需总XP
  rewards: Reward[];
  startDate: Date;
  endDate: Date;
  isActive: boolean;
}

// ============ User Progress Types ============

export interface UserProgress {
  userId: string;
  userName: string;
  role: UserRole;
  totalXp: number;
  currentLevel: number;
  currentSeasonLevel: number;  // 当前闯关关卡
  completedCaseIds: string[];
  streak: number;
  highestStreak: number;
  attemptIds: string[];
  totalAttempts: number;
  correctAttempts: number;
  joinedAt: Date;
  lastActiveAt: Date;
}

// ============ API Types ============

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface SubmitAttemptRequest {
  caseId: string;
  selectedOptionId: string;
  timeSpent: number;  // 用时（秒）
}

export interface SubmitAttemptResponse {
  correct: boolean;
  totalScore: number;
  breakdown: {
    baseScore: number;
    timeBonus: number;
    streakBonus: number;
  };
  correctOptionId: string;
  explanation: string;
  levelUp: boolean;
  newLevel?: number;
  streak: number;
}

export interface SeasonProgressResponse {
  seasonId: string;
  seasonName: string;
  totalXp: number;
  totalXpRequired: number;
  progressPercent: number;
  currentLevel: number;
  currentSeasonLevel: number;
  totalLevels: number;
  unlockedLevels: number[];
  completedLevels: number[];
  lockedLevels: number[];
  estimatedRemaining: number; // 预估剩余题数
}

export interface ReportResponse {
  user: {
    name: string;
    role: UserRole;
    joinedDays: number;
  };
  stats: {
    totalCases: number;
    correctRate: number;
    averageScore: number;
    highestScore: number;
    totalXp: number;
    currentLevel: number;
    highestStreak: number;
    averageTime: number;
  };
  byDifficulty: Record<Difficulty, {
    total: number;
    correct: number;
    correctRate: number;
    averageScore: number;
  }>;
  byTriageLevel: Record<TriageLevel, {
    total: number;
    correct: number;
    correctRate: number;
  }>;
  weakCategories: Array<{
    category: string;
    correctRate: number;
    suggestion: string;
  }>;
  trend: Array<{
    date: string;
    score: number;
    correct: boolean;
  }>;
}

// ============ LLM Types ============

export interface CaseTemplate {
  id: string;
  difficulty: Difficulty;
  chiefComplaint: string;
  ageRange: string;       // 如 "25-35", "60+"
  gender: string;
  parameters: Record<string, string>; // 模板参数
  variations: number;     // 可生成变体数
}

export interface LLMConfig {
  provider: 'openai' | 'anthropic' | 'mock';
  apiKey?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface GeneratedCaseResult {
  success: boolean;
  case?: Case;
  error?: string;
  fromMock: boolean;
}
