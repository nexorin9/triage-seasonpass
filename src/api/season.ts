import { Router, Request, Response } from 'express';
import { ApiResponse, SeasonProgressResponse } from '../types';
import { userSessions, currentSeason, attemptsStore } from './attempts';
import {
  getSeasonProgress,
  resetProgress,
} from '../engine/season';

const router = Router();

// ============ Helper ============

function isAdminRequest(req: Request): boolean {
  if (process.env.ADMIN_KEY && req.headers['x-admin-key'] === process.env.ADMIN_KEY) {
    return true;
  }
  return req.query.admin === 'true';
}

// ============ GET /api/season/leaderboard ============
// Must be defined before /:userId to avoid catching "leaderboard" as userId

router.get('/leaderboard', (_req: Request, res: Response) => {
  try {
    const users = Array.from(userSessions.values());

    // Sort by totalXp descending, take top 20
    const ranked = users
      .sort((a, b) => b.totalXp - a.totalXp)
      .slice(0, 20)
      .map((u, i) => ({
        rank: i + 1,
        userId: u.userId,
        userName: u.userName,
        role: u.role,
        totalXp: u.totalXp,
        currentSeasonLevel: u.currentSeasonLevel,
        totalAttempts: u.totalAttempts,
        correctRate: u.totalAttempts > 0
          ? Math.round((u.correctAttempts / u.totalAttempts) * 100)
          : 0,
        highestStreak: u.highestStreak,
      }));

    res.json({
      success: true,
      data: {
        seasonId: currentSeason.id,
        seasonName: currentSeason.name,
        totalParticipants: userSessions.size,
        leaderboard: ranked,
      },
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

// ============ GET /api/season/progress-bar/:userId ============

router.get('/progress-bar/:userId', (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;
    const user = userSessions.get(userId);
    if (!user) {
      res.status(404).json({
        success: false,
        error: `User "${userId}" not found. Please submit an attempt first to create a session.`,
      } satisfies ApiResponse);
      return;
    }

    const progress = getSeasonProgress(user, currentSeason);
    const remainingLevels = progress.lockedLevels.length;
    // Default ~120s per case estimate
    const avgTimePerCase = 120;

    const progressBar = {
      totalXp: progress.totalXp,
      totalXpRequired: progress.totalXpRequired,
      progressPercent: progress.progressPercent,
      currentLevel: progress.currentSeasonLevel,
      totalLevels: progress.totalLevels,
      completedLevels: progress.completedLevels.length,
      remainingLevels,
      estimatedRemainingCases: progress.estimatedRemaining,
      estimatedTimeMinutes: Math.max(1, Math.round(progress.estimatedRemaining * avgTimePerCase / 60)),
    };

    res.json({
      success: true,
      data: progressBar,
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

// ============ GET /api/season/:userId ============

router.get('/:userId', (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;
    const user = userSessions.get(userId);
    if (!user) {
      res.status(404).json({
        success: false,
        error: `User "${userId}" not found. Please submit an attempt first to create a session.`,
      } satisfies ApiResponse);
      return;
    }

    const progress = getSeasonProgress(user, currentSeason);
    res.json({
      success: true,
      data: progress,
    } satisfies ApiResponse<SeasonProgressResponse>);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

// ============ POST /api/season/reset ============

router.post('/reset', (req: Request, res: Response) => {
  try {
    if (!isAdminRequest(req)) {
      res.status(403).json({
        success: false,
        error: 'Admin access required. Set x-admin-key header or ?admin=true.',
      } satisfies ApiResponse);
      return;
    }

    // Reset all user progress
    for (const [userId, progress] of userSessions.entries()) {
      userSessions.set(userId, resetProgress(progress));
    }

    // Clear attempt records (keep users, just reset their progress above)
    attemptsStore.length = 0;

    res.json({
      success: true,
      message: 'Season reset successfully. All user progress and attempt records have been cleared.',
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
