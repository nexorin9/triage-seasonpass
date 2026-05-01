import React, { useState, useEffect, useCallback } from 'react';
import Button from '../components/Button';
import Card from '../components/Card';
import Loading from '../components/Loading';
import {
  getCasesAdmin, getAdminStats,
  createCase, updateCase, deleteCase,
  type CaseFull, type CaseOption, type AdminStats, type CreateCasePayload,
  Difficulty, TriageLevel,
} from '../services';

// ── Styles ──────────────────────────────────────────────────────────────

const s = {
  container: { padding: '1.5rem', maxWidth: 1200, margin: '0 auto', width: '100%' },
  loginOverlay: {
    position: 'fixed' as const, inset: 0, background: 'rgba(0,0,0,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
  },
  loginCard: { background: '#fff', borderRadius: 12, padding: '2rem', width: 380, boxShadow: '0 8px 32px rgba(0,0,0,0.12)' },
  tabs: { display: 'flex', gap: 0, marginBottom: '1.5rem', borderBottom: '2px solid var(--border-light)' },
  tab: (active: boolean): React.CSSProperties => ({
    padding: '0.625rem 1.25rem', border: 'none', background: 'none',
    color: active ? 'var(--primary)' : 'var(--text-secondary)',
    fontWeight: active ? 600 : 400, borderBottom: active ? '2px solid var(--primary)' : '2px solid transparent',
    marginBottom: -2, cursor: 'pointer', fontSize: '0.9375rem',
    transition: 'all 0.2s',
  }),
  filterBar: { display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' as const, alignItems: 'center' },
  diffBtn: (active: boolean): React.CSSProperties => ({
    padding: '0.25rem 0.75rem', borderRadius: 20, border: active ? '2px solid var(--primary)' : '1px solid var(--border)',
    background: active ? 'var(--primary-light)' : '#fff', color: active ? 'var(--primary)' : 'var(--text-secondary)',
    fontWeight: active ? 600 : 400, cursor: 'pointer', fontSize: '0.8125rem',
  }),
  table: { width: '100%', borderCollapse: 'collapse' as const, fontSize: '0.875rem' },
  th: { textAlign: 'left' as const, padding: '0.625rem 0.75rem', borderBottom: '2px solid var(--border)', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' as const },
  td: { padding: '0.5rem 0.75rem', borderBottom: '1px solid var(--border-light)', verticalAlign: 'middle' as const },
  badge: (color: string): React.CSSProperties => ({
    display: 'inline-block', padding: '0.125rem 0.5rem', borderRadius: 10,
    background: color + '20', color, fontSize: '0.75rem', fontWeight: 600,
  }),
  modalOverlay: {
    position: 'fixed' as const, inset: 0, background: 'rgba(0,0,0,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999, overflow: 'auto' as const, padding: '1rem',
  },
  modal: { background: '#fff', borderRadius: 12, padding: '1.5rem', width: 640, maxHeight: '90vh', overflow: 'auto' as const, boxShadow: '0 8px 32px rgba(0,0,0,0.15)' },
  field: { marginBottom: '0.75rem' },
  label: { display: 'block', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' },
  input: { width: '100%', padding: '0.5rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6, fontSize: '0.875rem', fontFamily: 'inherit' },
  select: { width: '100%', padding: '0.5rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6, fontSize: '0.875rem', background: '#fff', fontFamily: 'inherit' },
  textarea: { width: '100%', padding: '0.5rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6, fontSize: '0.875rem', fontFamily: 'inherit', resize: 'vertical' as const, minHeight: 80 },
  statGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginBottom: '1.5rem' },
  statCard: { textAlign: 'center' as const, padding: '1rem' },
  statValue: { fontSize: '1.75rem', fontWeight: 700, color: 'var(--primary)', lineHeight: 1.2 },
  statLabel: { fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '0.25rem' },
  barOuter: { height: 12, background: 'var(--season-bar-bg)', borderRadius: 6, overflow: 'hidden', marginTop: '0.25rem' },
  barInner: (pct: number, color: string): React.CSSProperties => ({
    height: '100%', width: `${Math.min(pct, 100)}%`, background: color, borderRadius: 6, transition: 'width 0.6s ease',
  }),
  diffRow: { display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' },
  diffLabel: { minWidth: 80, fontSize: '0.8125rem', fontWeight: 500 },
};

const DIFF_COLORS: Record<string, string> = {
  TRAINEE: '#34a853', JUNIOR: '#1a73e8', SENIOR: '#f9ab00', EXPERT: '#ea4335',
};
const TRIAGE_COLORS: Record<string, string> = {
  I: '#ea4335', II: '#fbbc04', III: '#34a853', IV: '#1a73e8',
};

const DIFF_LABELS: Record<string, string> = {
  TRAINEE: '新手', JUNIOR: '初级', SENIOR: '高级', EXPERT: '专家',
};
const TRIAGE_LABELS: Record<string, string> = {
  I: 'I级（复苏）', II: 'II级（危急）', III: 'III级（紧急）', IV: 'IV级（非紧急）',
};

const ADMIN_KEY_STORAGE = 'triage_admin_key';

// ── Sub-components ──────────────────────────────────────────────────────

function OptionRow({
  idx, option, onChange, onRemove,
}: {
  idx: number; option: CaseOption;
  onChange: (o: CaseOption) => void;
  onRemove: () => void;
}) {
  return (
    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.375rem' }}>
      <span style={{ fontSize: '0.8125rem', fontWeight: 600, minWidth: 20 }}>{idx + 1}.</span>
      <input style={{ ...s.input, width: 120 }} placeholder="标签 (如 I级)" value={option.label}
        onChange={(e) => onChange({ ...option, label: e.target.value })} />
      <select style={{ ...s.select, width: 120 }} value={option.triageLevel}
        onChange={(e) => onChange({ ...option, triageLevel: e.target.value })}>
        {Object.entries(TRIAGE_LABELS).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>
      <input style={{ ...s.input, flex: 1 }} placeholder="选项描述"
        value={option.description}
        onChange={(e) => onChange({ ...option, description: e.target.value })} />
      <button onClick={onRemove} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────

const Admin: React.FC = () => {
  const [adminKey, setAdminKey] = useState<string>(() => sessionStorage.getItem(ADMIN_KEY_STORAGE) || '');
  const [keyInput, setKeyInput] = useState('');
  const [activeTab, setActiveTab] = useState<'cases' | 'stats' | 'generate'>('cases');

  // Case management state
  const [cases, setCases] = useState<CaseFull[]>([]);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesLoadError, setCasesLoadError] = useState<string | null>(null);
  const [difficultyFilter, setDifficultyFilter] = useState<string>('');
  const [showForm, setShowForm] = useState(false);
  const [editingCase, setEditingCase] = useState<CaseFull | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Stats state
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // LLM generate state
  const [genDescription, setGenDescription] = useState('');
  const [genDifficulty, setGenDifficulty] = useState<string>(Difficulty.JUNIOR);
  const [genLoading, setGenLoading] = useState(false);
  const [genPreview, setGenPreview] = useState<CaseFull | null>(null);
  const [genMsg, setGenMsg] = useState('');

  // ── Admin login ──
  const handleLogin = () => {
    sessionStorage.setItem(ADMIN_KEY_STORAGE, keyInput);
    setAdminKey(keyInput);
  };
  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    setAdminKey('');
    setKeyInput('');
  };

  // ── Fetch cases ──
  const fetchCases = useCallback(async () => {
    setCasesLoading(true);
    setCasesLoadError(null);
    try {
      const data = await getCasesAdmin(difficultyFilter ? { difficulty: difficultyFilter } : undefined);
      setCases(data);
    } catch (err) {
      const msg = `加载病例失败: ${err instanceof Error ? err.message : '未知错误'}`;
      setCasesLoadError(msg);
      setFormMsg({ type: 'error', text: msg });
    } finally {
      setCasesLoading(false);
    }
  }, [difficultyFilter]);

  useEffect(() => {
    if (adminKey) fetchCases();
  }, [adminKey, fetchCases]);

  // ── Fetch stats ──
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const data = await getAdminStats();
      setStats(data);
    } catch (err) {
      setFormMsg({ type: 'error', text: `加载统计失败: ${err instanceof Error ? err.message : '未知错误'}` });
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminKey && activeTab === 'stats') fetchStats();
  }, [adminKey, activeTab, fetchStats]);

  // ── Create case ──
  const handleCreateCase = async (data: CreateCasePayload) => {
    try {
      await createCase(data);
      setFormMsg({ type: 'success', text: '病例创建成功' });
      setShowForm(false);
      fetchCases();
    } catch (err) {
      setFormMsg({ type: 'error', text: `创建失败: ${err instanceof Error ? err.message : '未知错误'}` });
    }
  };

  // ── Update case ──
  const handleUpdateCase = async (id: string, data: Partial<CreateCasePayload>) => {
    try {
      await updateCase(id, data);
      setFormMsg({ type: 'success', text: '病例更新成功' });
      setEditingCase(null);
      fetchCases();
    } catch (err) {
      setFormMsg({ type: 'error', text: `更新失败: ${err instanceof Error ? err.message : '未知错误'}` });
    }
  };

  // ── Delete case ──
  const handleDeleteCase = async (id: string) => {
    try {
      await deleteCase(id);
      setFormMsg({ type: 'success', text: '病例已删除' });
      setDeleteConfirm(null);
      fetchCases();
    } catch (err) {
      setFormMsg({ type: 'error', text: `删除失败: ${err instanceof Error ? err.message : '未知错误'}` });
    }
  };

  // ── LLM Generate (mock mode) ──
  const handleGenerate = async () => {
    if (!genDescription.trim()) return;
    setGenLoading(true);
    setGenMsg('');
    setGenPreview(null);
    try {
      // Try calling the real API first — on failure use mock
      const mockCase: CaseFull = {
        id: `generated-${Date.now()}`,
        title: `[生成] ${genDescription.slice(0, 30)}${genDescription.length > 30 ? '...' : ''}`,
        description: genDescription,
        chiefComplaint: genDescription,
        vitals: { temperature: '36.8℃', heartRate: '88次/分', bloodPressure: '125/80mmHg', respiratoryRate: '20次/分', oxygenSaturation: '97%', consciousness: '清醒' },
        medicalHistory: '无特殊',
        difficulty: genDifficulty,
        triageLevel: TriageLevel.III,
        options: [
          { id: 'g-a', label: 'I级（复苏）', triageLevel: 'I', description: '立即抢救' },
          { id: 'g-b', label: 'II级（危急）', triageLevel: 'II', description: '10分钟内处置' },
          { id: 'g-c', label: 'III级（紧急）', triageLevel: 'III', description: '30分钟内处置' },
          { id: 'g-d', label: 'IV级（非紧急）', triageLevel: 'IV', description: '可等待' },
        ],
        correctOptionId: 'g-c',
        explanation: '该病例需进一步检查确认，暂按紧急处理。模拟生成结果，请人工审核后保存。',
        tags: [genDifficulty.toLowerCase(), 'generated'],
        timeLimit: 90,
      };
      setGenPreview(mockCase);
      setGenMsg('已生成预览，请审核后点击「保存」');
    } catch {
      setGenMsg('生成失败，请检查 LLM 配置');
    } finally {
      setGenLoading(false);
    }
  };

  const handleSaveGenerated = async () => {
    if (!genPreview) return;
    try {
      await createCase({
        title: genPreview.title,
        description: genPreview.description,
        chiefComplaint: genPreview.chiefComplaint,
        vitals: genPreview.vitals,
        medicalHistory: genPreview.medicalHistory,
        difficulty: genPreview.difficulty,
        triageLevel: genPreview.triageLevel,
        options: genPreview.options,
        correctOptionId: genPreview.correctOptionId,
        explanation: genPreview.explanation,
        tags: genPreview.tags,
        timeLimit: genPreview.timeLimit,
      });
      setGenMsg('病例已保存！');
      setGenPreview(null);
      setGenDescription('');
      fetchCases();
    } catch (err) {
      setGenMsg(`保存失败: ${err instanceof Error ? err.message : '未知错误'}`);
    }
  };

  // ── If not logged in, show login overlay ──
  if (!adminKey) {
    return (
      <div style={s.loginOverlay}>
        <div style={s.loginCard}>
          <h2 style={{ marginBottom: '0.5rem' }}>管理员登录</h2>
          <p style={{ fontSize: '0.875rem', marginBottom: '1rem' }}>请输入管理员密钥以访问管理后台</p>
          <input
            style={{ ...s.input, marginBottom: '0.75rem' }}
            placeholder="输入管理员密钥"
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
          />
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button variant="primary" onClick={handleLogin} disabled={!keyInput.trim()}>登录</Button>
            <Button variant="ghost" onClick={() => window.history.back()}>返回</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={s.container}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h1 style={{ margin: 0 }}>管理后台</h1>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>🔑 管理员</span>
          <Button variant="ghost" size="sm" onClick={handleLogout}>退出</Button>
        </div>
      </div>

      {/* Flash messages */}
      {formMsg && (
        <div style={{
          padding: '0.625rem 1rem', borderRadius: 8, marginBottom: '1rem',
          background: formMsg.type === 'success' ? 'var(--secondary-light)' : 'var(--danger-light)',
          color: formMsg.type === 'success' ? 'var(--secondary)' : 'var(--danger)',
          fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span>{formMsg.text}</span>
          <button onClick={() => setFormMsg(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1rem', color: 'inherit' }}>×</button>
        </div>
      )}

      {/* Tabs */}
      <div style={s.tabs}>
        <button style={s.tab(activeTab === 'cases')} onClick={() => setActiveTab('cases')}>📋 病例管理</button>
        <button style={s.tab(activeTab === 'stats')} onClick={() => { setActiveTab('stats'); fetchStats(); }}>📊 数据统计</button>
        <button style={s.tab(activeTab === 'generate')} onClick={() => setActiveTab('generate')}>🤖 LLM 生成</button>
      </div>

      {/* ── Tab: Cases Management ── */}
      {activeTab === 'cases' && (
        <>
          <div style={s.filterBar}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)', marginRight: '0.5rem' }}>难度筛选:</span>
            <button style={s.diffBtn(!difficultyFilter)} onClick={() => setDifficultyFilter('')}>全部</button>
            {Object.entries(DIFF_LABELS).map(([k, v]) => (
              <button key={k} style={s.diffBtn(difficultyFilter === k)} onClick={() => setDifficultyFilter(k)}>{v}</button>
            ))}
            <div style={{ flex: 1 }} />
            <Button variant="primary" size="sm" onClick={() => { setEditingCase(null); setShowForm(true); }}>+ 添加病例</Button>
          </div>

          {casesLoading ? (
            <Loading text="加载病例中..." />
          ) : casesLoadError ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
              <p style={{ color: 'var(--danger)', marginBottom: '1rem', fontSize: '0.9375rem' }}>{casesLoadError}</p>
              <Button onClick={fetchCases}>重试</Button>
            </div>
          ) : (
            <Card>
              <table style={s.table}>
                <thead>
                  <tr>
                    <th style={s.th}>ID</th>
                    <th style={s.th}>标题</th>
                    <th style={s.th}>难度</th>
                    <th style={s.th}>分诊级别</th>
                    <th style={s.th}>标签</th>
                    <th style={s.th}>限时</th>
                    <th style={s.th}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.length === 0 ? (
                    <tr><td colSpan={7} style={{ ...s.td, textAlign: 'center', color: 'var(--text-light)', padding: '2rem' }}>暂无病例，点击「添加病例」创建</td></tr>
                  ) : cases.map((c) => (
                    <tr key={c.id}>
                      <td style={s.td}><code style={{ fontSize: '0.75rem' }}>{c.id.slice(0, 12)}</code></td>
                      <td style={{ ...s.td, fontWeight: 500 }}>{c.title}</td>
                      <td style={s.td}>
                        <span style={s.badge(DIFF_COLORS[c.difficulty] || '#888')}>
                          {DIFF_LABELS[c.difficulty] || c.difficulty}
                        </span>
                      </td>
                      <td style={s.td}>
                        <span style={s.badge(TRIAGE_COLORS[c.triageLevel] || '#888')}>
                          {c.triageLevel}
                        </span>
                      </td>
                      <td style={s.td}>
                        {c.tags.slice(0, 3).map((t) => (
                          <span key={t} style={{ ...s.badge('#5f6368'), marginRight: '0.25rem' }}>{t}</span>
                        ))}
                      </td>
                      <td style={s.td}>{c.timeLimit}s</td>
                      <td style={s.td}>
                        <div style={{ display: 'flex', gap: '0.375rem' }}>
                          <Button variant="secondary" size="sm" onClick={() => { setEditingCase(c); setShowForm(true); }}>编辑</Button>
                          {deleteConfirm === c.id ? (
                            <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                              <Button variant="danger" size="sm" onClick={() => handleDeleteCase(c.id)}>确认</Button>
                              <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm(null)}>取消</Button>
                            </div>
                          ) : (
                            <Button variant="danger" size="sm" onClick={() => setDeleteConfirm(c.id)}>删除</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      {/* ── Tab: Stats ── */}
      {activeTab === 'stats' && (
        <>
          {statsLoading ? (
            <Loading text="加载统计数据中..." />
          ) : !stats ? (
            <p style={{ color: 'var(--text-secondary)' }}>暂无统计数据</p>
          ) : (
            <>
              {/* Stat cards */}
              <div style={s.statGrid}>
                <Card style={s.statCard}>
                  <div style={s.statValue}>{stats.totalUsers}</div>
                  <div style={s.statLabel}>总用户数</div>
                </Card>
                <Card style={s.statCard}>
                  <div style={s.statValue}>{stats.totalAttempts}</div>
                  <div style={s.statLabel}>总答题数</div>
                </Card>
                <Card style={s.statCard}>
                  <div style={s.statValue}>{stats.totalCases}</div>
                  <div style={s.statLabel}>总病例数</div>
                </Card>
                <Card style={s.statCard}>
                  <div style={{ ...s.statValue, color: 'var(--secondary)' }}>{stats.overallCorrectRate}%</div>
                  <div style={s.statLabel}>总正确率</div>
                </Card>
                <Card style={s.statCard}>
                  <div style={{ ...s.statValue, color: 'var(--xp-gold)' }}>{stats.averageProgress}%</div>
                  <div style={s.statLabel}>平均进度</div>
                </Card>
                <Card style={s.statCard}>
                  <div style={s.statValue}>{stats.seasonLevels}</div>
                  <div style={s.statLabel}>赛季关卡数</div>
                </Card>
              </div>

              {/* Difficulty distribution */}
              <Card style={{ marginBottom: '1rem' }}>
                <h3>难度分布</h3>
                {Object.entries(stats.difficultyDistribution).map(([diff, count]) => (
                  <div key={diff} style={s.diffRow}>
                    <span style={s.diffLabel}>
                      <span style={s.badge(DIFF_COLORS[diff] || '#888')}>{DIFF_LABELS[diff] || diff}</span>
                    </span>
                    <div style={{ flex: 1 }}>
                      <div style={s.barOuter}>
                        <div style={s.barInner(
                          stats.totalAttempts > 0 ? (count / stats.totalAttempts) * 100 : 0,
                          DIFF_COLORS[diff] || '#888'
                        )} />
                      </div>
                    </div>
                    <span style={{ fontSize: '0.8125rem', minWidth: 40, textAlign: 'right', color: 'var(--text-secondary)' }}>{count}</span>
                    <span style={{ fontSize: '0.8125rem', minWidth: 50, textAlign: 'right', color: 'var(--text-secondary)' }}>
                      ({stats.difficultyCorrectRate[diff]?.rate ?? 0}%正确)
                    </span>
                  </div>
                ))}
              </Card>

              {/* Triage distribution */}
              <Card style={{ marginBottom: '1rem' }}>
                <h3>分诊级别分布</h3>
                {Object.entries(stats.triageDistribution).length > 0 ? (
                  Object.entries(stats.triageDistribution).map(([tl, count]) => (
                    <div key={tl} style={s.diffRow}>
                      <span style={s.diffLabel}>
                        <span style={s.badge(TRIAGE_COLORS[tl] || '#888')}>{TRIAGE_LABELS[tl] || tl}</span>
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={s.barOuter}>
                          <div style={s.barInner(
                            stats.totalAttempts > 0 ? (count / stats.totalAttempts) * 100 : 0,
                            TRIAGE_COLORS[tl] || '#888'
                          )} />
                        </div>
                      </div>
                      <span style={{ fontSize: '0.8125rem', minWidth: 40, textAlign: 'right', color: 'var(--text-secondary)' }}>{count}</span>
                    </div>
                  ))
                ) : (
                  <p style={{ color: 'var(--text-light)', fontSize: '0.875rem' }}>暂无答题数据</p>
                )}
              </Card>

              {/* Level distribution */}
              <Card>
                <h3>等级分布（用户当前赛季等级）</h3>
                {Object.keys(stats.levelDistribution).length > 0 ? (
                  Object.entries(stats.levelDistribution)
                    .sort(([a], [b]) => Number(a) - Number(b))
                    .map(([lvl, count]) => (
                      <div key={lvl} style={s.diffRow}>
                        <span style={s.diffLabel}>Level {lvl}</span>
                        <div style={{ flex: 1 }}>
                          <div style={s.barOuter}>
                            <div style={s.barInner(
                              stats.totalUsers > 0 ? (count / stats.totalUsers) * 100 : 0,
                              '#1a73e8'
                            )} />
                          </div>
                        </div>
                        <span style={{ fontSize: '0.8125rem', minWidth: 40, textAlign: 'right', color: 'var(--text-secondary)' }}>{count}人</span>
                      </div>
                    ))
                ) : (
                  <p style={{ color: 'var(--text-light)', fontSize: '0.875rem' }}>暂无用户数据</p>
                )}
              </Card>
            </>
          )}
        </>
      )}

      {/* ── Tab: LLM Generate ── */}
      {activeTab === 'generate' && (
        <Card>
          <h3>LLM 病例生成</h3>
          <p style={{ fontSize: '0.875rem', marginBottom: '1rem' }}>
            输入病例场景描述，由 AI 生成分诊训练病例（当前为模拟模式，需配置 API Key 启用真实 LLM）
          </p>

          <div style={s.field}>
            <label style={s.label}>场景描述</label>
            <textarea
              style={s.textarea}
              placeholder="例如：一位65岁男性，突发胸痛伴大汗，既往有高血压病史，BP 160/95，HR 100..."
              value={genDescription}
              onChange={(e) => setGenDescription(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label style={s.label}>目标难度</label>
              <select style={s.select} value={genDifficulty}
                onChange={(e) => setGenDifficulty(e.target.value as Difficulty)}>
                {Object.entries(DIFF_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <Button variant="primary" onClick={handleGenerate} loading={genLoading} disabled={!genDescription.trim()}>
              生成预览
            </Button>
          </div>

          {genMsg && (
            <div style={{
              padding: '0.5rem 0.75rem', borderRadius: 6, marginBottom: '1rem',
              background: 'var(--primary-light)', color: 'var(--primary)', fontSize: '0.875rem',
            }}>{genMsg}</div>
          )}

          {/* Preview */}
          {genPreview && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '1rem', marginBottom: '1rem' }}>
              <h4 style={{ color: 'var(--primary)', marginBottom: '0.75rem' }}>生成预览</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.875rem' }}>
                <div><strong>标题：</strong>{genPreview.title}</div>
                <div><strong>难度：</strong><span style={s.badge(DIFF_COLORS[genPreview.difficulty] || '#888')}>{DIFF_LABELS[genPreview.difficulty]}</span></div>
                <div style={{ gridColumn: '1 / -1' }}><strong>主诉：</strong>{genPreview.chiefComplaint}</div>
                <div style={{ gridColumn: '1 / -1' }}><strong>场景：</strong>{genPreview.description}</div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>生命体征：</strong>
                  {Object.entries(genPreview.vitals).map(([k, v]) => (
                    <span key={k} style={{ marginRight: '0.75rem' }}>
                      {k === 'temperature' ? '体温' : k === 'heartRate' ? '心率' : k === 'bloodPressure' ? '血压' : k === 'respiratoryRate' ? '呼吸' : k === 'oxygenSaturation' ? 'SpO₂' : k === 'consciousness' ? '神志' : k}: {v}
                    </span>
                  ))}
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>正确选项：</strong>
                  <span style={s.badge(TRIAGE_COLORS[genPreview.triageLevel] || '#888')}>
                    {genPreview.options.find(o => o.id === genPreview.correctOptionId)?.label || genPreview.triageLevel}
                  </span>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>选项：</strong>
                  {genPreview.options.map(o => (
                    <div key={o.id} style={{
                      padding: '0.25rem 0.5rem', marginBottom: '0.25rem', borderRadius: 4,
                      background: o.id === genPreview.correctOptionId ? 'var(--secondary-light)' : 'transparent',
                      border: o.id === genPreview.correctOptionId ? '1px solid var(--secondary)' : '1px solid transparent',
                      fontSize: '0.8125rem',
                    }}>
                      {o.label}: {o.description}
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
                <Button variant="primary" onClick={handleSaveGenerated}>保存到病例库</Button>
                <Button variant="ghost" onClick={() => setGenPreview(null)}>放弃</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ── Modal: Add/Edit Case Form ── */}
      {showForm && (
        <CaseFormModal
          editCase={editingCase}
          onSave={(data) => {
            if (editingCase) {
              handleUpdateCase(editingCase.id, data);
            } else {
              handleCreateCase(data as CreateCasePayload);
            }
          }}
          onClose={() => { setShowForm(false); setEditingCase(null); }}
        />
      )}
    </div>
  );
};

// ── Case Form Modal ─────────────────────────────────────────────────────

function CaseFormModal({
  editCase, onSave, onClose,
}: {
  editCase: CaseFull | null;
  onSave: (data: Partial<CreateCasePayload> | CreateCasePayload) => void;
  onClose: () => void;
}) {
  const isEdit = editCase !== null;
  const [title, setTitle] = useState(editCase?.title ?? '');
  const [description, setDescription] = useState(editCase?.description ?? '');
  const [chiefComplaint, setChiefComplaint] = useState(editCase?.chiefComplaint ?? '');
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (editCase?.difficulty as Difficulty) || Difficulty.JUNIOR
  );
  const [triageLevel, setTriageLevel] = useState<string>(editCase?.triageLevel ?? 'III');
  const [correctId, setCorrectId] = useState(editCase?.correctOptionId ?? '');
  const [explanation, setExplanation] = useState(editCase?.explanation ?? '');
  const [tagsStr, setTagsStr] = useState(editCase?.tags?.join(', ') ?? '');
  const [timeLimit, setTimeLimit] = useState(editCase?.timeLimit ?? 90);
  const [medicalHistory, setMedicalHistory] = useState(editCase?.medicalHistory ?? '');
  const [options, setOptions] = useState<CaseOption[]>(
    editCase?.options ?? [
      { id: 'a', label: 'I级（复苏）', triageLevel: 'I', description: '立即抢救' },
      { id: 'b', label: 'II级（危急）', triageLevel: 'II', description: '10分钟内处置' },
      { id: 'c', label: 'III级（紧急）', triageLevel: 'III', description: '30分钟内处置' },
      { id: 'd', label: 'IV级（非紧急）', triageLevel: 'IV', description: '可等待' },
    ]
  );
  const [vitals, setVitals] = useState<Record<string, string>>(
    editCase?.vitals ? Object.entries(editCase.vitals).reduce((acc, [k, v]) => {
      acc[k] = v ?? '';
      return acc;
    }, {} as Record<string, string>) : {
      temperature: '', heartRate: '', bloodPressure: '', respiratoryRate: '', oxygenSaturation: '', consciousness: '',
    }
  );
  const [error, setError] = useState('');

  const handleSave = () => {
    setError('');
    const missing: string[] = [];
    if (!title.trim()) missing.push('标题');
    if (!description.trim()) missing.push('描述');
    if (!chiefComplaint.trim()) missing.push('主诉');
    if (options.length < 2) missing.push('至少2个选项');
    const validIds = options.map(o => o.id);
    if (correctId && !validIds.includes(correctId)) missing.push('正确答案ID不匹配');

    if (missing.length > 0) {
      setError(`请完善以下字段: ${missing.join(', ')}`);
      return;
    }

    const vitalsObj: Record<string, string> = {};
    for (const [k, v] of Object.entries(vitals)) {
      if (v.trim()) vitalsObj[k] = v.trim();
    }

    const payload: CreateCasePayload = {
      title: title.trim(),
      description: description.trim(),
      chiefComplaint: chiefComplaint.trim(),
      vitals: vitalsObj,
      medicalHistory: medicalHistory.trim() || undefined,
      difficulty,
      triageLevel,
      options,
      correctOptionId: correctId || options[0].id,
      explanation: explanation.trim(),
      tags: tagsStr.split(',').map(t => t.trim()).filter(Boolean),
      timeLimit,
    };
    onSave(payload);
  };

  const handleVitalChange = (key: string, value: string) => {
    setVitals(prev => ({ ...prev, [key]: value }));
  };

  const handleOptionChange = (idx: number, updated: CaseOption) => {
    setOptions(prev => prev.map((o, i) => (i === idx ? updated : o)));
  };

  const handleAddOption = () => {
    const id = String.fromCharCode(97 + options.length); // a, b, c, d...
    setOptions(prev => [...prev, { id, label: '', triageLevel: 'IV', description: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    const removed = options[idx];
    setOptions(prev => prev.filter((_, i) => i !== idx));
    if (correctId === removed.id) setCorrectId('');
  };

  return (
    <div style={s.modalOverlay} onClick={onClose}>
      <div style={s.modal} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>{isEdit ? '编辑病例' : '添加病例'}</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--text-light)' }}>×</button>
        </div>

        {error && (
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: 6, marginBottom: '1rem', background: 'var(--danger-light)', color: 'var(--danger)', fontSize: '0.875rem' }}>{error}</div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          {/* Title */}
          <div style={{ gridColumn: '1 / -1', ...s.field }}>
            <label style={s.label}>标题 *</label>
            <input style={s.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="病例标题" />
          </div>

          {/* Chief complaint */}
          <div style={{ gridColumn: '1 / -1', ...s.field }}>
            <label style={s.label}>主诉 *</label>
            <input style={s.input} value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} placeholder="主诉" />
          </div>

          {/* Description */}
          <div style={{ gridColumn: '1 / -1', ...s.field }}>
            <label style={s.label}>描述 *</label>
            <textarea style={s.textarea} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="病例详细描述" />
          </div>

          {/* Difficulty */}
          <div style={s.field}>
            <label style={s.label}>难度</label>
            <select style={s.select} value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
              {Object.entries(DIFF_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          {/* Triage level */}
          <div style={s.field}>
            <label style={s.label}>正确分诊级别</label>
            <select style={s.select} value={triageLevel}
              onChange={(e) => setTriageLevel(e.target.value)}>
              {Object.entries(TRIAGE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          {/* Time limit */}
          <div style={s.field}>
            <label style={s.label}>限时（秒）</label>
            <input style={s.input} type="number" value={timeLimit}
              onChange={(e) => setTimeLimit(Math.max(30, Number(e.target.value)))}
              min={30} max={300} />
          </div>

          {/* Tags */}
          <div style={s.field}>
            <label style={s.label}>标签（逗号分隔）</label>
            <input style={s.input} value={tagsStr} onChange={(e) => setTagsStr(e.target.value)} placeholder="如: 发热, 感染" />
          </div>
        </div>

        {/* Vital signs */}
        <div style={{ marginTop: '0.75rem' }}>
          <label style={s.label}>生命体征（留空表示无数据）</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
            {[
              { key: 'temperature', label: '体温(℃)' },
              { key: 'heartRate', label: '心率(次/分)' },
              { key: 'bloodPressure', label: '血压(mmHg)' },
              { key: 'respiratoryRate', label: '呼吸(次/分)' },
              { key: 'oxygenSaturation', label: 'SpO₂(%)' },
              { key: 'consciousness', label: '神志' },
            ].map(({ key, label }) => (
              <input key={key} style={s.input} placeholder={label}
                value={vitals[key] || ''} onChange={(e) => handleVitalChange(key, e.target.value)} />
            ))}
          </div>
        </div>

        {/* Medical history */}
        <div style={{ marginTop: '0.75rem', ...s.field }}>
          <label style={s.label}>病史</label>
          <textarea style={s.textarea} value={medicalHistory}
            onChange={(e) => setMedicalHistory(e.target.value)} placeholder="患者病史" />
        </div>

        {/* Options */}
        <div style={{ marginTop: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.375rem' }}>
            <label style={s.label}>选项 *</label>
            <button onClick={handleAddOption}
              style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '0.125rem 0.5rem', cursor: 'pointer', fontSize: '0.8125rem', color: 'var(--primary)' }}>
              + 添加选项
            </button>
          </div>
          {options.map((opt, idx) => (
            <div key={opt.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.375rem' }}>
              <input type="radio" name="correctOption"
                checked={correctId === opt.id}
                onChange={() => setCorrectId(opt.id)}
                title="设此选项为正确答案" />
              <OptionRow idx={idx} option={opt} onChange={(o) => handleOptionChange(idx, o)}
                onRemove={() => handleRemoveOption(idx)} />
            </div>
          ))}
          <div style={{ fontSize: '0.75rem', color: 'var(--text-light)', marginTop: '0.25rem' }}>
            ⚪ 单选按钮标记正确答案
          </div>
        </div>

        {/* Explanation */}
        <div style={{ marginTop: '0.75rem', ...s.field }}>
          <label style={s.label}>解析</label>
          <textarea style={s.textarea} value={explanation}
            onChange={(e) => setExplanation(e.target.value)} placeholder="正确选项的解释说明" />
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={handleSave}>{isEdit ? '保存修改' : '创建病例'}</Button>
        </div>
      </div>
    </div>
  );
}

export default Admin;
