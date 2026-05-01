// API service layer — re-exports all public types and functions
export {
  // Core request types
  ApiError, NetworkError,
  // Domain types
  Difficulty, TriageLevel,
  // Types
  type VitalSigns, type CaseOption, type CasePublic, type CaseData, type CaseFull,
  type ScoreBreakdown, type AttemptResult,
  type SeasonProgress, type RecentAttempt, type UserAttemptsData,
  type DifficultyStats, type TriageStats, type WeakCategory, type TrendItem,
  type ReportData, type ProgressBarData, type LeaderboardEntry,
  type GetCasesParams, type CreateCasePayload,
  type AdminStats,
  // API functions
  getHealth, getCases, getCase, getCaseAdmin, getCasesAdmin, createCase, updateCase, deleteCase,
  submitAttempt, getUserAttempts,
  getSeasonProgress, getProgressBar, getLeaderboard, resetSeason,
  getReport, getAdminStats,
  // Mock handler
  mockApi,
} from './api';

// Export report (standalone HTML)
export { exportReportHtml } from './exportReport';
export type { ChartSvgs } from './exportReport';
