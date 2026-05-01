import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, Cell,
} from 'recharts';
import { useAuth } from '../hooks/useAuth';
import { getReport } from '../services/api';
import type { ReportData } from '../services/api';
import { exportReportHtml } from '../services/exportReport';
import type { ChartSvgs } from '../services/exportReport';
import Card from '../components/Card';
import Button from '../components/Button';
import Loading from '../components/Loading';

// ── Helpers ──

const DIFFICULTY_LABELS: Record<string, string> = {
  TRAINEE: '新手级',
  JUNIOR: '初级',
  SENIOR: '高级',
  EXPERT: '专家级',
};

const DIFFICULTY_ORDER = ['TRAINEE', 'JUNIOR', 'SENIOR', 'EXPERT'];

const DIFFICULTY_COLORS: Record<string, string> = {
  TRAINEE: '#34a853',
  JUNIOR: '#1a73e8',
  SENIOR: '#f9ab00',
  EXPERT: '#ea4335',
};

const TRIAGE_LABELS: Record<string, string> = {
  I: 'I级（复苏）',
  II: 'II级（危急）',
  III: 'III级（紧急）',
  IV: 'IV级（非紧急）',
};

const TRIAGE_ORDER = ['I', 'II', 'III', 'IV'];

const TRIAGE_COLORS: Record<string, string> = {
  I: '#ea4335',
  II: '#fbbc04',
  III: '#34a853',
  IV: '#1a73e8',
};

function formatRate(v: number): string {
  return `${Math.round(v * 10) / 10}%`;
}

function formatTime(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m${s}s`;
}

// ── Stat Card ──

const StatBox: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div
    style={{
      textAlign: 'center',
      padding: '1rem 0.75rem',
      background: '#f8f9fa',
      borderRadius: '8px',
    }}
  >
    <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1a73e8' }}>{value}</div>
    <div style={{ fontSize: '0.75rem', color: '#5f6368', marginTop: '0.25rem' }}>{label}</div>
  </div>
);

// ── Section Title ──

const SectionTitle: React.FC<{ title: string }> = ({ title }) => (
  <h2 style={{ fontSize: '1.15rem', margin: '0 0 0.75rem', color: '#202124' }}>{title}</h2>
);

// ── Difficulty Card ──

const DifficultyCard: React.FC<{
  label: string;
  color: string;
  total: number;
  correctRate: number;
  averageScore: number;
}> = ({ label, color, total, correctRate, averageScore }) => (
  <div
    style={{
      padding: '1rem',
      borderRadius: '8px',
      border: `1px solid ${color}33`,
      background: '#fff',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
      <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, display: 'block' }} />
      <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{label}</span>
    </div>
    <div style={{ fontSize: '0.8rem', color: '#5f6368', lineHeight: 1.8 }}>
      题数：{total} &nbsp;|&nbsp; 正确率：{formatRate(correctRate)}
    </div>
    <div style={{ fontSize: '0.8rem', color: '#5f6368', lineHeight: 1.8 }}>
      平均分：{averageScore}
    </div>
  </div>
);

// ── Weak Category Row ──

const WeakCategoryRow: React.FC<{
  category: string;
  correctRate: number;
  suggestion: string;
}> = ({ category, correctRate, suggestion }) => {
  const barColor = correctRate < 50 ? '#ea4335' : correctRate < 70 ? '#f9ab00' : '#34a853';
  return (
    <div style={{ marginBottom: '0.6rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.85rem',
          marginBottom: '0.2rem',
        }}
      >
        <span style={{ fontWeight: 500 }}>{category}</span>
        <span style={{ color: barColor, fontWeight: 600 }}>{formatRate(correctRate)}</span>
      </div>
      <div style={{ background: '#e8eaed', borderRadius: '4px', height: 8, overflow: 'hidden' }}>
        <div
          style={{
            width: `${correctRate}%`,
            background: barColor,
            height: '100%',
            borderRadius: '4px',
            transition: 'width 0.6s ease',
          }}
        />
      </div>
      <div style={{ fontSize: '0.75rem', color: '#5f6368', marginTop: '0.15rem' }}>{suggestion}</div>
    </div>
  );
};

// ── Custom Tooltip ──

const ChartTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name: string; value: number; color?: string }>;
  label?: string;
  formatter?: (v: number) => string;
}> = ({ active, payload, label, formatter }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #dadce0',
        borderRadius: '8px',
        padding: '0.5rem 0.75rem',
        fontSize: '0.8rem',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>{label}</div>
      {payload.map((entry, idx) => (
        <div key={idx} style={{ color: entry.color || '#333' }}>
          {entry.name}: {formatter ? formatter(entry.value) : entry.value}
        </div>
      ))}
    </div>
  );
};

// ── Empty State ──

const EmptyState: React.FC<{ onStart: () => void }> = ({ onStart }) => (
  <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📊</div>
    <h2>还没有训练数据</h2>
    <p style={{ marginBottom: '1.5rem' }}>开始闯关后，这里会展示您的训练报告和趋势分析。</p>
    <Button onClick={onStart}>开始闯关</Button>
  </div>
);

// ── Report Page ──

const Report: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getReport(user.userId);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载报告失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.userId]);

  // Refs for chart SVG capture (export as HTML)
  const trendChartRef = useRef<HTMLDivElement>(null);
  const diffChartRef = useRef<HTMLDivElement>(null);
  const triageChartRef = useRef<HTMLDivElement>(null);

  const getChartSvg = (el: HTMLDivElement | null): string | undefined => {
    const svg = el?.querySelector('.recharts-wrapper svg');
    return svg ? new XMLSerializer().serializeToString(svg) : undefined;
  };

  const handleExportHtml = useCallback(() => {
    if (!report) return;
    const svgs: ChartSvgs = {
      trendSvg: getChartSvg(trendChartRef.current),
      difficultySvg: getChartSvg(diffChartRef.current),
      triageSvg: getChartSvg(triageChartRef.current),
    };
    exportReportHtml(report, svgs);
  }, [report]);

  if (loading) return <Loading />;

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
        <h2>加载失败</h2>
        <p style={{ color: '#ea4335', marginBottom: '1rem' }}>{error}</p>
        <Button onClick={fetchReport}>重试</Button>
      </div>
    );
  }

  if (!report || report.stats.totalCases === 0) {
    return <EmptyState onStart={() => navigate('/season')} />;
  }

  const { user: userInfo, stats, byDifficulty, byTriageLevel, weakCategories, trend } = report;

  // Data for trend chart
  const trendData = trend.length > 1 ? trend : trend.length === 1 ? [
    { date: '开始', score: 0, correct: false },
    ...trend,
  ] : [];

  // Data for triage bar chart
  const triageChartData = TRIAGE_ORDER.map((tl) => ({
    name: TRIAGE_LABELS[tl] || tl,
    correctRate: byTriageLevel[tl]?.correctRate ?? 0,
    total: byTriageLevel[tl]?.total ?? 0,
  })).filter((d) => d.total > 0);

  // Data for difficulty bar chart
  const diffChartData = DIFFICULTY_ORDER
    .filter((d) => byDifficulty[d]?.total > 0)
    .map((d) => ({
      name: DIFFICULTY_LABELS[d] || d,
      correctRate: byDifficulty[d]?.correctRate ?? 0,
      score: byDifficulty[d]?.averageScore ?? 0,
    }));

  return (
    <div
      className="report-page"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0 }}>训练报告</h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
            {userInfo.name} · {userInfo.role} · 加入 {userInfo.joinedDays} 天
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button variant="secondary" size="sm" onClick={handleExportHtml}>
            📄 导出为 HTML
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            🖨️ 打印报告
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <SectionTitle title="总体统计" />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
          gap: '0.6rem',
        }}
      >
        <StatBox label="总答题数" value={stats.totalCases} />
        <StatBox label="正确率" value={formatRate(stats.correctRate)} />
        <StatBox label="最高连胜" value={`${stats.highestStreak}🔥`} />
        <StatBox label="平均分" value={stats.averageScore} />
        <StatBox label="最高分" value={stats.highestScore} />
        <StatBox label="总 XP" value={stats.totalXp} />
        <StatBox label="当前等级" value={`Lv.${stats.currentLevel}`} />
        <StatBox label="平均用时" value={formatTime(stats.averageTime)} />
      </div>

      {/* Score Trend */}
      <Card>
        <SectionTitle title="分数趋势" />
        {trendData.length < 2 ? (
          <div
            style={{
              height: 200,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#9aa0a6',
              fontSize: '0.875rem',
            }}
          >
            数据不足 — 至少需要 2 天的数据才能绘制趋势图
          </div>
        ) : (
          <div ref={trendChartRef}>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8eaed" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12, fill: '#5f6368' }}
                tickFormatter={(v: string) => v.slice(5)}
              />
              <YAxis tick={{ fontSize: 12, fill: '#5f6368' }} />
              <Tooltip content={<ChartTooltip formatter={(v) => `${v}分`} />} />
              <Line
                type="monotone"
                dataKey="score"
                name="平均分"
                stroke="#1a73e8"
                strokeWidth={2}
                dot={{ r: 4, fill: '#1a73e8' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Difficulty Breakdown */}
      <Card>
        <SectionTitle title="难度等级表现" />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {DIFFICULTY_ORDER
            .filter((d) => byDifficulty[d]?.total > 0)
            .map((d) => (
              <DifficultyCard
                key={d}
                label={DIFFICULTY_LABELS[d] || d}
                color={DIFFICULTY_COLORS[d] || '#999'}
                total={byDifficulty[d].total}
                correctRate={byDifficulty[d].correctRate}
                averageScore={byDifficulty[d].averageScore}
              />
            ))}
        </div>
        {diffChartData.length > 1 && (
          <div ref={diffChartRef} style={{ marginTop: '1rem' }}>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={diffChartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8eaed" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#5f6368' }} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#5f6368' }}
                  domain={[0, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                />
                <Tooltip content={<ChartTooltip formatter={(v) => formatRate(v)} />} />
                <Bar dataKey="correctRate" name="正确率" radius={[4, 4, 0, 0]}>
                  {diffChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        DIFFICULTY_COLORS[
                          DIFFICULTY_ORDER.find(
                            (d) => DIFFICULTY_LABELS[d] === entry.name,
                          ) || ''
                        ] || '#1a73e8'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Triage Level Correct Rate */}
      {triageChartData.length > 0 && (
        <Card>
          <SectionTitle title="分诊级别正确率" />
          <div ref={triageChartRef}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={triageChartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8eaed" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#5f6368' }} />
              <YAxis
                tick={{ fontSize: 12, fill: '#5f6368' }}
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
              />
              <Tooltip content={<ChartTooltip formatter={(v) => formatRate(v)} />} />
              <Legend />
              <Bar dataKey="correctRate" name="正确率" radius={[4, 4, 0, 0]}>
                {triageChartData.map((entry) => {
                  const levelKey = TRIAGE_ORDER.find(
                    (tl) => TRIAGE_LABELS[tl] === entry.name,
                  ) || 'I';
                  return (
                    <Cell
                      key={entry.name}
                      fill={TRIAGE_COLORS[levelKey] || '#1a73e8'}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Weak Categories */}
      {weakCategories.length > 0 && (
        <Card>
          <SectionTitle title="薄弱环节" />
          <p style={{ fontSize: '0.85rem', marginBottom: '1rem' }}>
            以下按正确率从低到高排列，标红项需重点加强
          </p>
          {weakCategories.map((wc) => (
            <WeakCategoryRow
              key={wc.category}
              category={wc.category}
              correctRate={wc.correctRate}
              suggestion={wc.suggestion}
            />
          ))}
        </Card>
      )}

      {/* Print-only footer */}
      <div className="print-footer">
        <p style={{ fontSize: '0.75rem', color: '#9aa0a6', textAlign: 'center' }}>
          报告生成时间：{new Date().toLocaleString('zh-CN')}
        </p>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          @page { size: A4; margin: 1.5cm; }
          html { font-size: 12pt; }
          body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .report-page { gap: 0.75rem !important; }
          .print-footer { display: block !important; position: fixed; bottom: 0; width: 100%; }
          button, nav, header, footer, .no-print { display: none !important; }
          * { box-shadow: none !important; }
          .recharts-wrapper svg { max-width: 100%; }
          h1 { font-size: 18pt; }
          h2 { font-size: 14pt; }
          .stat-box { break-inside: avoid; }
          .diff-card { break-inside: avoid; }
          .weak-item { break-inside: avoid; }
        }
        .print-footer { display: none; }
      `}</style>
    </div>
  );
};

export default Report;
