import {
  Difficulty,
  Season,
  SeasonLevel,
  UserProgress,
  SeasonProgressResponse,
} from '../types';

// ============ Season Configuration ============

export const DEFAULT_SEASON_ID = 'season-001';
export const DEFAULT_SEASON_NAME = '急诊分诊训练季 · 第一季';
export const TOTAL_LEVELS = 20;

/**
 * 每关解锁所需累积 XP 阈值（下标 i 对应关卡 i+1）
 * Level 1 始终解锁（0 XP），Level 2 需累积 200 XP，依次递增
 * 最后一项为满级所需总 XP
 */
export const LEVEL_UNLOCK_XP: number[] = [
  0,      // Level 1
  200,    // Level 2
  500,    // Level 3
  800,    // Level 4
  1200,   // Level 5
  1600,   // Level 6
  2000,   // Level 7
  2500,   // Level 8
  3000,   // Level 9
  3500,   // Level 10
  4000,   // Level 11
  4600,   // Level 12
  5200,   // Level 13
  5800,   // Level 14
  6500,   // Level 15
  7200,   // Level 16
  8000,   // Level 17
  8800,   // Level 18
  9600,   // Level 19
  10500,  // Level 20
];

/** 满级所需总 XP */
export const TOTAL_XP_REQUIRED = LEVEL_UNLOCK_XP[LEVEL_UNLOCK_XP.length - 1];

// ============ Level Definitions ============

const LEVEL_NAMES = [
  '初识分诊', '基础评估', '体温判断', '外伤处理', '疼痛评估',
  '胸痛鉴别', '呼吸困难', '腹痛诊断', '意识障碍', '中毒急救',
  '多伤复合', '儿科分诊', '老年急诊', '心血管危象', '感染性休克',
  '隐匿危重', '时间竞速', '决策压力', '罕见病例', '终极考验',
];

const LEVEL_DIFFICULTIES: Difficulty[] = [
  Difficulty.TRAINEE, Difficulty.TRAINEE, Difficulty.TRAINEE, Difficulty.TRAINEE, Difficulty.TRAINEE,
  Difficulty.JUNIOR,  Difficulty.JUNIOR,  Difficulty.JUNIOR,  Difficulty.JUNIOR,  Difficulty.JUNIOR,
  Difficulty.SENIOR,  Difficulty.SENIOR,  Difficulty.SENIOR,  Difficulty.SENIOR,  Difficulty.SENIOR,
  Difficulty.EXPERT,  Difficulty.EXPERT,  Difficulty.EXPERT,  Difficulty.EXPERT,  Difficulty.EXPERT,
];

const LEVEL_CASE_COUNTS = [3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5];

const LEVEL_DESCRIPTIONS = [
  '了解急诊分诊的基本流程和四级分诊标准',
  '练习快速获取和记录生命体征',
  '掌握发热患者的分诊评估要点',
  '学习外伤患者的初步评估和分级',
  '掌握疼痛评估工具和分诊标准',
  '鉴别心源性胸痛与非心源性胸痛',
  '评估呼吸困难患者的紧急程度',
  '掌握急性腹痛的鉴别分诊',
  '评估意识障碍患者的紧急程度',
  '识别中毒患者的危险信号',
  '处理多系统创伤的复杂病例',
  '掌握儿科急诊的特殊分诊标准',
  '评估老年患者的非典型表现',
  '识别心血管急症的危险信号',
  '识别感染性休克的早期表现',
  '发现看似稳定实则危重的隐匿病例',
  '在极短时间内做出准确分诊决策',
  '处理多个矛盾信息的高压场景',
  '识别罕见但致命的急诊表现',
  '综合运用所有分诊技能完成最终考验',
];

// ============ Season Factory ============

/**
 * 创建默认的 20 个关卡定义
 */
export function createDefaultLevels(): SeasonLevel[] {
  return Array.from({ length: TOTAL_LEVELS }, (_, i) => ({
    id: i + 1,
    name: LEVEL_NAMES[i],
    description: LEVEL_DESCRIPTIONS[i],
    requiredXp: LEVEL_UNLOCK_XP[i],
    requiredPreviousCompleted: true,
    difficulty: LEVEL_DIFFICULTIES[i],
    caseCount: LEVEL_CASE_COUNTS[i],
    reward: i === TOTAL_LEVELS - 1 ? {
      type: 'badge' as const,
      name: '分诊大师',
      description: '完成所有20个关卡，成为急诊分诊专家！',
      icon: '🏆',
    } : (i % 5 === 4 ? {
      type: 'badge' as const,
      name: (['初出茅庐', '渐入佳境', '驾轻就熟', '炉火纯青'])[Math.floor(i / 5)] || '分诊精英',
      description: `完成第 ${Math.max(1, i - 3)}–${i + 1} 关`,
    } : undefined),
  }));
}

/**
 * 创建默认赛季配置（3 个月有效期）
 */
export function createDefaultSeason(): Season {
  const levels = createDefaultLevels();
  const now = new Date();
  const endDate = new Date(now);
  endDate.setMonth(endDate.getMonth() + 3);

  return {
    id: DEFAULT_SEASON_ID,
    name: DEFAULT_SEASON_NAME,
    description: '通过闯关式训练，系统提升急诊分诊能力。完成20个关卡，从新手成长为分诊专家。',
    levels,
    xpThresholds: [...LEVEL_UNLOCK_XP],
    totalXpRequired: TOTAL_XP_REQUIRED,
    rewards: [
      { type: 'badge' as const, name: '分诊新手', description: '完成第一关' },
      { type: 'title' as const, name: '分诊学徒', description: '达到第5关' },
      { type: 'badge' as const, name: '分诊能手', description: '达到第10关' },
      { type: 'title' as const, name: '分诊专家', description: '达到第15关' },
      { type: 'badge' as const, name: '分诊大师', description: '完成全部20关', icon: '🏆' },
    ],
    startDate: now,
    endDate,
    isActive: true,
  };
}

// ============ Core Level Calculation ============

/**
 * 根据累积 XP 计算当前所在的赛季关卡（1-based）
 * 找到第一个 totalXp < LEVEL_UNLOCK_XP[i] 的 i，返回 i
 * 若超过所有阈值则返回最高等级
 */
export function calculateSeasonLevel(totalXp: number): number {
  if (totalXp < 0) return 1;

  for (let i = 0; i < LEVEL_UNLOCK_XP.length; i++) {
    if (totalXp < LEVEL_UNLOCK_XP[i]) {
      return i; // i 是 0-based，Level 1 对应 i=0
    }
  }
  return LEVEL_UNLOCK_XP.length;
}

/**
 * 根据累积 XP 计算用户全局等级（每 500 XP 一级）
 */
export function calculateUserLevel(totalXp: number): number {
  return Math.max(1, Math.floor(totalXp / 500) + 1);
}

/**
 * 获取某关卡所需的累积 XP
 */
export function getXpForLevel(level: number): number {
  if (level < 1) return 0;
  if (level > LEVEL_UNLOCK_XP.length) return TOTAL_XP_REQUIRED;
  return LEVEL_UNLOCK_XP[level - 1];
}

/**
 * 获取升到下一级还需的 XP
 */
export function getXpToNextLevel(totalXp: number): number {
  const level = calculateSeasonLevel(totalXp);
  if (level >= LEVEL_UNLOCK_XP.length) return 0;
  return LEVEL_UNLOCK_XP[level] - totalXp;
}

/**
 * 计算当前进度百分比（0–100）
 */
export function calculateProgressPercent(totalXp: number): number {
  return Math.min(100, Math.round((totalXp / TOTAL_XP_REQUIRED) * 100));
}

// ============ Level Status ============

export type LevelStatusType = 'completed' | 'unlocked' | 'locked';

export interface LevelStatus {
  levelId: number;
  name: string;
  status: LevelStatusType;
  requiredXp: number;
  difficulty: Difficulty;
}

/**
 * 判断某关卡是否已通关（已通过进入下一关的 XP 阈值）
 * 对最后一关：累积 XP 达到其解锁阈值即视为完成
 */
export function isLevelCompleted(totalXp: number, levelIndex: number): boolean {
  if (levelIndex >= LEVEL_UNLOCK_XP.length - 1) {
    return totalXp >= LEVEL_UNLOCK_XP[levelIndex];
  }
  return totalXp >= LEVEL_UNLOCK_XP[levelIndex + 1];
}

/**
 * 判断某关卡是否已解锁（累积 XP 达到其解锁阈值）
 */
export function isLevelUnlocked(totalXp: number, levelIndex: number): boolean {
  return totalXp >= LEVEL_UNLOCK_XP[levelIndex];
}

/**
 * 获取所有关卡的状态列表
 */
export function getLevelStatuses(totalXp: number): LevelStatus[] {
  return Array.from({ length: TOTAL_LEVELS }, (_, i) => {
    let status: LevelStatusType;
    if (isLevelCompleted(totalXp, i)) {
      status = 'completed';
    } else if (isLevelUnlocked(totalXp, i)) {
      status = 'unlocked';
    } else {
      status = 'locked';
    }

    return {
      levelId: i + 1,
      name: LEVEL_NAMES[i],
      status,
      requiredXp: LEVEL_UNLOCK_XP[i],
      difficulty: LEVEL_DIFFICULTIES[i],
    };
  });
}

/**
 * 获取已通关的关卡 ID 列表
 */
export function getCompletedLevelIds(totalXp: number): number[] {
  const ids: number[] = [];
  for (let i = 0; i < TOTAL_LEVELS; i++) {
    if (isLevelCompleted(totalXp, i)) {
      ids.push(i + 1);
    }
  }
  return ids;
}

/**
 * 获取已解锁（含已通关）的关卡 ID 列表
 */
export function getUnlockedLevelIds(totalXp: number): number[] {
  const ids: number[] = [];
  for (let i = 0; i < TOTAL_LEVELS; i++) {
    if (isLevelUnlocked(totalXp, i)) {
      ids.push(i + 1);
    }
  }
  return ids;
}

/**
 * 获取未解锁的关卡 ID 列表
 */
export function getLockedLevelIds(totalXp: number): number[] {
  const ids: number[] = [];
  for (let i = 0; i < TOTAL_LEVELS; i++) {
    if (!isLevelUnlocked(totalXp, i)) {
      ids.push(i + 1);
    }
  }
  return ids;
}

// ============ XP Management ============

export interface AddXpResult {
  totalXp: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  previousSeasonLevel: number;
  newSeasonLevel: number;
  seasonLeveledUp: boolean;
}

/**
 * 向用户添加 XP 并检测等级变化
 */
export function addXp(currentTotalXp: number, xpGained: number): AddXpResult {
  const previousLevel = calculateUserLevel(currentTotalXp);
  const previousSeasonLevel = calculateSeasonLevel(currentTotalXp);
  const totalXp = Math.max(0, currentTotalXp + xpGained);
  const newLevel = calculateUserLevel(totalXp);
  const newSeasonLevel = calculateSeasonLevel(totalXp);

  return {
    totalXp,
    previousLevel,
    newLevel,
    leveledUp: newLevel > previousLevel,
    previousSeasonLevel,
    newSeasonLevel,
    seasonLeveledUp: newSeasonLevel > previousSeasonLevel,
  };
}

// ============ Season Progress Response ============

/**
 * 估算剩余病例数
 */
export function estimateRemainingCases(
  totalXp: number,
  totalAttempts: number,
  totalXpRequired: number
): number {
  if (totalXp >= totalXpRequired) return 0;
  const avgScorePerCase = totalAttempts > 0
    ? Math.round(totalXp / totalAttempts)
    : 150;
  const remainingXp = totalXpRequired - totalXp;
  const safeAvg = Math.max(50, avgScorePerCase);
  return Math.max(0, Math.ceil(remainingXp / safeAvg));
}

/**
 * 根据用户进度和赛季配置生成完整的赛季进度响应
 */
export function getSeasonProgress(
  progress: UserProgress,
  season: Season
): SeasonProgressResponse {
  const totalXp = progress.totalXp;
  const currentSeasonLevel = calculateSeasonLevel(totalXp);

  return {
    seasonId: season.id,
    seasonName: season.name,
    totalXp,
    totalXpRequired: season.totalXpRequired,
    progressPercent: calculateProgressPercent(totalXp),
    currentLevel: progress.currentLevel || calculateUserLevel(totalXp),
    currentSeasonLevel,
    totalLevels: season.levels.length,
    unlockedLevels: getUnlockedLevelIds(totalXp),
    completedLevels: getCompletedLevelIds(totalXp),
    lockedLevels: getLockedLevelIds(totalXp),
    estimatedRemaining: estimateRemainingCases(
      totalXp,
      progress.totalAttempts,
      season.totalXpRequired
    ),
  };
}

// ============ Season Reset ============

/**
 * 创建新的用户进度（赛季重置 / 新用户初始化）
 */
export function createInitialProgress(params: {
  userId: string;
  userName: string;
  role: UserProgress['role'];
}): UserProgress {
  const now = new Date();
  return {
    userId: params.userId,
    userName: params.userName,
    role: params.role,
    totalXp: 0,
    currentLevel: 1,
    currentSeasonLevel: 1,
    completedCaseIds: [],
    streak: 0,
    highestStreak: 0,
    attemptIds: [],
    totalAttempts: 0,
    correctAttempts: 0,
    joinedAt: now,
    lastActiveAt: now,
  };
}

/**
 * 重置用户进度（新赛季）
 */
export function resetProgress(progress: UserProgress): UserProgress {
  const now = new Date();
  return {
    ...progress,
    totalXp: 0,
    currentLevel: 1,
    currentSeasonLevel: 1,
    completedCaseIds: [],
    streak: 0,
    attemptIds: [],
    totalAttempts: 0,
    correctAttempts: 0,
    lastActiveAt: now,
  };
}
