import { Router, Request, Response } from 'express';
import { ApiResponse, Difficulty, TriageLevel } from '../types';
import { userSessions, attemptsStore, currentSeason } from './attempts';
import { getCaseStore } from './cases';
import { getSeasonProgress } from '../engine/season';

const router = Router();

// ── GET /api/admin/stats ────────────────────────────────────────────────

router.get('/stats', (_req: Request, res: Response) => {
  try {
    const users = Array.from(userSessions.values());
    const cases = getCaseStore();

    // Total counts
    const totalUsers = users.length;
    const totalAttempts = attemptsStore.length;
    const totalCases = cases.length;

    // Correct rate across all attempts
    const correctAttempts = attemptsStore.filter((a) => a.correct).length;
    const overallCorrectRate = totalAttempts > 0
      ? Math.round((correctAttempts / totalAttempts) * 100)
      : 0;

    // User level distribution (season level)
    const levelDistribution: Record<number, number> = {};
    for (const user of users) {
      const lvl = user.currentSeasonLevel;
      levelDistribution[lvl] = (levelDistribution[lvl] || 0) + 1;
    }

    // Difficulty distribution (attempts per difficulty)
    const difficultyDistribution: Record<string, number> = {};
    for (const d of Object.values(Difficulty)) {
      difficultyDistribution[d] = 0;
    }
    for (const a of attemptsStore) {
      difficultyDistribution[a.difficulty] = (difficultyDistribution[a.difficulty] || 0) + 1;
    }

    // Difficulty correct rate
    const difficultyCorrectRate: Record<string, { total: number; correct: number; rate: number }> = {};
    for (const d of Object.values(Difficulty)) {
      const diffAttempts = attemptsStore.filter((a) => a.difficulty === d);
      const diffCorrect = diffAttempts.filter((a) => a.correct).length;
      difficultyCorrectRate[d] = {
        total: diffAttempts.length,
        correct: diffCorrect,
        rate: diffAttempts.length > 0 ? Math.round((diffCorrect / diffAttempts.length) * 100) : 0,
      };
    }

    // Triage level distribution
    const triageDistribution: Record<string, number> = {};
    for (const l of Object.values(TriageLevel)) {
      // Count attempts that targeted cases of this triage level
      triageDistribution[l] = 0;
    }
    // Map caseId to triageLevel for fast lookup
    const caseTriageMap = new Map<string, string>();
    for (const c of cases) {
      caseTriageMap.set(c.id, c.triageLevel);
    }
    for (const a of attemptsStore) {
      const tl = caseTriageMap.get(a.caseId);
      if (tl) {
        triageDistribution[tl] = (triageDistribution[tl] || 0) + 1;
      }
    }

    // Season info
    const participantProgresses = users.map((u) => getSeasonProgress(u, currentSeason));
    const averageProgress = users.length > 0
      ? Math.round(participantProgresses.reduce((sum, p) => sum + p.progressPercent, 0) / users.length)
      : 0;

    const stats = {
      totalUsers,
      totalAttempts,
      totalCases,
      overallCorrectRate,
      averageProgress,
      levelDistribution,
      difficultyDistribution,
      difficultyCorrectRate,
      triageDistribution,
      seasonName: currentSeason.name,
      seasonLevels: currentSeason.levels.length,
    };

    res.json({
      success: true,
      data: stats,
    } satisfies ApiResponse);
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
