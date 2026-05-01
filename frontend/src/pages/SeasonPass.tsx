import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { SeasonProgress, ReportData } from '../services/api';
import { getSeasonProgress, getReport } from '../services/api';
import Card from '../components/Card';
import Button from '../components/Button';
import Loading from '../components/Loading';

// ── Level constants (must match backend season.ts) ──
const LEVEL_NAMES = [
  '初识分诊', '基础评估', '体温判断', '外伤处理', '疼痛评估',
  '胸痛鉴别', '呼吸困难', '腹痛诊断', '意识障碍', '中毒急救',
  '多伤复合', '儿科分诊', '老年急诊', '心血管危象', '感染性休克',
  '隐匿危重', '时间竞速', '决策压力', '罕见病例', '终极考验',
];

const TOTAL_LEVELS = 20;

/** XP thresholds for each level unlock (from backend) */
const LEVEL_UNLOCK_XP: number[] = [
  0, 200, 500, 800, 1200, 1600, 2000, 2500, 3000, 3500,
  4000, 4600, 5200, 5800, 6500, 7200, 8000, 8800, 9600, 10500,
];

/** Difficulty band for each level (0-based index) */
const BAND_INDEX = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3];

const BANDS = [
  { label: '新手阶段', diff: 'TRAINEE', color: '#34a853', bg: '#e6f4ea' },
  { label: '初级阶段', diff: 'JUNIOR', color: '#1a73e8', bg: '#e8f0fe' },
  { label: '高级阶段', diff: 'SENIOR', color: '#f9ab00', bg: '#fef7e0' },
  { label: '专家阶段', diff: 'EXPERT', color: '#ea4335', bg: '#fce8e6' },
];

// ── Star rating component ──
const Stars: React.FC<{ count: number; max?: number }> = ({ count, max = 3 }) => (
  <span style={{ color: '#f9ab00', fontSize: '0.75rem', letterSpacing: 1 }}>
    {'★'.repeat(Math.min(count, max))}{'☆'.repeat(Math.max(0, max - count))}
  </span>
);

// ── Main component ──
const SeasonPass: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [seasonProgress, setSeasonProgress] = useState<SeasonProgress | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [animReady, setAnimReady] = useState(false);

  useEffect(() => {
    if (!user) return;
    loadData(user.userId);
  }, [user]);

  async function loadData(userId: string) {
    setLoading(true);
    setError(null);
    try {
      const [progress, report] = await Promise.all([
        getSeasonProgress(userId),
        getReport(userId).catch(() => null),
      ]);
      setSeasonProgress(progress);
      setReportData(report);
      // trigger staggered animation after render
      setTimeout(() => setAnimReady(true), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载赛季数据失败');
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <Loading text="加载赛季通行证..." />;

  if (error) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center', padding: '3rem 0' }}>
        <p style={{ color: 'var(--danger)' }}>{error}</p>
        <Button onClick={() => loadData(user!.userId)}>重试</Button>
      </div>
    );
  }

  if (!seasonProgress) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center', padding: '3rem 0' }}>
        <p style={{ color: 'var(--text-secondary)' }}>暂无赛季数据</p>
        <Button onClick={() => navigate('/challenge/1')}>开始闯关</Button>
      </div>
    );
  }

  const sp = seasonProgress;
  const totalXp = sp.totalXp;
  const maxXp = sp.totalXpRequired;

  // ── Helper: level status from stored arrays ──
  function getLevelStatus(levelId: number): 'completed' | 'unlocked' | 'locked' {
    if (sp.completedLevels.includes(levelId)) return 'completed';
    if (sp.unlockedLevels.includes(levelId)) return 'unlocked';
    return 'locked';
  }

  // ── Build level nodes data ──
  const levelNodes = Array.from({ length: TOTAL_LEVELS }, (_, i) => {
    const levelId = i + 1;
    const status = getLevelStatus(levelId);
    const band = BANDS[BAND_INDEX[i]];
    return {
      id: levelId,
      name: LEVEL_NAMES[i],
      status,
      difficulty: band.diff,
      bandColor: band.color,
      requiredXp: LEVEL_UNLOCK_XP[i],
    };
  });

  // ── Difficulty stats for star ratings ──
  const diffStats = reportData?.stats;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── Inline responsive styles ── */}
      <style>{`
        @media (max-width: 600px) {
          .sp-level-grid {
            grid-template-columns: repeat(3, 1fr) !important;
          }
          .sp-level-node {
            padding: 0.5rem 0.25rem !important;
          }
          .sp-level-circle {
            width: 34px !important;
            height: 34px !important;
            font-size: 0.75rem !important;
          }
          .sp-level-name {
            font-size: 0.625rem !important;
          }
          .sp-progress-label {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 0.25rem !important;
          }
        }
        @media (max-width: 400px) {
          .sp-level-grid {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
      `}</style>
      {/* ── Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ margin: 0 }}>赛季通行证</h1>
          <p style={{ fontSize: '0.875rem', margin: '0.25rem 0 0' }}>
            {sp.seasonName || '急诊分诊训练季'} — 闯关积累经验值，解锁更高难度关卡
          </p>
        </div>
        <Button onClick={() => navigate('/challenge/1')}>开始闯关</Button>
      </div>

      {/* ── XP Progress Bar with Milestones ── */}
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.9375rem' }}>季票进度</h3>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
            Lv.{sp.currentSeasonLevel}/{sp.totalLevels}
          </span>
        </div>

        <div style={{ position: 'relative', marginBottom: '0.5rem' }}>
          {/* Bar background */}
          <div
            style={{
              height: 14,
              background: 'var(--season-bar-bg)',
              borderRadius: 7,
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {/* Bar fill */}
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, sp.progressPercent)}%`,
                background: 'linear-gradient(90deg, #1a73e8, #f9ab00)',
                borderRadius: 7,
                transition: 'width 0.6s ease',
              }}
            />
            {/* Milestone markers */}
            {[25, 50, 75].map((pct) => (
              <div
                key={pct}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: `${pct}%`,
                  width: 2,
                  height: '100%',
                  background: 'rgba(255,255,255,0.5)',
                }}
              />
            ))}
          </div>

          {/* Milestone labels */}
          <div className="sp-progress-label" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, padding: '0 0', fontSize: '0.6875rem', color: 'var(--text-light)' }}>
            <span>{totalXp}/{maxXp} XP</span>
            <span>{sp.progressPercent}%</span>
          </div>
        </div>

        {sp.estimatedRemaining > 0 && (
          <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
            还需约 {sp.estimatedRemaining} 题可升至下一关
          </p>
        )}
      </Card>

      {/* ── Level Grid ── */}
      {BANDS.map((band, bandIdx) => {
        const bandLevels = levelNodes.filter((n) => BAND_INDEX[n.id - 1] === bandIdx);
        if (bandLevels.length === 0) return null;

        return (
          <Card key={band.diff}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.9375rem', color: band.color }}>{band.label}</h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                {bandLevels.filter((l) => l.status === 'completed').length}/{bandLevels.length}
              </span>
            </div>

            <div
              className="sp-level-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))',
                gap: '0.75rem',
              }}
            >
              {bandLevels.map((level, idx) => {
                const isCompleted = level.status === 'completed';
                const isUnlocked = level.status === 'unlocked';
                const isLocked = level.status === 'locked';

                return (
                  <LevelNode
                    key={level.id}
                    level={level}
                    isCompleted={isCompleted}
                    isUnlocked={isUnlocked}
                    isLocked={isLocked}
                    bandColor={band.color}
                    bandBg={band.bg}
                    animDelay={idx * 50}
                    animReady={animReady}
                    correctRate={diffStats?.correctRate}
                    onChallenge={() => navigate(`/challenge/${level.id}`)}
                  />
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
};

// ── Level Node Component ──
interface LevelNodeProps {
  level: {
    id: number;
    name: string;
    status: string;
    difficulty: string;
    bandColor: string;
    requiredXp: number;
  };
  isCompleted: boolean;
  isUnlocked: boolean;
  isLocked: boolean;
  bandColor: string;
  bandBg: string;
  animDelay: number;
  animReady: boolean;
  correctRate?: number;
  onChallenge: () => void;
}

const LevelNode: React.FC<LevelNodeProps> = ({
  level,
  isCompleted,
  isUnlocked,
  isLocked,
  bandColor,
  bandBg,
  animDelay,
  animReady,
  correctRate,
  onChallenge,
}) => {
  // stagger animation
  const nodeStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.375rem',
    padding: '0.625rem 0.375rem',
    borderRadius: 10,
    position: 'relative',
    cursor: isUnlocked ? 'pointer' : 'default',
    background: isCompleted ? bandBg : '#f8f9fa',
    border: `1px solid ${isCompleted ? bandColor : isUnlocked ? bandColor : '#e8eaed'}`,
    opacity: animReady ? 1 : 0,
    transform: animReady ? 'translateY(0)' : 'translateY(8px)',
    transition: `opacity 0.3s ease ${animDelay}ms, transform 0.3s ease ${animDelay}ms, box-shadow 0.2s ease`,
    ...(isUnlocked ? { ':hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.12)' } } : {}),
  };

  return (
    <div
      className="sp-level-node"
      style={nodeStyle}
      onClick={isUnlocked ? onChallenge : undefined}
      role={isUnlocked ? 'button' : undefined}
      tabIndex={isUnlocked ? 0 : undefined}
      onKeyDown={isUnlocked ? (e: React.KeyboardEvent) => { if (e.key === 'Enter') onChallenge(); } : undefined}
    >
      {/* Number circle */}
      <div
        className="sp-level-circle"
        style={{
          background: isCompleted ? bandColor : isUnlocked ? '#fff' : '#f1f3f4',
          color: isCompleted ? '#fff' : isUnlocked ? bandColor : '#9aa0a6',
          border: isUnlocked ? `2px solid ${bandColor}` : 'none',
          transition: 'transform 0.2s ease',
          flexShrink: 0,
        }}
      >
        {isCompleted ? '✓' : level.id}
      </div>

      {/* Level name */}
      <span
        className="sp-level-name"
        style={{
          fontSize: '0.6875rem',
          fontWeight: 500,
          color: isLocked ? 'var(--text-light)' : 'var(--text)',
          textAlign: 'center',
          lineHeight: 1.3,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
        }}
      >
        {level.name}
      </span>

      {/* Status indicator */}
      {isCompleted && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.125rem' }}>
          <Stars count={correctRate && correctRate >= 80 ? 3 : correctRate && correctRate >= 60 ? 2 : 1} />
          <span style={{ fontSize: '0.625rem', color: 'var(--secondary)', fontWeight: 500 }}>已通关</span>
        </div>
      )}
      {isUnlocked && (
        <span style={{ fontSize: '0.625rem', color: bandColor, fontWeight: 600, padding: '0.125rem 0.375rem', borderRadius: 4, background: bandBg }}>
          可挑战
        </span>
      )}
      {isLocked && (
        <span style={{ fontSize: '0.625rem', color: 'var(--text-light)', textAlign: 'center', lineHeight: 1.2 }}>
          需 {level.requiredXp} XP
        </span>
      )}
    </div>
  );
};

export default SeasonPass;
