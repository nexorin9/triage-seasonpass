import { Difficulty } from '../../types';
import {
  BASE_SCORES,
  MAX_TIME_BONUS,
  calculateBaseScore,
  calculateTimeBonus,
  calculateStreakBonus,
  calculateScore,
  ScoreBreakdown,
  getScoreGrade,
} from '../scoring';

describe('BASE_SCORES', () => {
  it('应为各难度定义基础分且与难度正相关', () => {
    const difficulties = Object.values(Difficulty);
    for (const d of difficulties) {
      expect(BASE_SCORES[d]).toBeGreaterThan(0);
    }
    expect(BASE_SCORES[Difficulty.TRAINEE]).toBeLessThan(BASE_SCORES[Difficulty.JUNIOR]);
    expect(BASE_SCORES[Difficulty.JUNIOR]).toBeLessThan(BASE_SCORES[Difficulty.SENIOR]);
    expect(BASE_SCORES[Difficulty.SENIOR]).toBeLessThan(BASE_SCORES[Difficulty.EXPERT]);
  });
});

describe('MAX_TIME_BONUS', () => {
  it('应为各难度定义时间奖励上限且与难度正相关', () => {
    for (const d of Object.values(Difficulty)) {
      expect(MAX_TIME_BONUS[d]).toBeGreaterThan(0);
    }
    expect(MAX_TIME_BONUS[Difficulty.TRAINEE]).toBeLessThan(MAX_TIME_BONUS[Difficulty.SENIOR]);
    expect(MAX_TIME_BONUS[Difficulty.SENIOR]).toBeLessThan(MAX_TIME_BONUS[Difficulty.EXPERT]);
  });
});

describe('calculateBaseScore', () => {
  it('答对应返回对应难度的基础分', () => {
    expect(calculateBaseScore(Difficulty.TRAINEE, true)).toBe(BASE_SCORES[Difficulty.TRAINEE]);
    expect(calculateBaseScore(Difficulty.JUNIOR, true)).toBe(BASE_SCORES[Difficulty.JUNIOR]);
    expect(calculateBaseScore(Difficulty.SENIOR, true)).toBe(BASE_SCORES[Difficulty.SENIOR]);
    expect(calculateBaseScore(Difficulty.EXPERT, true)).toBe(BASE_SCORES[Difficulty.EXPERT]);
  });

  it('答错应返回 0', () => {
    for (const d of Object.values(Difficulty)) {
      expect(calculateBaseScore(d, false)).toBe(0);
    }
  });
});

describe('calculateTimeBonus', () => {
  const timeLimit = 120;

  it('答错应返回 0（不论用时多少）', () => {
    expect(calculateTimeBonus(Difficulty.TRAINEE, false, 10, timeLimit)).toBe(0);
    expect(calculateTimeBonus(Difficulty.JUNIOR, false, 60, timeLimit)).toBe(0);
    expect(calculateTimeBonus(Difficulty.SENIOR, false, 0, timeLimit)).toBe(0);
  });

  it('零用时或极小用时返回最大时间奖励', () => {
    expect(calculateTimeBonus(Difficulty.TRAINEE, true, 0, timeLimit)).toBe(MAX_TIME_BONUS[Difficulty.TRAINEE]);
    expect(calculateTimeBonus(Difficulty.TRAINEE, true, -1, timeLimit)).toBe(MAX_TIME_BONUS[Difficulty.TRAINEE]);
  });

  it('刚好用时一半应返回约一半的最大时间奖励', () => {
    const halfTime = timeLimit / 2;
    const expected = Math.round(MAX_TIME_BONUS[Difficulty.TRAINEE] * 0.5);
    expect(calculateTimeBonus(Difficulty.TRAINEE, true, halfTime, timeLimit)).toBe(expected);
  });

  it('超时应返回 0', () => {
    expect(calculateTimeBonus(Difficulty.TRAINEE, true, timeLimit, timeLimit)).toBe(0);
    expect(calculateTimeBonus(Difficulty.TRAINEE, true, timeLimit + 1, timeLimit)).toBe(0);
    expect(calculateTimeBonus(Difficulty.TRAINEE, true, 999, timeLimit)).toBe(0);
  });

  it('较少用时比较多用时获得更高奖励', () => {
    const fastBonus = calculateTimeBonus(Difficulty.JUNIOR, true, 10, 120);
    const slowBonus = calculateTimeBonus(Difficulty.JUNIOR, true, 90, 120);
    expect(fastBonus).toBeGreaterThan(slowBonus);
  });

  it('不同难度同比例用时返回的比例应与 MAX_TIME_BONUS 比例一致', () => {
    const ratio = 0.5;
    const traineeBonus = calculateTimeBonus(Difficulty.TRAINEE, true, 60, 120);
    const expertBonus = calculateTimeBonus(Difficulty.EXPERT, true, 60, 120);
    const traineeExpected = Math.round(MAX_TIME_BONUS[Difficulty.TRAINEE] * ratio);
    const expertExpected = Math.round(MAX_TIME_BONUS[Difficulty.EXPERT] * ratio);
    expect(traineeBonus).toBe(traineeExpected);
    expect(expertBonus).toBe(expertExpected);
  });
});

describe('calculateStreakBonus', () => {
  it('连胜次数为 0 或负数应返回 0', () => {
    expect(calculateStreakBonus(0)).toBe(0);
    expect(calculateStreakBonus(-1)).toBe(0);
    expect(calculateStreakBonus(-100)).toBe(0);
  });

  it('连胜 1 次应返回 0（首次答对无连胜奖励）', () => {
    expect(calculateStreakBonus(1)).toBe(0);
  });

  it('连胜 2 次应返回 10', () => {
    expect(calculateStreakBonus(2)).toBe(10);
  });

  it('连胜 3 次应返回 25', () => {
    expect(calculateStreakBonus(3)).toBe(25);
  });

  it('连胜 4 次应返回 50', () => {
    expect(calculateStreakBonus(4)).toBe(50);
  });

  it('连胜 5 次应返回 80', () => {
    expect(calculateStreakBonus(5)).toBe(80);
  });

  it('连胜达到阈值应返回封顶值', () => {
    expect(calculateStreakBonus(6)).toBe(100);
    expect(calculateStreakBonus(7)).toBe(100);
    expect(calculateStreakBonus(10)).toBe(100);
    expect(calculateStreakBonus(50)).toBe(100);
  });

  it('连胜奖励应随次数增长（非递减）', () => {
    let prev = -1;
    for (let s = 1; s <= 10; s++) {
      const bonus = calculateStreakBonus(s);
      expect(bonus).toBeGreaterThanOrEqual(prev);
      prev = bonus;
    }
  });
});

describe('calculateScore', () => {
  const timeLimit = 120;

  it('答对时应返回完整的分数明细', () => {
    const result = calculateScore(Difficulty.JUNIOR, true, 60, timeLimit, 3);
    expect(result).toHaveProperty('baseScore');
    expect(result).toHaveProperty('timeBonus');
    expect(result).toHaveProperty('streakBonus');
    expect(result).toHaveProperty('totalScore');
    expect(result.totalScore).toBe(result.baseScore + result.timeBonus + result.streakBonus);
  });

  it('答错时总分应为 0', () => {
    const result = calculateScore(Difficulty.TRAINEE, false, 30, timeLimit, 2);
    expect(result.baseScore).toBe(0);
    expect(result.timeBonus).toBe(0);
    expect(result.streakBonus).toBe(0);
    expect(result.totalScore).toBe(0);
  });

  it('极速答对时总分为基础分+最大时间奖励+连胜奖励', () => {
    const result = calculateScore(Difficulty.TRAINEE, true, 0, timeLimit, 5);
    expect(result.totalScore).toBe(
      BASE_SCORES[Difficulty.TRAINEE] +
      MAX_TIME_BONUS[Difficulty.TRAINEE] +
      calculateStreakBonus(6) // 答对后连胜变为6
    );
  });

  it('答对但超时时时间奖励为 0', () => {
    const result = calculateScore(Difficulty.JUNIOR, true, timeLimit, timeLimit, 1);
    expect(result.timeBonus).toBe(0);
    expect(result.totalScore).toBe(result.baseScore + result.streakBonus);
  });

  it('无连胜时 streakBonus 为 0', () => {
    const result = calculateScore(Difficulty.SENIOR, true, 60, timeLimit, 0);
    expect(result.streakBonus).toBe(0);
    expect(result.totalScore).toBe(result.baseScore + result.timeBonus);
  });

  it('新手首次答对（streak=0）应正确计算', () => {
    const result = calculateScore(Difficulty.TRAINEE, true, 60, timeLimit, 0);
    expect(result.baseScore).toBe(BASE_SCORES[Difficulty.TRAINEE]);
    expect(result.streakBonus).toBe(0);
    expect(result.totalScore).toBeGreaterThan(0);
  });

  it('高难度高连胜高分应远高于低难度无连胜', () => {
    const high = calculateScore(Difficulty.EXPERT, true, 20, 45, 6);
    const low = calculateScore(Difficulty.TRAINEE, true, 120, 120, 0);
    expect(high.totalScore).toBeGreaterThan(low.totalScore * 2);
  });

  it('边界：timeSpent 等于 timeLimit 时时间奖励为 0', () => {
    const result = calculateScore(Difficulty.SENIOR, true, 60, 60, 2);
    expect(result.timeBonus).toBe(0);
  });

  it('边界：极短时间（timeSpent=1）应接近最大时间奖励', () => {
    const result = calculateScore(Difficulty.EXPERT, true, 1, 45, 1);
    expect(result.timeBonus).toBeCloseTo(MAX_TIME_BONUS[Difficulty.EXPERT], -1);
  });

  it('边界：超大连胜仍封顶', () => {
    const result = calculateScore(Difficulty.JUNIOR, true, 60, 90, 100);
    expect(result.streakBonus).toBe(100);
  });
});

describe('getScoreGrade', () => {
  it('零分应返回 D', () => {
    expect(getScoreGrade(0, Difficulty.TRAINEE)).toBe('D');
  });

  it('极低分应返回 D', () => {
    expect(getScoreGrade(1, Difficulty.TRAINEE)).toBe('D');
  });

  it('仅基础分（无奖励）应返回 B', () => {
    expect(getScoreGrade(BASE_SCORES[Difficulty.TRAINEE], Difficulty.TRAINEE)).toBe('B');
  });

  it('基础分+时间奖励应返回 A', () => {
    const score = BASE_SCORES[Difficulty.JUNIOR] + MAX_TIME_BONUS[Difficulty.JUNIOR];
    expect(getScoreGrade(score, Difficulty.JUNIOR)).toBe('A');
  });

  it('基础分+时间奖励+高连胜应返回 S', () => {
    const score = BASE_SCORES[Difficulty.EXPERT] + MAX_TIME_BONUS[Difficulty.EXPERT] + 60;
    expect(getScoreGrade(score, Difficulty.EXPERT)).toBe('S');
  });

  it('超过基础分但低于 A 档应返回 B', () => {
    // 刚好比基础分多 1 分但还不够时间奖励
    const score = BASE_SCORES[Difficulty.SENIOR] + 1;
    // 此时只要不超过 MAX_TIME_BONUS，就在 B 范围
    expect(getScoreGrade(score, Difficulty.SENIOR)).toBe('B');
  });
});
