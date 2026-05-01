import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type {
  SeasonProgress,
  RecentAttempt,
  UserAttemptsData,
  ReportData,
} from '../services/api';
import {
  getSeasonProgress,
  getUserAttempts,
  getReport,
} from '../services/api';
import Card from '../components/Card';
import Button from '../components/Button';
import ProgressBar from '../components/ProgressBar';
import Loading from '../components/Loading';

// ── Helper: days since a timestamp ──
function daysSince(timestamp: number): number {
  return Math.max(1, Math.floor((Date.now() - timestamp) / 86_400_000));
}

// ── Difficulty label map ──
const DIFFICULTY_LABELS: Record<string, string> = {
  TRAINEE: '新手',
  JUNIOR: '初级',
  SENIOR: '高级',
  EXPERT: '专家',
};

const DIFFICULTY_COLORS: Record<string, string> = {
  TRAINEE: '#34a853',
  JUNIOR: '#1a73e8',
  SENIOR: '#f9ab00',
  EXPERT: '#ea4335',
};

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [seasonProgress, setSeasonProgress] = useState<SeasonProgress | null>(null);
  const [attemptsData, setAttemptsData] = useState<UserAttemptsData | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    loadData(user.userId);
  }, [user]);

  async function loadData(userId: string) {
    setLoading(true);
    setError(null);
    try {
      const [progress, attempts, report] = await Promise.all([
        getSeasonProgress(userId).catch(() => null),
        getUserAttempts(userId).catch(() => null),
        getReport(userId).catch(() => null),
      ]);
      setSeasonProgress(progress);
      setAttemptsData(attempts);
      setReportData(report);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载数据失败');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <Loading text="加载仪表盘数据..." />;
  }

  if (error) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center', padding: '3rem 0' }}>
        <p style={{ color: 'var(--danger)' }}>{error}</p>
        <Button onClick={() => loadData(user!.userId)}>重试</Button>
      </div>
    );
  }

  const sp = seasonProgress;
  const ad = attemptsData;
  const rd = reportData;
  const todayStats = ad?.todayStats;
  const recentAttempts = ad?.recentAttempts || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <h1>我的仪表盘</h1>

      {/* ── User info card ── */}
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: 'var(--primary-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              color: 'var(--primary)',
              fontWeight: 600,
            }}
          >
            {user?.username.charAt(0).toUpperCase() || '?'}
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0 }}>{user?.username || '未知用户'}</h3>
            <p style={{ fontSize: '0.8125rem', margin: '0.25rem 0 0' }}>
              {user?.displayRole || '-'} · 已训练 {user ? daysSince(user.createdAt) : 0} 天
            </p>
          </div>
          {rd && (
            <div style={{ textAlign: 'right', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              <div>总 XP: <strong>{rd.stats.totalXp}</strong></div>
              <div>最高连胜: <strong>{rd.stats.highestStreak}</strong></div>
            </div>
          )}
        </div>
      </Card>

      {/* ── Season progress ── */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>当前赛季进度</h3>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
            等级 {sp?.currentSeasonLevel || 1}/{sp?.totalLevels || 20}
          </span>
        </div>
        <div style={{ marginTop: '0.75rem' }}>
          <ProgressBar
            current={sp?.totalXp || 0}
            max={sp?.totalXpRequired || 1000}
            label="季票经验值"
            color="var(--xp-gold)"
          />
        </div>
        {sp ? (
          <p style={{ fontSize: '0.8125rem', marginTop: '0.5rem', color: 'var(--text-secondary)' }}>
            等级 {sp.currentSeasonLevel} · {sp.totalXp}/{sp.totalXpRequired} XP
            {sp.estimatedRemaining > 0 && ` · 还需约 ${sp.estimatedRemaining} 题升至下一关`}
          </p>
        ) : (
          <p style={{ fontSize: '0.8125rem', marginTop: '0.5rem', color: 'var(--text-secondary)' }}>
            暂无赛季数据，开始闯关后自动生成
          </p>
        )}
      </Card>

      {/* ── Today's stats ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
        <Card>
          <h3 style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>今日答题</h3>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--primary)' }}>
            {todayStats?.totalCases || 0}
          </div>
          <p style={{ fontSize: '0.75rem', margin: '0.25rem 0 0' }}>题</p>
        </Card>
        <Card>
          <h3 style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>今日正确率</h3>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--secondary)' }}>
            {todayStats && todayStats.totalCases > 0
              ? `${Math.round((todayStats.correctCases / todayStats.totalCases) * 100)}%`
              : '-'}
          </div>
          <p style={{ fontSize: '0.75rem', margin: '0.25rem 0 0' }}>
            {todayStats && todayStats.totalCases > 0
              ? `${todayStats.correctCases}/${todayStats.totalCases} 正确`
              : '暂无记录'}
          </p>
        </Card>
        <Card>
          <h3 style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>总正确率</h3>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--secondary)' }}>
            {rd ? `${rd.stats.correctRate}%` : '-'}
          </div>
          <p style={{ fontSize: '0.75rem', margin: '0.25rem 0 0' }}>
            {rd ? `平均 ${rd.stats.averageScore} 分/题` : '暂无记录'}
          </p>
        </Card>
        <Card>
          <h3 style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>最高分</h3>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--xp-gold)' }}>
            {rd ? rd.stats.highestScore : '-'}
          </div>
          <p style={{ fontSize: '0.75rem', margin: '0.25rem 0 0' }}>
            {rd ? `平均用时 ${rd.stats.averageTime}s` : ''}
          </p>
        </Card>
      </div>

      {/* ── Recent attempts ── */}
      <Card>
        <h3>最近答题</h3>
        {recentAttempts.length === 0 ? (
          <p style={{ fontSize: '0.875rem' }}>还没有答题记录，开始闯关吧！</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {recentAttempts.map((a) => (
              <AttemptRow key={a.id} attempt={a} />
            ))}
          </div>
        )}
      </Card>

      {/* ── Quick actions ── */}
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', paddingBottom: '1rem' }}>
        <Button onClick={() => navigate('/season')}>
          查看季票
        </Button>
        <Button variant="secondary" onClick={() => navigate('/report')}>
          查看报告
        </Button>
      </div>
    </div>
  );
};

// ── Single attempt row component ──
const AttemptRow: React.FC<{ attempt: RecentAttempt }> = ({ attempt }) => {
  const isCorrect = attempt.correct;
  const timeStr = attempt.timeSpent < 60
    ? `${attempt.timeSpent}s`
    : `${Math.floor(attempt.timeSpent / 60)}m${Math.round(attempt.timeSpent % 60)}s`;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.625rem 0.75rem',
        borderRadius: 8,
        background: isCorrect ? 'var(--secondary-light)' : 'var(--danger-light)',
        fontSize: '0.875rem',
        border: `1px solid ${isCorrect ? 'var(--secondary)' : 'var(--danger)'}`,
      }}
    >
      {/* Correct/wrong icon */}
      <span style={{ fontSize: '1.1rem' }}>
        {isCorrect ? '✓' : '✗'}
      </span>

      {/* Case title */}
      <span style={{ flex: 1, fontWeight: 500, color: 'var(--text)' }}>
        {attempt.caseTitle}
      </span>

      {/* Difficulty badge */}
      <span
        style={{
          fontSize: '0.75rem',
          padding: '0.125rem 0.5rem',
          borderRadius: 4,
          background: DIFFICULTY_COLORS[attempt.difficulty] || '#9aa0a6',
          color: '#fff',
          fontWeight: 500,
        }}
      >
        {DIFFICULTY_LABELS[attempt.difficulty] || attempt.difficulty}
      </span>

      {/* Score */}
      <span style={{ fontWeight: 700, color: isCorrect ? 'var(--secondary)' : 'var(--danger)', minWidth: 40, textAlign: 'right' }}>
        {isCorrect ? `+${attempt.totalScore}` : '0'}
      </span>

      {/* Time */}
      <span style={{ color: 'var(--text-light)', fontSize: '0.75rem', minWidth: 40, textAlign: 'right' }}>
        {timeStr}
      </span>
    </div>
  );
};

export default Dashboard;
