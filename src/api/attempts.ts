import { Router, Request, Response } from 'express';
import {
  Attempt, UserProgress, ApiResponse,
  SubmitAttemptRequest, SubmitAttemptResponse,
  UserRole,
} from '../types';
import { getCaseById } from '../data/cases';
import { calculateScore } from '../engine/scoring';
import {
  addXp,
  getSeasonProgress,
  createDefaultSeason,
  createInitialProgress,
} from '../engine/season';

const router = Router();

// ============ In-Memory Stores ============

/** Keyed by userId */
const userSessions = new Map<string, UserProgress>();
const attemptsStore: Attempt[] = [];
const currentSeason = createDefaultSeason();
let nextAttemptId = 1;

// ============ Helper ============

/** Generate a simple unique attempt ID */
function generateAttemptId(): string {
  return `attempt-${nextAttemptId++}-${Date.now()}`;
}

/**
 * Get or create a user session.
 * If the userId is new, auto-register with default role.
 */
function getOrCreateUser(userId: string): UserProgress {
  if (userSessions.has(userId)) {
    return userSessions.get(userId)!;
  }
  const progress = createInitialProgress({
    userId,
    userName: userId,
    role: UserRole.NURSE,
  });
  userSessions.set(userId, progress);
  return progress;
}

// ============ POST /api/attempts ============

router.post('/', (req: Request, res: Response) => {
  try {
    const { caseId, selectedOptionId, timeSpent, userId } = req.body;

    // ── Validate required fields ──
    const missing: string[] = [];
    if (!caseId) missing.push('caseId');
    if (!selectedOptionId) missing.push('selectedOptionId');
    if (timeSpent === undefined || timeSpent === null) missing.push('timeSpent');
    if (!userId) missing.push('userId');

    if (missing.length > 0) {
      res.status(400).json({
        success: false,
        error: `Missing required fields: ${missing.join(', ')}`,
      } satisfies ApiResponse);
      return;
    }

    if (typeof timeSpent !== 'number' || timeSpent < 0) {
      res.status(400).json({
        success: false,
        error: 'timeSpent must be a non-negative number',
      } satisfies ApiResponse);
      return;
    }

    // ── Find case ──
    const caseItem = getCaseById(caseId);
    if (!caseItem) {
      res.status(404).json({
        success: false,
        error: `Case with id "${caseId}" not found`,
      } satisfies ApiResponse);
      return;
    }

    // ── Validate option ──
    const validOptionIds = caseItem.options.map((o) => o.id);
    if (!validOptionIds.includes(selectedOptionId)) {
      res.status(400).json({
        success: false,
        error: `selectedOptionId "${selectedOptionId}" is not a valid option. Valid options: ${validOptionIds.join(', ')}`,
      } satisfies ApiResponse);
      return;
    }

    // ── Get or create user session ──
    const user = getOrCreateUser(userId);

    // ── Scoring ──
    const correct = selectedOptionId === caseItem.correctOptionId;
    const currentStreak = user.streak;

    const score = calculateScore(
      caseItem.difficulty,
      correct,
      timeSpent,
      caseItem.timeLimit,
      currentStreak,
    );

    // ── Update streak ──
    const newStreak = correct ? currentStreak + 1 : 0;

    // ── Update XP ──
    const xpResult = addXp(user.totalXp, score.totalScore);

    // ── Record attempt ──
    const attempt: Attempt = {
      id: generateAttemptId(),
      caseId,
      userId,
      selectedOptionId,
      correct,
      baseScore: score.baseScore,
      timeBonus: score.timeBonus,
      streakBonus: score.streakBonus,
      totalScore: score.totalScore,
      timeSpent,
      difficulty: caseItem.difficulty,
      timestamp: new Date(),
    };
    attemptsStore.push(attempt);

    // ── Update user progress ──
    user.totalXp = xpResult.totalXp;
    user.currentLevel = xpResult.newLevel;
    user.currentSeasonLevel = xpResult.newSeasonLevel;
    user.streak = newStreak;
    user.highestStreak = Math.max(user.highestStreak, newStreak);
    user.totalAttempts += 1;
    if (correct) user.correctAttempts += 1;
    user.completedCaseIds.push(caseId);
    user.attemptIds.push(attempt.id);
    user.lastActiveAt = new Date();

    // Add case to season progress completed list (simplified: track by caseId)
    if (!user.completedCaseIds.includes(caseId)) {
      user.completedCaseIds.push(caseId);
    }

    // ── Build response ──
    const response: SubmitAttemptResponse = {
      correct,
      totalScore: score.totalScore,
      breakdown: {
        baseScore: score.baseScore,
        timeBonus: score.timeBonus,
        streakBonus: score.streakBonus,
      },
      correctOptionId: caseItem.correctOptionId,
      explanation: caseItem.explanation,
      levelUp: xpResult.leveledUp || xpResult.seasonLeveledUp,
      newLevel: xpResult.seasonLeveledUp ? xpResult.newSeasonLevel : undefined,
      streak: newStreak,
    };

    res.json({
      success: true,
      data: response,
    } satisfies ApiResponse<SubmitAttemptResponse>);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

// ============ GET /api/attempts/user/:userId ============

router.get('/user/:userId', (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;

    // Get all attempts for this user, sorted by timestamp desc
    const userAttempts = attemptsStore
      .filter((a) => a.userId === userId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // Recent 5 attempts with case info
    const recent5 = userAttempts.slice(0, 5).map((a) => {
      const caseItem = getCaseById(a.caseId);
      return {
        id: a.id,
        caseId: a.caseId,
        caseTitle: caseItem?.title || '未知病例',
        correct: a.correct,
        totalScore: a.totalScore,
        difficulty: a.difficulty,
        timeSpent: a.timeSpent,
        timestamp: a.timestamp,
      };
    });

    // Today's stats
    const todayStr = new Date().toISOString().split('T')[0];
    const todayAttempts = userAttempts.filter((a) => {
      const d = new Date(a.timestamp).toISOString().split('T')[0];
      return d === todayStr;
    });
    const todayCorrect = todayAttempts.filter((a) => a.correct).length;

    res.json({
      success: true,
      data: {
        recentAttempts: recent5,
        todayStats: {
          totalCases: todayAttempts.length,
          correctCases: todayCorrect,
        },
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

// ============ Exports (for testing and other routes) ============

export function resetAttemptsStore(): void {
  userSessions.clear();
  attemptsStore.length = 0;
  nextAttemptId = 1;
}

export { userSessions, attemptsStore, currentSeason };
export default router;
