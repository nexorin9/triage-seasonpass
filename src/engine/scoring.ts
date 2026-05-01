import { Difficulty } from '../types';

// ============ Scoring Constants ============

/**
 * 各难度基础分
 * 难度越高，答对基础分越高
 */
export const BASE_SCORES: Record<Difficulty, number> = {
  [Difficulty.TRAINEE]: 100,
  [Difficulty.JUNIOR]: 200,
  [Difficulty.SENIOR]: 300,
  [Difficulty.EXPERT]: 500,
};

/**
 * 各难度最大时间奖励
 * 速度越快奖励越高，放在基础分之上
 */
export const MAX_TIME_BONUS: Record<Difficulty, number> = {
  [Difficulty.TRAINEE]: 20,
  [Difficulty.JUNIOR]: 40,
  [Difficulty.SENIOR]: 60,
  [Difficulty.EXPERT]: 100,
};

/**
 * 连胜奖励阶梯
 * key: 连胜次数（≥该值时享受对应奖励），value: 奖励分
 * 可分组线性增长，最高封顶
 */
export const STREAK_BONUS_TIERS: Array<{ threshold: number; bonus: number }> = [
  { threshold: 1, bonus: 0 },
  { threshold: 2, bonus: 10 },
  { threshold: 3, bonus: 25 },
  { threshold: 4, bonus: 50 },
  { threshold: 5, bonus: 80 },
  { threshold: 6, bonus: 100 },
];

/** 最高封顶奖励（超过此阈值不再增加） */
export const MAX_STREAK_BONUS = 100;
export const MAX_STREAK_THRESHOLD = 6;

// ============ Core Scoring Functions ============

export interface ScoreBreakdown {
  baseScore: number;
  timeBonus: number;
  streakBonus: number;
  totalScore: number;
}

/**
 * 计算答对基础分
 * 答错为 0，答对返回该难度的基础分
 */
export function calculateBaseScore(difficulty: Difficulty, correct: boolean): number {
  if (!correct) return 0;
  return BASE_SCORES[difficulty];
}

/**
 * 计算时间奖励分
 * - 答错无时间奖励
 * - 答对：剩余时间比例 × 最大时间奖励（向下取整）
 * - 超时无奖励
 * - 极快回答（timeSpent ≤ 0）按剩余 100% 计算
 */
export function calculateTimeBonus(
  difficulty: Difficulty,
  correct: boolean,
  timeSpent: number,
  timeLimit: number
): number {
  if (!correct) return 0;
  if (timeSpent <= 0) return MAX_TIME_BONUS[difficulty];
  if (timeSpent >= timeLimit) return 0;

  const remainingRatio = (timeLimit - timeSpent) / timeLimit;
  return Math.round(MAX_TIME_BONUS[difficulty] * remainingRatio);
}

/**
 * 计算连胜奖励分
 * 根据当前连胜次数查找对应的奖励阶梯
 * - streak < 1 返回 0
 * - streak >= MAX_STREAK_THRESHOLD 返回封顶值
 */
export function calculateStreakBonus(streak: number): number {
  if (streak < 1) return 0;
  if (streak >= MAX_STREAK_THRESHOLD) return MAX_STREAK_BONUS;

  // 从高到低匹配阈值
  for (let i = STREAK_BONUS_TIERS.length - 1; i >= 0; i--) {
    if (streak >= STREAK_BONUS_TIERS[i].threshold) {
      return STREAK_BONUS_TIERS[i].bonus;
    }
  }
  return 0;
}

/**
 * 计分主函数
 * 计算某次作答的总分及各项细分
 *
 * @param difficulty 病例难度
 * @param correct    是否答对
 * @param timeSpent  用时（秒）
 * @param timeLimit  限时（秒）
 * @param streak     当前连胜次数（本次答题前已连续答对的次数）
 */
export function calculateScore(
  difficulty: Difficulty,
  correct: boolean,
  timeSpent: number,
  timeLimit: number,
  streak: number
): ScoreBreakdown {
  const baseScore = calculateBaseScore(difficulty, correct);
  const timeBonus = calculateTimeBonus(difficulty, correct, timeSpent, timeLimit);
  const streakBonus = correct ? calculateStreakBonus(streak + (correct ? 1 : 0)) : 0;
  const totalScore = baseScore + timeBonus + streakBonus;

  return { baseScore, timeBonus, streakBonus, totalScore };
}

/**
 * 根据分数返回评价等级（用于答题反馈展示）
 */
export function getScoreGrade(totalScore: number, difficulty: Difficulty): string {
  const base = BASE_SCORES[difficulty];

  if (totalScore >= base + MAX_TIME_BONUS[difficulty] + 50) return 'S';
  if (totalScore >= base + MAX_TIME_BONUS[difficulty]) return 'A';
  if (totalScore >= base) return 'B';
  if (totalScore >= base * 0.5) return 'C';
  return 'D';
}
