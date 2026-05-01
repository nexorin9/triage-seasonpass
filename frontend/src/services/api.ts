// ====================================================================
// Triage-SeasonPass — Frontend API Service Layer
// ====================================================================
// Handles all HTTP communication with the backend:
//  - Base URL from VITE_API_URL env var (fallback '/api' via Vite proxy)
//  - Unified request() with timeout, error wrapping, and status parsing
//  - Typed response helpers for every backend endpoint
//  - MockApiHandler class for offline / dev-only development
// ====================================================================

// ===================== Configuration =====================

const BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '/api';
const DEFAULT_TIMEOUT_MS = 30_000;

// ===================== Shared Response Types =====================
// Mirrors the backend ApiResponse<T> contract

export interface ApiResponseWrapper<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// ===================== Domain Types =====================

export const Difficulty = {
  TRAINEE: 'TRAINEE',
  JUNIOR: 'JUNIOR',
  SENIOR: 'SENIOR',
  EXPERT: 'EXPERT',
} as const;
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty];

export const TriageLevel = {
  I: 'I',
  II: 'II',
  III: 'III',
  IV: 'IV',
} as const;
export type TriageLevel = (typeof TriageLevel)[keyof typeof TriageLevel];

export interface VitalSigns {
  temperature?: string;
  heartRate?: string;
  bloodPressure?: string;
  respiratoryRate?: string;
  oxygenSaturation?: string;
  consciousness?: string;
}

export interface CaseOption {
  id: string;
  label: string;
  triageLevel: string;
  description: string;
}

/** Public case view (no correctOptionId) */
export interface CasePublic {
  id: string;
  title: string;
  description: string;
  chiefComplaint: string;
  vitals: VitalSigns;
  medicalHistory?: string;
  difficulty: string;
  triageLevel: string;
  options: CaseOption[];
  tags: string[];
  timeLimit: number;
}

/** Admin case view (includes correctOptionId) */
/** Backward-compatible alias for CasePublic */
export type CaseData = CasePublic;

export interface CaseFull extends CasePublic {
  correctOptionId: string;
  explanation: string;
  createdAt?: string;
}

export interface ScoreBreakdown {
  baseScore: number;
  timeBonus: number;
  streakBonus: number;
}

export interface AttemptResult {
  correct: boolean;
  totalScore: number;
  breakdown: ScoreBreakdown;
  correctOptionId: string;
  explanation: string;
  levelUp: boolean;
  newLevel?: number;
  streak: number;
}

// ---- Season / Dashboard Types ----

export interface SeasonProgress {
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
  estimatedRemaining: number;
}

export interface RecentAttempt {
  id: string;
  caseId: string;
  caseTitle: string;
  correct: boolean;
  totalScore: number;
  difficulty: string;
  timeSpent: number;
  timestamp: string | Date;
}

export interface UserAttemptsData {
  recentAttempts: RecentAttempt[];
  todayStats: {
    totalCases: number;
    correctCases: number;
  };
}

export interface DifficultyStats {
  total: number;
  correct: number;
  correctRate: number;
  averageScore: number;
}

export interface TriageStats {
  total: number;
  correct: number;
  correctRate: number;
}

export interface WeakCategory {
  category: string;
  correctRate: number;
  suggestion: string;
}

export interface TrendItem {
  date: string;
  score: number;
  correct: boolean;
}

export interface ReportData {
  user: {
    name: string;
    role: string;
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
  byDifficulty: Record<string, DifficultyStats>;
  byTriageLevel: Record<string, TriageStats>;
  weakCategories: WeakCategory[];
  trend: TrendItem[];
}

// ---- Additional Types ----

export interface ProgressBarData {
  completedLevels: number[];
  lockedLevels: number[];
  unlockedLevels: number[];
  estimatedRemaining: number;
  estimatedTimeMinutes: number;
  progressPercent: number;
}

export interface LeaderboardEntry {
  userId: string;
  userName: string;
  totalXp: number;
  correctRate: number;
  highestStreak: number;
}

// ===================== Error Handling =====================

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

// ===================== Core Request Function =====================

interface RequestOptions extends RequestInit {
  timeout?: number;
}

async function request<T>(path: string, options?: RequestOptions): Promise<T> {
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      ...options,
      // Strip non-standard keys before passing to fetch
      ...(options ? { timeout: undefined } : {}),
    });

    // Response is NOT ok (4xx / 5xx)
    if (!res.ok) {
      let errorMsg: string;
      try {
        const body: ApiResponseWrapper = await res.json();
        errorMsg = body.error || body.message || `HTTP ${res.status}`;
      } catch {
        errorMsg = `HTTP ${res.status} ${res.statusText}`;
      }
      throw new ApiError(errorMsg, res.status);
    }

    const json: ApiResponseWrapper<T> = await res.json();
    if (!json.success) {
      throw new ApiError(json.error || 'Unknown server error', res.status);
    }
    return json.data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new NetworkError(`Request timed out after ${timeout}ms: ${path}`);
    }
    if (err instanceof TypeError) {
      throw new NetworkError(`Network error: ${err.message}`);
    }
    throw new NetworkError(`Unexpected error: ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

// ===================== Health =====================

export async function getHealth(): Promise<{ status: string; timestamp: string; uptime: number }> {
  return request('/health');
}

// ===================== Cases =====================

export interface GetCasesParams {
  difficulty?: Difficulty | string;
  limit?: number;
}

export async function getCases(params?: GetCasesParams): Promise<CasePublic[]> {
  const query = new URLSearchParams();
  if (params?.difficulty) query.set('difficulty', params.difficulty);
  if (params?.limit != null) query.set('limit', String(params.limit));
  const qs = query.toString();
  return request<CasePublic[]>(`/cases${qs ? `?${qs}` : ''}`);
}

/** Fetch a single case (public view — no correctOptionId). */
export async function getCase(id: string): Promise<CasePublic> {
  return request<CasePublic>(`/cases/${id}`);
}

/** Fetch a single case with admin-level detail (includes correctOptionId). */
export async function getCaseAdmin(id: string): Promise<CaseFull> {
  return request<CaseFull>(`/cases/${id}?admin=true`);
}

/** Fetch all cases with admin-level detail (includes correctOptionId). */
export async function getCasesAdmin(params?: GetCasesParams): Promise<CaseFull[]> {
  const query = new URLSearchParams();
  query.set('admin', 'true');
  if (params?.difficulty) query.set('difficulty', params.difficulty);
  if (params?.limit != null) query.set('limit', String(params.limit));
  const qs = query.toString();
  return request<CaseFull[]>(`/cases${qs ? `?${qs}` : ''}`);
}

export interface CreateCasePayload {
  title: string;
  description: string;
  chiefComplaint: string;
  vitals: VitalSigns;
  medicalHistory?: string;
  difficulty: string;
  triageLevel: string;
  options: CaseOption[];
  correctOptionId: string;
  explanation: string;
  tags: string[];
  timeLimit: number;
}

/** Create a new case (admin only). */
export async function createCase(data: CreateCasePayload): Promise<CaseFull> {
  return request<CaseFull>('/cases', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** Update a case by id (admin only). */
export async function updateCase(id: string, data: Partial<CreateCasePayload>): Promise<CaseFull> {
  return request<CaseFull>(`/cases/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

/** Delete a case by id (admin only). */
export async function deleteCase(id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/cases/${id}`, {
    method: 'DELETE',
  });
}

// ===================== Attempts =====================

export interface SubmitAttemptPayload {
  caseId: string;
  selectedOptionId: string;
  timeSpent: number;
  userId: string;
}

/** Submit an answer and receive scoring + feedback. */
export async function submitAttempt(
  caseId: string,
  selectedOptionId: string,
  timeSpent: number,
  userId: string,
): Promise<AttemptResult> {
  return request<AttemptResult>('/attempts', {
    method: 'POST',
    body: JSON.stringify({ caseId, selectedOptionId, timeSpent, userId }),
  });
}

/** Get a user's recent attempts + today's stats. */
export async function getUserAttempts(userId: string): Promise<UserAttemptsData> {
  return request<UserAttemptsData>(`/attempts/user/${userId}`);
}

// ===================== Season =====================

/** Get current season progress for a user. */
export async function getSeasonProgress(userId: string): Promise<SeasonProgress> {
  return request<SeasonProgress>(`/season/${userId}`);
}

/** Get progress-bar detail (remaining, estimated time). */
export async function getProgressBar(userId: string): Promise<ProgressBarData> {
  return request<ProgressBarData>(`/season/progress-bar/${userId}`);
}

/** Get the anonymous leaderboard (top 20 by XP). */
export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  return request<LeaderboardEntry[]>('/season/leaderboard');
}

/** Reset the season (admin only). */
export async function resetSeason(adminKey?: string): Promise<{ reset: boolean }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminKey) headers['x-admin-key'] = adminKey;
  return request<{ reset: boolean }>('/season/reset', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
}

// ===================== Report =====================

/** Get a user's complete training report. */
export async function getReport(userId: string): Promise<ReportData> {
  return request<ReportData>(`/report/${userId}`);
}

// ===================== Admin =====================

export interface AdminStats {
  totalUsers: number;
  totalAttempts: number;
  totalCases: number;
  overallCorrectRate: number;
  averageProgress: number;
  levelDistribution: Record<string, number>;
  difficultyDistribution: Record<string, number>;
  difficultyCorrectRate: Record<string, { total: number; correct: number; rate: number }>;
  triageDistribution: Record<string, number>;
  seasonName: string;
  seasonLevels: number;
}

/** Get overall season statistics (admin only). */
export async function getAdminStats(): Promise<AdminStats> {
  return request<AdminStats>('/admin/stats');
}

// ===================== Mock Handler (Development) =====================

/**
 * MockApiHandler — light-weight alternative when the backend is unavailable.
 * Returns hard-coded placeholder data for every endpoint so the UI can be
 * developed / tested without a running server.
 *
 * Usage:
 *   import { mockApi } from '../services/api';
 *   const cases = await mockApi.getCases();
 */
export const mockApi = {
  // ---- Health ----
  getHealth: async () => ({ status: 'ok', timestamp: new Date().toISOString(), uptime: 99999 }),

  // ---- Cases ----
  getCases: async (_params?: GetCasesParams): Promise<CasePublic[]> => {
    return [];
  },

  getCase: async (id: string): Promise<CasePublic> => {
    throw new Error(`MockApi: case "${id}" not available in offline mode`);
  },

  // ---- Attempts ----
  submitAttempt: async (
    _caseId: string,
    selectedOptionId: string,
    _timeSpent: number,
    _userId: string,
  ): Promise<AttemptResult> => ({
    correct: true,
    totalScore: 250,
    breakdown: { baseScore: 200, timeBonus: 30, streakBonus: 20 },
    correctOptionId: selectedOptionId,
    explanation: 'Mock: correct answer.',
    levelUp: false,
    streak: 1,
  }),

  getUserAttempts: async (_userId: string): Promise<UserAttemptsData> => ({
    recentAttempts: [],
    todayStats: { totalCases: 0, correctCases: 0 },
  }),

  // ---- Season ----
  getSeasonProgress: async (_userId: string): Promise<SeasonProgress> => ({
    seasonId: 'season-1',
    seasonName: '急诊分诊训练赛季',
    totalXp: 450,
    totalXpRequired: 11000,
    progressPercent: 4.1,
    currentLevel: 1,
    currentSeasonLevel: 1,
    totalLevels: 20,
    unlockedLevels: [1, 2],
    completedLevels: [1],
    lockedLevels: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    estimatedRemaining: 55,
  }),

  // ---- Report ----
  getReport: async (userId: string): Promise<ReportData> => ({
    user: { name: userId, role: '护士', joinedDays: 1 },
    stats: {
      totalCases: 0, correctRate: 0, averageScore: 0,
      highestScore: 0, totalXp: 0, currentLevel: 0,
      highestStreak: 0, averageTime: 0,
    },
    byDifficulty: {},
    byTriageLevel: {},
    weakCategories: [],
    trend: [],
  }),
};
