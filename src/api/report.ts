import { Router, Request, Response } from 'express';
import {
  ApiResponse, ReportResponse, Difficulty, TriageLevel, UserRole,
} from '../types';
import { userSessions, attemptsStore } from './attempts';
import { getCaseById } from '../data/cases';

const router = Router();

// ============ Helpers ============

/**
 * Calculate the number of days since a given date, minimum 1.
 */
function daysSince(date: Date): number {
  return Math.max(1, Math.floor((Date.now() - date.getTime()) / 86_400_000));
}

/**
 * Round a rate to 1 decimal place.
 */
function roundRate(value: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((value / total) * 1000) / 10;
}

/**
 * Build an empty default report for users with no attempts.
 */
function emptyReport(name: string, role: UserRole, joinedAt: Date, totalXp: number, currentLevel: number, highestStreak: number): ReportResponse {
  const emptyDifficulty = () => ({ total: 0, correct: 0, correctRate: 0, averageScore: 0 });
  const emptyTriage = () => ({ total: 0, correct: 0, correctRate: 0 });

  return {
    user: { name, role, joinedDays: daysSince(joinedAt) },
    stats: {
      totalCases: 0, correctRate: 0, averageScore: 0,
      highestScore: 0, totalXp, currentLevel, highestStreak, averageTime: 0,
    },
    byDifficulty: {
      [Difficulty.TRAINEE]: emptyDifficulty(),
      [Difficulty.JUNIOR]: emptyDifficulty(),
      [Difficulty.SENIOR]: emptyDifficulty(),
      [Difficulty.EXPERT]: emptyDifficulty(),
    },
    byTriageLevel: {
      [TriageLevel.I]: emptyTriage(),
      [TriageLevel.II]: emptyTriage(),
      [TriageLevel.III]: emptyTriage(),
      [TriageLevel.IV]: emptyTriage(),
    },
    weakCategories: [],
    trend: [],
  };
}

// ============ GET /api/report/:userId ============

router.get('/:userId', (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;

    const user = userSessions.get(userId);
    if (!user) {
      res.status(404).json({
        success: false,
        error: `User "${userId}" not found`,
      } satisfies ApiResponse);
      return;
    }

    const userAttempts = attemptsStore.filter((a) => a.userId === userId);
    const totalCases = userAttempts.length;

    if (totalCases === 0) {
      res.json({
        success: true,
        data: emptyReport(user.userName, user.role, user.joinedAt, user.totalXp, user.currentLevel, user.highestStreak),
      } satisfies ApiResponse<ReportResponse>);
      return;
    }

    // ── Overall Stats ──
    const correctCases = userAttempts.filter((a) => a.correct).length;
    const correctRate = roundRate(correctCases, totalCases);
    const scores = userAttempts.map((a) => a.totalScore);
    const averageScore = Math.round(scores.reduce((s, v) => s + v, 0) / totalCases);
    const highestScore = Math.max(...scores);
    const timeSpents = userAttempts.map((a) => a.timeSpent);
    const averageTime = Math.round(timeSpents.reduce((s, v) => s + v, 0) / totalCases);

    // ── By Difficulty ──
    const byDifficulty: ReportResponse['byDifficulty'] = {
      [Difficulty.TRAINEE]: { total: 0, correct: 0, correctRate: 0, averageScore: 0 },
      [Difficulty.JUNIOR]:  { total: 0, correct: 0, correctRate: 0, averageScore: 0 },
      [Difficulty.SENIOR]:  { total: 0, correct: 0, correctRate: 0, averageScore: 0 },
      [Difficulty.EXPERT]:  { total: 0, correct: 0, correctRate: 0, averageScore: 0 },
    };

    for (const a of userAttempts) {
      const group = byDifficulty[a.difficulty];
      group.total += 1;
      if (a.correct) group.correct += 1;
      group.averageScore += a.totalScore;
    }

    for (const d of Object.values(Difficulty)) {
      const g = byDifficulty[d];
      if (g.total > 0) {
        g.correctRate = roundRate(g.correct, g.total);
        g.averageScore = Math.round(g.averageScore / g.total);
      }
    }

    // ── By Triage Level ──
    const byTriageLevel: ReportResponse['byTriageLevel'] = {
      [TriageLevel.I]:   { total: 0, correct: 0, correctRate: 0 },
      [TriageLevel.II]:  { total: 0, correct: 0, correctRate: 0 },
      [TriageLevel.III]: { total: 0, correct: 0, correctRate: 0 },
      [TriageLevel.IV]:  { total: 0, correct: 0, correctRate: 0 },
    };

    for (const a of userAttempts) {
      const caseItem = getCaseById(a.caseId);
      if (!caseItem) continue;
      const g = byTriageLevel[caseItem.triageLevel];
      g.total += 1;
      if (a.correct) g.correct += 1;
    }

    for (const tl of Object.values(TriageLevel)) {
      const g = byTriageLevel[tl];
      if (g.total > 0) g.correctRate = roundRate(g.correct, g.total);
    }

    // ── Weak Categories (by case tags) ──
    const tagStats: Record<string, { total: number; correct: number }> = {};
    for (const a of userAttempts) {
      const caseItem = getCaseById(a.caseId);
      if (!caseItem) continue;
      for (const tag of caseItem.tags) {
        if (!tagStats[tag]) tagStats[tag] = { total: 0, correct: 0 };
        tagStats[tag].total += 1;
        if (a.correct) tagStats[tag].correct += 1;
      }
    }

    const CATEGORY_SUGGESTIONS: Record<string, string> = {
      low: '建议重点复习该类型，回顾相关知识点',
      medium: '有一定基础，建议加强针对性练习',
      high: '掌握良好，继续保持',
    };

    const weakCategories: ReportResponse['weakCategories'] = [];
    for (const [category, stats] of Object.entries(tagStats)) {
      if (stats.total < 2) continue; // skip categories with too few attempts
      const rate = roundRate(stats.correct, stats.total);
      weakCategories.push({
        category,
        correctRate: rate,
        suggestion: rate < 50 ? CATEGORY_SUGGESTIONS.low
          : rate < 70 ? CATEGORY_SUGGESTIONS.medium
            : CATEGORY_SUGGESTIONS.high,
      });
    }
    weakCategories.sort((a, b) => a.correctRate - b.correctRate);

    // ── Trend (daily average score) ──
    const sortedAttempts = [...userAttempts].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );

    const trendMap = new Map<string, { scoreSum: number; count: number; allCorrect: boolean }>();
    for (const a of sortedAttempts) {
      const dateKey = new Date(a.timestamp).toISOString().split('T')[0];
      const prev = trendMap.get(dateKey) || { scoreSum: 0, count: 0, allCorrect: true };
      prev.scoreSum += a.totalScore;
      prev.count += 1;
      if (!a.correct) prev.allCorrect = false;
      trendMap.set(dateKey, prev);
    }

    const trend: ReportResponse['trend'] = [];
    for (const [date, data] of trendMap) {
      trend.push({
        date,
        score: Math.round(data.scoreSum / data.count),
        correct: data.allCorrect,
      });
    }

    // ── Build Response ──
    const response: ReportResponse = {
      user: {
        name: user.userName,
        role: user.role,
        joinedDays: daysSince(user.joinedAt),
      },
      stats: { totalCases, correctRate, averageScore, highestScore, totalXp: user.totalXp, currentLevel: user.currentLevel, highestStreak: user.highestStreak, averageTime },
      byDifficulty,
      byTriageLevel,
      weakCategories,
      trend,
    };

    res.json({ success: true, data: response } satisfies ApiResponse<ReportResponse>);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

export default router;
