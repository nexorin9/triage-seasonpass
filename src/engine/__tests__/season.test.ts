import {
  createDefaultLevels,
  createDefaultSeason,
  calculateSeasonLevel,
  calculateUserLevel,
  getXpForLevel,
  getXpToNextLevel,
  calculateProgressPercent,
  isLevelCompleted,
  isLevelUnlocked,
  getLevelStatuses,
  getCompletedLevelIds,
  getUnlockedLevelIds,
  getLockedLevelIds,
  addXp,
  estimateRemainingCases,
  getSeasonProgress,
  createInitialProgress,
  resetProgress,
  TOTAL_LEVELS,
  TOTAL_XP_REQUIRED,
  LEVEL_UNLOCK_XP,
} from '../season';
import { Difficulty, UserRole } from '../../types';

// ============ Season Creation ============

describe('createDefaultLevels', () => {
  it('应该创建 20 个关卡', () => {
    const levels = createDefaultLevels();
    expect(levels).toHaveLength(20);
  });

  it('每个关卡应有完整字段', () => {
    const levels = createDefaultLevels();
    for (const level of levels) {
      expect(level.id).toBeGreaterThanOrEqual(1);
      expect(level.id).toBeLessThanOrEqual(20);
      expect(level.name).toBeTruthy();
      expect(level.description).toBeTruthy();
      expect(level.requiredXp).toBeGreaterThanOrEqual(0);
      expect(level.difficulty).toBeDefined();
      expect(level.caseCount).toBeGreaterThanOrEqual(3);
      expect(level.requiredPreviousCompleted).toBe(true);
    }
  });

  it('XP 阈值应递增', () => {
    const levels = createDefaultLevels();
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i].requiredXp).toBeGreaterThan(levels[i - 1].requiredXp);
    }
  });

  it('难度分布应为 5 TRAINEE → 5 JUNIOR → 5 SENIOR → 5 EXPERT', () => {
    const levels = createDefaultLevels();
    const first5 = levels.slice(0, 5);
    const next5 = levels.slice(5, 10);
    const next5_2 = levels.slice(10, 15);
    const last5 = levels.slice(15, 20);

    first5.forEach((l) => expect(l.difficulty).toBe(Difficulty.TRAINEE));
    next5.forEach((l) => expect(l.difficulty).toBe(Difficulty.JUNIOR));
    next5_2.forEach((l) => expect(l.difficulty).toBe(Difficulty.SENIOR));
    last5.forEach((l) => expect(l.difficulty).toBe(Difficulty.EXPERT));
  });

  it('最后一关应有 badge 奖励', () => {
    const levels = createDefaultLevels();
    const lastLevel = levels[levels.length - 1];
    expect(lastLevel.reward).toBeDefined();
    expect(lastLevel.reward!.type).toBe('badge');
    expect(lastLevel.reward!.name).toBe('分诊大师');
  });

  it('第 5/10/15 关应有 badge 奖励', () => {
    const levels = createDefaultLevels();
    expect(levels[4].reward).toBeDefined();
    expect(levels[9].reward).toBeDefined();
    expect(levels[14].reward).toBeDefined();
  });

  it('非里程碑关卡不应有奖励', () => {
    const levels = createDefaultLevels();
    expect(levels[1].reward).toBeUndefined();
    expect(levels[2].reward).toBeUndefined();
    expect(levels[6].reward).toBeUndefined();
  });
});

describe('createDefaultSeason', () => {
  it('应创建完整赛季对象', () => {
    const season = createDefaultSeason();
    expect(season.id).toBe('season-001');
    expect(season.levels).toHaveLength(20);
    expect(season.totalXpRequired).toBe(TOTAL_XP_REQUIRED);
    expect(season.isActive).toBe(true);
  });

  it('赛季有效期应为 3 个月', () => {
    const season = createDefaultSeason();
    const diffMonths =
      (season.endDate.getFullYear() - season.startDate.getFullYear()) * 12 +
      (season.endDate.getMonth() - season.startDate.getMonth());
    expect(diffMonths).toBe(3);
  });

  it('应有 5 个奖励', () => {
    const season = createDefaultSeason();
    expect(season.rewards).toHaveLength(5);
  });

  it('xpThresholds 应与 LEVEL_UNLOCK_XP 一致', () => {
    const season = createDefaultSeason();
    expect(season.xpThresholds).toEqual(LEVEL_UNLOCK_XP);
  });
});

// ============ Level Calculation ============

describe('calculateSeasonLevel', () => {
  it('0 XP 时应为 Level 1', () => {
    expect(calculateSeasonLevel(0)).toBe(1);
  });

  it('负数 XP 时应为 Level 1', () => {
    expect(calculateSeasonLevel(-100)).toBe(1);
  });

  it('199 XP 时应为 Level 1（未达 Level 2 阈值）', () => {
    expect(calculateSeasonLevel(199)).toBe(1);
  });

  it('200 XP 时应为 Level 2', () => {
    expect(calculateSeasonLevel(200)).toBe(2);
  });

  it('499 XP 时应为 Level 2', () => {
    expect(calculateSeasonLevel(499)).toBe(2);
  });

  it('500 XP 时应为 Level 3', () => {
    expect(calculateSeasonLevel(500)).toBe(3);
  });

  it('满 XP 时应为最高等级', () => {
    expect(calculateSeasonLevel(TOTAL_XP_REQUIRED)).toBe(TOTAL_LEVELS);
  });

  it('超过满 XP 仍应为最高等级', () => {
    expect(calculateSeasonLevel(TOTAL_XP_REQUIRED + 9999)).toBe(TOTAL_LEVELS);
  });

  it('边界值测试：各等级关卡切换点', () => {
    // 在每个关卡阈值处验证
    for (let i = 1; i < TOTAL_LEVELS; i++) {
      const threshold = LEVEL_UNLOCK_XP[i];
      // 恰好在阈值时应该是 i+1 关
      expect(calculateSeasonLevel(threshold)).toBe(i + 1);
      // 差 1 XP 时应该是 i 关
      expect(calculateSeasonLevel(threshold - 1)).toBe(i);
    }
  });
});

describe('calculateUserLevel', () => {
  it('0 XP 应为 Level 1', () => {
    expect(calculateUserLevel(0)).toBe(1);
  });

  it('499 XP 应为 Level 1', () => {
    expect(calculateUserLevel(499)).toBe(1);
  });

  it('500 XP 应为 Level 2', () => {
    expect(calculateUserLevel(500)).toBe(2);
  });

  it('1000 XP 应为 Level 3', () => {
    expect(calculateUserLevel(1000)).toBe(3);
  });

  it('10500 XP 应为 Level 22', () => {
    expect(calculateUserLevel(10500)).toBe(22);
  });
});

describe('getXpForLevel', () => {
  it('Level 1 需要 0 XP', () => {
    expect(getXpForLevel(1)).toBe(0);
  });

  it('Level 2 需要 200 XP', () => {
    expect(getXpForLevel(2)).toBe(200);
  });

  it('无效 level 应返回合理值', () => {
    expect(getXpForLevel(0)).toBe(0);
    expect(getXpForLevel(99)).toBe(TOTAL_XP_REQUIRED);
  });
});

describe('getXpToNextLevel', () => {
  it('0 XP 到 Level 2 需要 200 XP', () => {
    expect(getXpToNextLevel(0)).toBe(200);
  });

  it('100 XP 到 Level 2 需要 100 XP', () => {
    expect(getXpToNextLevel(100)).toBe(100);
  });

  it('200 XP 到 Level 3 需要 300 XP', () => {
    expect(getXpToNextLevel(200)).toBe(300);
  });

  it('满级时应返回 0', () => {
    expect(getXpToNextLevel(TOTAL_XP_REQUIRED)).toBe(0);
    expect(getXpToNextLevel(TOTAL_XP_REQUIRED + 100)).toBe(0);
  });
});

// ============ Progress Percent ============

describe('calculateProgressPercent', () => {
  it('0 XP 应为 0%', () => {
    expect(calculateProgressPercent(0)).toBe(0);
  });

  it('一半 XP 应为 50%', () => {
    const half = Math.round(TOTAL_XP_REQUIRED / 2);
    expect(calculateProgressPercent(half)).toBe(50);
  });

  it('满 XP 应为 100%', () => {
    expect(calculateProgressPercent(TOTAL_XP_REQUIRED)).toBe(100);
  });

  it('超过满 XP 应为 100%', () => {
    expect(calculateProgressPercent(TOTAL_XP_REQUIRED * 2)).toBe(100);
  });

  it('2625 XP 应为 25%', () => {
    expect(calculateProgressPercent(2625)).toBe(25);
  });

  it('5250 XP 应为 50%', () => {
    expect(calculateProgressPercent(5250)).toBe(50);
  });

  it('7875 XP 应为 75%', () => {
    expect(calculateProgressPercent(7875)).toBe(75);
  });
});

// ============ Level Status ============

describe('isLevelCompleted', () => {
  it('0 XP 时 Level 1 未完成', () => {
    expect(isLevelCompleted(0, 0)).toBe(false);
  });

  it('200 XP 时 Level 1 已完成（达到 Level 2 阈值）', () => {
    expect(isLevelCompleted(200, 0)).toBe(true);
  });

  it('199 XP 时 Level 1 未完成', () => {
    expect(isLevelCompleted(199, 0)).toBe(false);
  });

  it('最后一关在满 XP 时完成', () => {
    expect(isLevelCompleted(TOTAL_XP_REQUIRED, TOTAL_LEVELS - 1)).toBe(true);
  });

  it('最后一关在未满时未完成', () => {
    expect(isLevelCompleted(TOTAL_XP_REQUIRED - 1, TOTAL_LEVELS - 1)).toBe(false);
  });
});

describe('isLevelUnlocked', () => {
  it('0 XP 时 Level 1 已解锁', () => {
    expect(isLevelUnlocked(0, 0)).toBe(true);
  });

  it('0 XP 时 Level 2 未解锁', () => {
    expect(isLevelUnlocked(0, 1)).toBe(false);
  });

  it('200 XP 时 Level 2 已解锁', () => {
    expect(isLevelUnlocked(200, 1)).toBe(true);
  });
});

describe('getLevelStatuses', () => {
  it('0 XP 时 Level 1 为 unlocked，其余为 locked', () => {
    const statuses = getLevelStatuses(0);
    expect(statuses[0].status).toBe('unlocked');
    for (let i = 1; i < statuses.length; i++) {
      expect(statuses[i].status).toBe('locked');
    }
  });

  it('200 XP 时 Level 1 为 completed，Level 2 为 unlocked', () => {
    const statuses = getLevelStatuses(200);
    expect(statuses[0].status).toBe('completed');
    expect(statuses[1].status).toBe('unlocked');
    expect(statuses[2].status).toBe('locked');
  });

  it('满 XP 时所有关卡为 completed', () => {
    const statuses = getLevelStatuses(TOTAL_XP_REQUIRED);
    statuses.forEach((s) => expect(s.status).toBe('completed'));
  });

  it('每个状态对象应有完整字段', () => {
    const statuses = getLevelStatuses(500);
    const level3 = statuses[2];
    expect(level3.levelId).toBe(3);
    expect(level3.name).toBeTruthy();
    expect(level3.requiredXp).toBeGreaterThanOrEqual(0);
    expect(level3.difficulty).toBeDefined();
  });
});

// ============ Level ID Lists ============

describe('getCompletedLevelIds', () => {
  it('0 XP 时应无已完成关卡', () => {
    expect(getCompletedLevelIds(0)).toEqual([]);
  });

  it('200 XP 时应只有 Level 1 已完成', () => {
    expect(getCompletedLevelIds(200)).toEqual([1]);
  });

  it('500 XP 时应为 Level 1–2 已完成', () => {
    expect(getCompletedLevelIds(500)).toEqual([1, 2]);
  });
});

describe('getUnlockedLevelIds', () => {
  it('0 XP 时应只有 Level 1', () => {
    expect(getUnlockedLevelIds(0)).toEqual([1]);
  });

  it('200 XP 时应为 Level 1–2', () => {
    expect(getUnlockedLevelIds(200)).toEqual([1, 2]);
  });
});

describe('getLockedLevelIds', () => {
  it('0 XP 时应为 Level 2–20', () => {
    const locked = getLockedLevelIds(0);
    expect(locked).toHaveLength(19);
    expect(locked[0]).toBe(2);
    expect(locked[locked.length - 1]).toBe(20);
  });

  it('满 XP 时应无锁定关卡', () => {
    expect(getLockedLevelIds(TOTAL_XP_REQUIRED)).toEqual([]);
  });
});

// ============ XP Management ============

describe('addXp', () => {
  it('添加 XP 后应更新 totalXp', () => {
    const result = addXp(0, 100);
    expect(result.totalXp).toBe(100);
  });

  it('不应产生负数 XP', () => {
    const result = addXp(100, -500);
    expect(result.totalXp).toBe(0);
  });

  it('跨关卡阈值时应触发 seasonLeveledUp', () => {
    const result = addXp(190, 20); // 190 → 210，跨过 Level 2 阈值 200
    expect(result.totalXp).toBe(210);
    expect(result.previousSeasonLevel).toBe(1);
    expect(result.newSeasonLevel).toBe(2);
    expect(result.seasonLeveledUp).toBe(true);
  });

  it('190 → 199 不应 seasonLeveledUp（未达阈值）', () => {
    const result = addXp(190, 9);
    expect(result.totalXp).toBe(199);
    expect(result.seasonLeveledUp).toBe(false);
  });

  it('跨用户等级阈值时应触发 leveledUp（500 XP 一级）', () => {
    const result = addXp(490, 20); // 490 → 510
    expect(result.previousLevel).toBe(1);
    expect(result.newLevel).toBe(2);
    expect(result.leveledUp).toBe(true);
  });

  it('未跨用户等级阈值不应触发 leveledUp', () => {
    const result = addXp(100, 50);
    expect(result.leveledUp).toBe(false);
  });

  it('同时跨赛季和用户等级', () => {
    // 490 XP → 510 XP：用户 Level 1→2，赛季 Level 1→2（如果 200 是关卡2）
    // 490 XP 时赛季 Level？490 >= 200 所以是 Level 2（已过 200 阈值，未达 500）
    // 实际：calculateSeasonLevel(490) = 2（490 < 500），calculateSeasonLevel(510) = 3
    const result = addXp(490, 20);
    expect(result.totalXp).toBe(510);
    expect(result.seasonLeveledUp).toBe(true);
    expect(result.newSeasonLevel).toBe(3);
    expect(result.leveledUp).toBe(true);
    expect(result.newLevel).toBe(2);
  });
});

// ============ Estimate Remaining ============

describe('estimateRemainingCases', () => {
  it('满 XP 时应返回 0', () => {
    expect(estimateRemainingCases(TOTAL_XP_REQUIRED, 50, TOTAL_XP_REQUIRED)).toBe(0);
  });

  it('无历史记录时使用默认值 150 XP/题', () => {
    const remaining = estimateRemainingCases(0, 0, TOTAL_XP_REQUIRED);
    expect(remaining).toBe(Math.ceil(TOTAL_XP_REQUIRED / 150));
  });

  it('按历史平均分估算', () => {
    // 平均 200 XP/题，剩余 8000 XP
    const remaining = estimateRemainingCases(2500, 10, 10500);
    expect(remaining).toBe(Math.ceil(8000 / 250));
  });

  it('平均分过低时使用最低保底 50', () => {
    const remaining = estimateRemainingCases(100, 10, 10500);
    expect(remaining).toBe(Math.ceil(10400 / 50));
  });

  it('已超过满 XP 应返回 0', () => {
    expect(estimateRemainingCases(20000, 50, TOTAL_XP_REQUIRED)).toBe(0);
  });
});

// ============ Season Progress Response ============

describe('getSeasonProgress', () => {
  const season = createDefaultSeason();

  it('初始用户进度应返回正确响应', () => {
    const progress = createInitialProgress({
      userId: 'user-1',
      userName: '测试护士',
      role: UserRole.NURSE,
    });

    const response = getSeasonProgress(progress, season);
    expect(response.seasonId).toBe('season-001');
    expect(response.totalXp).toBe(0);
    expect(response.progressPercent).toBe(0);
    expect(response.currentSeasonLevel).toBe(1);
    expect(response.totalLevels).toBe(20);
    expect(response.completedLevels).toEqual([]);
    expect(response.unlockedLevels).toEqual([1]);
    expect(response.lockedLevels).toHaveLength(19);
    expect(response.estimatedRemaining).toBeGreaterThan(0);
  });

  it('部分进度的用户应正确反映状态', () => {
    const progress = createInitialProgress({
      userId: 'user-2',
      userName: '进修医生',
      role: UserRole.INTERN,
    });
    const midProgress = { ...progress, totalXp: 2500, totalAttempts: 15, correctAttempts: 10 };

    const response = getSeasonProgress(midProgress, season);
    expect(response.totalXp).toBe(2500);
    expect(response.currentSeasonLevel).toBe(8); // 2500 >= 2500 threshold for level 8
    expect(response.completedLevels.length).toBeGreaterThan(0);
    expect(response.progressPercent).toBe(24); // 2500/10500 ≈ 23.8% → 24%
  });

  it('满进度用户所有关卡均完成', () => {
    const progress = createInitialProgress({
      userId: 'user-3',
      userName: '分诊大师',
      role: UserRole.NURSE,
    });
    const fullProgress = { ...progress, totalXp: TOTAL_XP_REQUIRED, totalAttempts: 100, correctAttempts: 80 };

    const response = getSeasonProgress(fullProgress, season);
    expect(response.progressPercent).toBe(100);
    expect(response.completedLevels).toHaveLength(20);
    expect(response.lockedLevels).toEqual([]);
    expect(response.estimatedRemaining).toBe(0);
    expect(response.currentSeasonLevel).toBe(20);
  });
});

// ============ Progress Initialization / Reset ============

describe('createInitialProgress', () => {
  it('应创建初始进度（全部为 0）', () => {
    const progress = createInitialProgress({
      userId: 'user-new',
      userName: '新学员',
      role: UserRole.TRAINEE,
    });

    expect(progress.userId).toBe('user-new');
    expect(progress.totalXp).toBe(0);
    expect(progress.currentLevel).toBe(1);
    expect(progress.currentSeasonLevel).toBe(1);
    expect(progress.completedCaseIds).toEqual([]);
    expect(progress.streak).toBe(0);
    expect(progress.totalAttempts).toBe(0);
    expect(progress.joinedAt).toBeInstanceOf(Date);
  });
});

describe('resetProgress', () => {
  it('应重置进度但保留用户信息', () => {
    const progress = createInitialProgress({
      userId: 'user-reset',
      userName: '重置测试',
      role: UserRole.NURSE,
    });
    const advancedProgress = {
      ...progress,
      totalXp: 5000,
      currentLevel: 10,
      currentSeasonLevel: 12,
      streak: 5,
      highestStreak: 8,
      completedCaseIds: ['case-1', 'case-2'],
      totalAttempts: 30,
      correctAttempts: 22,
    };

    const reset = resetProgress(advancedProgress);
    expect(reset.userId).toBe('user-reset');
    expect(reset.userName).toBe('重置测试');
    expect(reset.totalXp).toBe(0);
    expect(reset.currentLevel).toBe(1);
    expect(reset.currentSeasonLevel).toBe(1);
    expect(reset.completedCaseIds).toEqual([]);
    expect(reset.streak).toBe(0);
    expect(reset.totalAttempts).toBe(0);
    expect(reset.correctAttempts).toBe(0);
    // 保留的信息
    expect(reset.highestStreak).toBe(8);
    expect(reset.role).toBe(UserRole.NURSE);
    expect(reset.lastActiveAt).toBeInstanceOf(Date);
  });
});
