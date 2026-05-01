import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getCase, submitAttempt } from '../services/api';
import type { CaseData, AttemptResult } from '../services/api';
import Card from '../components/Card';
import Button from '../components/Button';
import Loading from '../components/Loading';
import Feedback from './Feedback';

// ── Triage display config ──
const TRIAGE_CONFIG: Record<string, { label: string; color: string }> = {
  I:  { label: 'Ⅰ级（濒危）需立即抢救', color: '#ea4335' },
  II: { label: 'Ⅱ级（危急）10分钟内处理', color: '#fbbc04' },
  III:{ label: 'Ⅲ级（急症）30分钟内处理', color: '#34a853' },
  IV: { label: 'Ⅳ级（非急症）可等候', color: '#1a73e8' },
};

const DIFFICULTY_LABELS: Record<string, string> = {
  TRAINEE: '新手', JUNIOR: '初级', SENIOR: '高级', EXPERT: '专家',
};
const DIFFICULTY_COLORS: Record<string, string> = {
  TRAINEE: '#34a853', JUNIOR: '#1a73e8', SENIOR: '#f9ab00', EXPERT: '#ea4335',
};

// ── Styles ──
const style = {
  vitalsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
    gap: '0.75rem',
    marginTop: '1rem',
  } as React.CSSProperties,
  vitalsLabel: { fontSize: '0.75rem', color: '#9aa0a6', marginBottom: '0.25rem' } as React.CSSProperties,
  vitalsValue: { fontWeight: 600, fontSize: '0.9375rem', color: '#202124' } as React.CSSProperties,
  sectionHeading: { fontSize: '0.9375rem', fontWeight: 600, color: '#202124', marginBottom: '0.5rem' } as React.CSSProperties,
};

// ── Option Button ──
const TriageOptionBtn: React.FC<{
  option: CaseData['options'][0];
  selected: boolean;
  disabled: boolean;
  showCorrect?: boolean;
  isCorrectOption?: boolean;
  onClick: () => void;
}> = ({ option, selected, disabled, showCorrect, isCorrectOption, onClick }) => {
  const config = TRIAGE_CONFIG[option.triageLevel] || { label: option.label, color: '#9aa0a6' };

  let borderColor = '#e8eaed';
  let bgColor = '#fff';
  if (showCorrect && isCorrectOption) {
    borderColor = '#34a853';
    bgColor = '#e6f4ea';
  } else if (showCorrect && selected && !isCorrectOption) {
    borderColor = '#ea4335';
    bgColor = '#fce8e6';
  } else if (selected) {
    borderColor = config.color;
    bgColor = `${config.color}10`;
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="challenge-option-btn"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        padding: '1rem',
        borderRadius: '10px',
        border: `2px solid ${borderColor}`,
        background: bgColor,
        cursor: disabled ? 'default' : 'pointer',
        textAlign: 'left',
        transition: 'all 0.2s ease',
        fontFamily: 'inherit',
        width: '100%',
        opacity: showCorrect && !isCorrectOption && !selected ? 0.5 : 1,
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: config.color,
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
          fontSize: '0.875rem',
          flexShrink: 0,
        }}
      >
        {option.triageLevel}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#202124' }}>
          {option.label}
        </div>
        <div style={{ fontSize: '0.8125rem', color: '#5f6368', marginTop: '0.125rem' }}>
          {option.description}
        </div>
      </div>
      {showCorrect && isCorrectOption && (
        <span style={{ color: '#34a853', fontWeight: 700, fontSize: '1.25rem' }}>✓</span>
      )}
      {showCorrect && selected && !isCorrectOption && (
        <span style={{ color: '#ea4335', fontWeight: 700, fontSize: '1.25rem' }}>✗</span>
      )}
    </button>
  );
};

// ── Challenge Page ──
const Challenge: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Core state
  const [caseData, setCaseData] = useState<CaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [fadeIn, setFadeIn] = useState(false);
  const TOTAL_CASES = 15; // hardcoded case count matching the case database

  // Refs for timer / submission safety
  const startTimeRef = useRef(0);
  const selectedRef = useRef<string | null>(null);
  const hasSubmittedRef = useRef(false);
  const handleSubmitRef = useRef<((isTimeout?: boolean) => void) | undefined>(undefined);

  // ── Load case on mount / id change ──
  const loadCase = useCallback(async () => {
    if (!id || !user) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setFadeIn(false);

    try {
      const data = await getCase(id);
      setCaseData(data);
      setTimeLeft(data.timeLimit);
      startTimeRef.current = Date.now();
      setLoading(false);
      requestAnimationFrame(() => setFadeIn(true));
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载病例失败');
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    loadCase();
  }, [loadCase]);

  // ── Timer effect ──
  useEffect(() => {
    if (!caseData || result) return; // result set = answered

    // Reset on new case
    setTimeLeft(caseData.timeLimit);
    startTimeRef.current = Date.now();
    selectedRef.current = null;
    hasSubmittedRef.current = false;

    const intervalId = setInterval(() => {
      const elapsed = Math.round((Date.now() - startTimeRef.current) / 1000);
      const remaining = Math.max(0, caseData.timeLimit - elapsed);
      setTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(intervalId);
        // Auto-submit on timeout
        setTimeout(() => handleSubmitRef.current?.(true), 50);
      }
    }, 200); // update ~5 times/sec for smoother display

    return () => clearInterval(intervalId);
  }, [caseData?.id, result]);

  // ── Submit handler (ref to always have latest closure) ──
  const doSubmit = useCallback(async (_isTimeout = false) => {
    if (hasSubmittedRef.current || !caseData || !user) return;
    hasSubmittedRef.current = true;
    setSubmitting(true);

    const timeSpent = Math.round((Date.now() - startTimeRef.current) / 1000);
    const optionId = selectedRef.current || caseData.options[0].id;

    try {
      const res = await submitAttempt(caseData.id, optionId, timeSpent, user.userId);
      setResult(res);
    } catch (e) {
      hasSubmittedRef.current = false;
      setError(e instanceof Error ? e.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  }, [caseData, user]);

  handleSubmitRef.current = doSubmit;

  // ── Handle option selection ──
  const handleOptionSelect = (optionId: string) => {
    if (result || submitting) return; // already answered
    setSelectedOptionId(optionId);
    selectedRef.current = optionId;
  };

  // ── Handle confirm submit ──
  const handleConfirm = () => {
    if (!selectedOptionId || submitting || result) return;
    doSubmit(false);
  };

  // ── Handle next question navigation ──
  const handleNextQuestion = () => {
    const currentId = parseInt(id || '0', 10);
    const nextId = currentId + 1;
    if (nextId <= TOTAL_CASES) {
      navigate(`/challenge/${nextId}`);
    } else {
      navigate('/season');
    }
  };

  // ── Timer display formatting ──
  const timerPercent = caseData ? (timeLeft / caseData.timeLimit) * 100 : 100;
  const isLowTime = timeLeft <= 15 && timeLeft > 0;
  const isCriticalTime = timeLeft <= 5 && timeLeft > 0;

  // ── Render helpers ──
  const renderVitals = () => {
    if (!caseData) return null;
    const { vitals } = caseData;
    const items: { label: string; value?: string }[] = [
      { label: '体温', value: vitals.temperature },
      { label: '心率', value: vitals.heartRate },
      { label: '血压', value: vitals.bloodPressure },
      { label: '呼吸', value: vitals.respiratoryRate },
      { label: 'SpO₂', value: vitals.oxygenSaturation },
      { label: '神志', value: vitals.consciousness },
    ].filter((item) => item.value);

    return (
      <div className="challenge-vitals-grid" style={style.vitalsGrid}>
        {items.map((item) => (
          <div key={item.label}>
            <div style={style.vitalsLabel}>{item.label}</div>
            <div style={style.vitalsValue}>{item.value}</div>
          </div>
        ))}
      </div>
    );
  };

  // ── Render states ──

  // Loading
  if (loading) {
    return <Loading text="加载病例数据..." />;
  }

  // Error
  if (error) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center', padding: '3rem 0' }}>
        <p style={{ color: 'var(--danger)' }}>{error}</p>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <Button onClick={loadCase}>重试</Button>
          <Button variant="ghost" onClick={() => navigate('/season')}>返回赛季</Button>
        </div>
      </div>
    );
  }

  // No case found
  if (!caseData) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center', padding: '3rem 0' }}>
        <p>未找到该病例</p>
        <Button onClick={() => navigate('/season')}>返回赛季</Button>
      </div>
    );
  }

  const difficultyColor = DIFFICULTY_COLORS[caseData.difficulty] || '#9aa0a6';
  const difficultyLabel = DIFFICULTY_LABELS[caseData.difficulty] || caseData.difficulty;

  return (
    <>
      {/* Inline keyframes for animations */}
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulseGlow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(234,67,53,0.4); }
          50%      { box-shadow: 0 0 0 6px rgba(234,67,53,0.1); }
        }
        /* Mobile responsive overrides */
        @media (max-width: 600px) {
          .challenge-header {
            flex-direction: column !important;
          }
          .challenge-timer {
            align-self: flex-end !important;
          }
          .challenge-vitals-grid {
            grid-template-columns: repeat(2, 1fr) !important;
          }
          .challenge-option-btn {
            min-height: 52px !important;
          }
          .challenge-option-btn:hover:not(:disabled) {
            border-color: #1a73e8 !important;
            background: #f8faff !important;
            box-shadow: 0 2px 8px rgba(26,115,232,0.12) !important;
          }
          .challenge-option-btn:focus-visible {
            outline: 2px solid #1a73e8;
            outline-offset: 2px;
          }
        }
        @media (max-width: 400px) {
          .challenge-vitals-grid {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
      `}</style>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
          opacity: fadeIn ? 1 : 0,
          transform: fadeIn ? 'translateY(0)' : 'translateY(12px)',
          transition: 'opacity 0.3s ease, transform 0.3s ease',
        }}
      >
        {/* ── Header: Title + Difficulty + Timer ── */}
        <div className="challenge-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{caseData.title}</h1>
              <span
                style={{
                  fontSize: '0.75rem',
                  padding: '0.125rem 0.5rem',
                  borderRadius: 4,
                  background: difficultyColor,
                  color: '#fff',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                }}
              >
                {difficultyLabel}
              </span>
            </div>
            <p style={{ fontSize: '0.8125rem', margin: 0, color: 'var(--text-secondary)' }}>
              病例 #{caseData.id} · {caseData.tags.slice(0, 3).join(' / ')}
            </p>
          </div>

          {/* Timer */}
          <div
            className="challenge-timer"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.25rem',
              minWidth: 72,
              animation: isCriticalTime ? 'pulseGlow 1s ease-in-out infinite' : undefined,
            }}
          >
            <div
              style={{
                padding: '0.5rem 0.75rem',
                borderRadius: '10px',
                background: isCriticalTime ? '#fce8e6' : isLowTime ? '#fef7e0' : '#f1f3f4',
                color: isCriticalTime ? '#ea4335' : isLowTime ? '#e37400' : '#5f6368',
                fontWeight: 700,
                fontFamily: 'var(--mono)',
                fontSize: '1.25rem',
                minWidth: 56,
                textAlign: 'center',
                transition: 'all 0.3s',
              }}
            >
              {Math.max(0, Math.ceil(timeLeft))}s
            </div>
            <div style={{ width: '100%', height: 4, background: '#e8eaed', borderRadius: 2, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${timerPercent}%`,
                  height: '100%',
                  background: isCriticalTime ? '#ea4335' : isLowTime ? '#fbbc04' : '#34a853',
                  borderRadius: 2,
                  transition: 'width 0.3s ease, background 0.3s ease',
                }}
              />
            </div>
          </div>
        </div>

        {/* ── Case Scenario Card ── */}
        <Card>
          <h3>主诉</h3>
          <p style={{ fontSize: '0.9375rem', fontWeight: 500, color: '#202124' }}>
            {caseData.chiefComplaint}
          </p>
          <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
            {caseData.description}
          </p>

          {caseData.medicalHistory && (
            <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#f8f9fa', borderRadius: 8, borderLeft: '3px solid var(--warning)' }}>
              <div style={{ fontSize: '0.75rem', color: '#9aa0a6', fontWeight: 500, marginBottom: '0.25rem' }}>病史</div>
              <div style={{ fontSize: '0.875rem', color: '#202124' }}>{caseData.medicalHistory}</div>
            </div>
          )}

          {renderVitals()}
        </Card>

        {/* ── Triage Options ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h3 style={{ marginBottom: '0.25rem' }}>请选择分诊级别</h3>
          {caseData.options.map((option) => (
            <TriageOptionBtn
              key={option.id}
              option={option}
              selected={selectedOptionId === option.id}
              disabled={!!result || submitting}
              showCorrect={!!result}
              isCorrectOption={result?.correctOptionId === option.id}
              onClick={() => handleOptionSelect(option.id)}
            />
          ))}
        </div>

        {/* ── Action Buttons ── */}
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          {!result ? (
            <>
              <Button
                size="lg"
                disabled={!selectedOptionId || submitting}
                loading={submitting}
                onClick={handleConfirm}
              >
                {submitting ? '提交中...' : '确认提交'}
              </Button>
              <Button variant="ghost" onClick={() => navigate('/season')}>
                返回赛季
              </Button>
            </>
          ) : (
            <>
              <Button onClick={() => navigate('/dashboard')}>
                返回仪表盘
              </Button>
              <Button variant="secondary" onClick={() => navigate('/season')}>
                查看赛季进度
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ── Result Overlay (Feedback component) ── */}
      {result && caseData && (
        <Feedback
          result={result}
          caseData={caseData}
          onNextQuestion={handleNextQuestion}
          onBackToSeason={() => navigate('/season')}
          onBackToDashboard={() => navigate('/dashboard')}
        />
      )}
    </>
  );
};

export default Challenge;
