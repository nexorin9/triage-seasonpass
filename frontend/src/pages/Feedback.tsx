import React, { useEffect, useState } from 'react';
import Card from '../components/Card';
import Button from '../components/Button';
import type { AttemptResult, CaseData } from '../services/api';

// ── Triage display config ──
const TRIAGE_CONFIG: Record<string, { label: string; color: string }> = {
  I:  { label: 'Ⅰ级（濒危）需立即抢救', color: '#ea4335' },
  II: { label: 'Ⅱ级（危急）10分钟内处理', color: '#fbbc04' },
  III:{ label: 'Ⅲ级（急症）30分钟内处理', color: '#34a853' },
  IV: { label: 'Ⅳ级（非急症）可等候', color: '#1a73e8' },
};

interface FeedbackProps {
  result: AttemptResult;
  caseData: CaseData;
  onNextQuestion: () => void;
  onBackToSeason: () => void;
  onBackToDashboard: () => void;
}

// ── Confetti particles for level-up ──
interface Particle {
  id: number;
  x: number;
  color: string;
  delay: number;
  size: number;
}

const CONFETTI_COLORS = ['#34a853', '#1a73e8', '#f9ab00', '#ea4335', '#9334e6', '#ff6d01'];

const Feedback: React.FC<FeedbackProps> = ({
  result,
  caseData,
  onNextQuestion,
  onBackToSeason,
  onBackToDashboard,
}) => {
  const [scoreAnim, setScoreAnim] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [showExplanation, setShowExplanation] = useState(false);

  useEffect(() => {
    // Trigger score pop-in after mount
    const t1 = setTimeout(() => setScoreAnim(true), 100);
    // Show explanation after score animation
    const t2 = setTimeout(() => setShowExplanation(true), 600);
    // Generate confetti particles on level up
    if (result.levelUp) {
      const parts: Particle[] = Array.from({ length: 20 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        delay: Math.random() * 0.5,
        size: 6 + Math.random() * 8,
      }));
      setParticles(parts);
    }
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  const correctLevel = caseData.options.find(
    (o) => o.id === result.correctOptionId
  );

  const correctConfig = correctLevel ? TRIAGE_CONFIG[correctLevel.triageLevel] : null;

  return (
    <>
      {/* ── Inline keyframes ── */}
      <style>{`
        @keyframes feedbackFadeIn {
          from { opacity: 0; transform: scale(0.9); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes xpPopIn {
          0%   { transform: scale(0.3) rotate(-10deg); opacity: 0; }
          60%  { transform: scale(1.25) rotate(3deg); }
          100% { transform: scale(1) rotate(0); opacity: 1; }
        }
        @keyframes slideUpIn {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes confettiFall {
          0%   { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(400px) rotate(720deg); opacity: 0; }
        }
        @keyframes glowPulse {
          0%, 100% { box-shadow: 0 0 8px rgba(52,168,83,0.3); }
          50%      { box-shadow: 0 0 24px rgba(52,168,83,0.6); }
        }
        @keyframes shakeHead {
          0%, 100% { transform: translateX(0); }
          25%      { transform: translateX(-6px); }
          75%      { transform: translateX(6px); }
        }
        @media (max-width: 480px) {
          .feedback-modal {
            padding: 1.25rem !important;
            margin: 0.5rem !important;
            max-width: 100% !important;
            border-radius: 12px !important;
          }
          .feedback-overlay {
            padding: 0.5rem !important;
            align-items: flex-end !important;
          }
        }
      `}</style>

      <div
        className="feedback-overlay"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem',
          animation: 'feedbackFadeIn 0.2s ease',
          overflowY: 'auto',
        }}
      >
        <div
          className="feedback-modal"
          style={{
            background: '#fff',
            borderRadius: '16px',
            maxWidth: 500,
            width: '100%',
            padding: '2rem',
            boxShadow: '0 16px 48px rgba(0,0,0,0.18)',
            animation: 'slideUpIn 0.35s ease',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* ── Level-up confetti ── */}
          {particles.length > 0 && (
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
              {particles.map((p) => (
                <div
                  key={p.id}
                  style={{
                    position: 'absolute',
                    top: -10,
                    left: `${p.x}%`,
                    width: p.size,
                    height: p.size,
                    borderRadius: p.id % 3 === 0 ? '50%' : 2,
                    background: p.color,
                    animation: `confettiFall 1.5s ease ${p.delay}s both`,
                  }}
                />
              ))}
            </div>
          )}

          {/* ── Correct/Wrong Header ── */}
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: result.correct ? '#e6f4ea' : '#fce8e6',
                animation: result.correct
                  ? 'glowPulse 1.5s ease-in-out infinite'
                  : 'shakeHead 0.4s ease',
                marginBottom: '0.75rem',
              }}
            >
              <span
                style={{
                  fontSize: '2.25rem',
                  fontWeight: 700,
                  color: result.correct ? '#34a853' : '#ea4335',
                }}
              >
                {result.correct ? '✓' : '✗'}
              </span>
            </div>
            <h2
              style={{
                margin: 0,
                color: result.correct ? '#34a853' : '#ea4335',
                fontSize: '1.35rem',
              }}
            >
              {result.correct ? '回答正确！' : '回答错误'}
            </h2>
            {result.correct && (
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                分诊判断准确
              </p>
            )}
          </div>

          {/* ── XP Score Display (enhanced) ── */}
          <div
            style={{
              textAlign: 'center',
              padding: '0.75rem',
              marginBottom: '0.5rem',
              opacity: scoreAnim ? 1 : 0,
              transform: scoreAnim ? 'scale(1)' : 'scale(0.3)',
              transition: 'all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <div style={{ fontSize: '0.75rem', color: '#9aa0a6', marginBottom: '0.125rem' }}>
              获得经验值
            </div>
            <div
              style={{
                fontSize: '2.75rem',
                fontWeight: 800,
                color: 'var(--xp-gold)',
                textShadow: '0 2px 8px rgba(249,171,0,0.25)',
                animation: scoreAnim ? 'xpPopIn 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s both' : 'none',
              }}
            >
              +{result.totalScore}
            </div>

            {/* Score breakdown */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '2rem',
                marginTop: '0.75rem',
                opacity: scoreAnim ? 1 : 0,
                transition: 'opacity 0.3s ease 0.3s',
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#202124' }}>{result.breakdown.baseScore}</div>
                <div style={{ fontSize: '0.6875rem', color: '#9aa0a6' }}>基础分</div>
              </div>
              <div style={{ width: 1, background: '#e8eaed' }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: result.breakdown.timeBonus > 0 ? '#34a853' : '#9aa0a6' }}>{result.breakdown.timeBonus}</div>
                <div style={{ fontSize: '0.6875rem', color: '#9aa0a6' }}>时间奖励</div>
              </div>
              <div style={{ width: 1, background: '#e8eaed' }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: result.breakdown.streakBonus > 0 ? '#f9ab00' : '#9aa0a6' }}>{result.breakdown.streakBonus}</div>
                <div style={{ fontSize: '0.6875rem', color: '#9aa0a6' }}>连胜奖励</div>
              </div>
            </div>
          </div>

          {/* ── Streak info ── */}
          {result.streak > 1 && (
            <div
              style={{
                textAlign: 'center',
                padding: '0.5rem',
                marginBottom: '0.5rem',
                fontSize: '0.875rem',
                color: 'var(--xp-gold)',
                fontWeight: 600,
                background: '#fef7e0',
                borderRadius: 8,
                animation: 'slideUpIn 0.3s ease 0.4s both',
              }}
            >
              🔥 连胜 {result.streak} 题
            </div>
          )}

          {/* ── Level Up Celebration ── */}
          {result.levelUp && (
            <div
              style={{
                textAlign: 'center',
                padding: '0.75rem',
                marginBottom: '0.75rem',
                background: 'linear-gradient(135deg, #e6f4ea, #fef7e0)',
                borderRadius: 12,
                border: '2px solid #34a853',
                animation: 'glowPulse 1.5s ease-in-out infinite, slideUpIn 0.4s ease 0.5s both',
              }}
            >
              <span style={{ fontSize: '1.5rem', display: 'block', marginBottom: '0.25rem' }}>⬆</span>
              <span style={{ fontSize: '1rem', fontWeight: 700, color: '#34a853' }}>
                等级提升！
              </span>
              <span
                style={{
                  display: 'inline-block',
                  marginLeft: '0.5rem',
                  padding: '0.125rem 0.5rem',
                  background: '#34a853',
                  color: '#fff',
                  borderRadius: 10,
                  fontSize: '0.875rem',
                  fontWeight: 700,
                }}
              >
                Lv.{result.newLevel}
              </span>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: '#5f6368' }}>
                继续加油，向更高难度关卡进发！
              </p>
            </div>
          )}

          {/* ── Explanation ── */}
          <div
            style={{
              opacity: showExplanation ? 1 : 0,
              transform: showExplanation ? 'translateY(0)' : 'translateY(10px)',
              transition: 'all 0.35s ease',
            }}
          >
            {/* Correct answer badge */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.625rem 0.75rem',
                borderRadius: 8,
                background: correctConfig ? `${correctConfig.color}12` : '#f1f3f4',
                marginBottom: '0.75rem',
              }}
            >
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: correctConfig?.color || '#9aa0a6',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  flexShrink: 0,
                }}
              >
                {correctLevel?.triageLevel || '?'}
              </span>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#9aa0a6', fontWeight: 500 }}>正确答案</div>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#202124' }}>
                  {correctLevel?.label || '未知'}
                </div>
              </div>
            </div>

            {/* Explanation detail */}
            <Card style={{ background: '#f8f9fa', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.75rem', color: '#9aa0a6', fontWeight: 500, marginBottom: '0.375rem' }}>
                解析
              </div>
              <p style={{ fontSize: '0.875rem', color: '#202124', lineHeight: 1.7, margin: 0, whiteSpace: 'pre-wrap' }}>
                {result.explanation}
              </p>
            </Card>

            {/* ── Why not other levels (enhanced) ── */}
            {!result.correct && caseData.options.length > 1 && (
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.75rem', color: '#9aa0a6', fontWeight: 500, marginBottom: '0.375rem' }}>
                  错误选项辨析
                </div>
                {caseData.options
                  .filter((o) => o.id !== result.correctOptionId)
                  .slice(0, 2)
                  .map((opt) => {
                    const cfg = TRIAGE_CONFIG[opt.triageLevel];
                    return (
                      <div
                        key={opt.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.5rem',
                          padding: '0.5rem 0.625rem',
                          borderRadius: 6,
                          background: '#fff',
                          marginBottom: '0.375rem',
                          border: '1px solid #e8eaed',
                          fontSize: '0.8125rem',
                        }}
                      >
                        <span
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            background: cfg?.color || '#9aa0a6',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.625rem',
                            flexShrink: 0,
                            marginTop: 1,
                          }}
                        >
                          {opt.triageLevel}
                        </span>
                        <span style={{ color: '#5f6368', lineHeight: 1.4 }}>{opt.label}</span>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* ── Action Buttons ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <Button size="lg" onClick={onNextQuestion}>
              下一题 →
            </Button>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Button variant="secondary" onClick={onBackToSeason} style={{ flex: 1 }}>
                查看赛季进度
              </Button>
              <Button variant="ghost" onClick={onBackToDashboard} style={{ flex: 1 }}>
                返回仪表盘
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Feedback;
