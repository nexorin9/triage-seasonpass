// ====================================================================
// Triage-SeasonPass — Report Export Utility
// ====================================================================
// Generates a self-contained standalone HTML file from the current
// training report, embedding chart SVGs and all statistics inline.
// Suitable for printing, archiving, or sharing with supervisors.
// ====================================================================

import type { ReportData } from './api';

// ── Helpers ──

const DIFFICULTY_LABELS: Record<string, string> = {
  TRAINEE: '新手级', JUNIOR: '初级', SENIOR: '高级', EXPERT: '专家级',
};
const DIFFICULTY_ORDER = ['TRAINEE', 'JUNIOR', 'SENIOR', 'EXPERT'];
const DIFFICULTY_COLORS: Record<string, string> = {
  TRAINEE: '#34a853', JUNIOR: '#1a73e8', SENIOR: '#f9ab00', EXPERT: '#ea4335',
};
const TRIAGE_LABELS: Record<string, string> = {
  I: 'I级（复苏）', II: 'II级（危急）', III: 'III级（紧急）', IV: 'IV级（非紧急）',
};
const TRIAGE_ORDER = ['I', 'II', 'III', 'IV'];
const TRIAGE_COLORS: Record<string, string> = {
  I: '#ea4335', II: '#fbbc04', III: '#34a853', IV: '#1a73e8',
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

// ── Inline CSS for the standalone report ──

const STYLES = `
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC',
    'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.6;
  color: #202124;
  background: #fff;
  padding: 2rem 1.5rem;
  max-width: 900px;
  margin: 0 auto;
}
@media print {
  body { padding: 0.5in; }
  .no-print { display: none !important; }
  .page-break { page-break-before: always; }
}
h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
h2 { font-size: 1.15rem; margin: 1.25rem 0 0.75rem; color: #1a73e8; border-bottom: 2px solid #e8eaed; padding-bottom: 0.35rem; }
.header { margin-bottom: 1.5rem; }
.header .sub { color: #5f6368; font-size: 0.85rem; margin-top: 0.25rem; }
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 0.6rem;
  margin-bottom: 1.25rem;
}
.stat-box {
  text-align: center;
  padding: 1rem 0.75rem;
  background: #f8f9fa;
  border-radius: 8px;
}
.stat-box .value { font-size: 1.5rem; font-weight: 700; color: #1a73e8; }
.stat-box .label { font-size: 0.75rem; color: #5f6368; margin-top: 0.25rem; }
.section { margin-bottom: 1.5rem; }
.chart-container { margin: 1rem 0; text-align: center; }
.chart-container svg { max-width: 100%; height: auto; }
.diff-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.diff-card {
  padding: 1rem;
  border-radius: 8px;
  border: 1px solid #e8eaed;
  background: #fff;
}
.diff-card .dot {
  display: inline-block;
  width: 10px; height: 10px;
  border-radius: 50%;
  margin-right: 0.5rem;
}
.diff-card .name { font-weight: 600; font-size: 0.9rem; }
.diff-card .detail { font-size: 0.8rem; color: #5f6368; line-height: 1.8; }
.weak-item { margin-bottom: 0.6rem; }
.weak-item .row {
  display: flex;
  justify-content: space-between;
  font-size: 0.85rem;
  margin-bottom: 0.2rem;
}
.weak-item .row .cat { font-weight: 500; }
.weak-item .bar-bg {
  background: #e8eaed;
  border-radius: 4px;
  height: 8px;
  overflow: hidden;
}
.weak-item .bar-fill {
  height: 100%;
  border-radius: 4px;
}
.weak-item .suggestion { font-size: 0.75rem; color: #5f6368; margin-top: 0.15rem; }
.footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #e8eaed; text-align: center; font-size: 0.75rem; color: #9aa0a6; }
`;

// ── Builders ──

function buildStatBoxes(stats: ReportData['stats']): string {
  const items = [
    { label: '总答题数', value: stats.totalCases },
    { label: '正确率', value: formatRate(stats.correctRate) },
    { label: '最高连胜', value: `${stats.highestStreak}` },
    { label: '平均分', value: stats.averageScore },
    { label: '最高分', value: stats.highestScore },
    { label: '总 XP', value: stats.totalXp },
    { label: '当前等级', value: `Lv.${stats.currentLevel}` },
    { label: '平均用时', value: formatTime(stats.averageTime) },
  ];
  return items
    .map(
      (item) =>
        `<div class="stat-box"><div class="value">${item.value}</div><div class="label">${item.label}</div></div>`,
    )
    .join('');
}

function buildDifficultyCards(byDifficulty: Record<string, ReportData['byDifficulty'][string]>): string {
  return DIFFICULTY_ORDER
    .filter((d) => byDifficulty[d]?.total > 0)
    .map((d) => {
      const color = DIFFICULTY_COLORS[d] || '#999';
      return `<div class="diff-card">
        <div class="name"><span class="dot" style="background:${color}"></span>${DIFFICULTY_LABELS[d] || d}</div>
        <div class="detail">题数：${byDifficulty[d].total} | 正确率：${formatRate(byDifficulty[d].correctRate)}</div>
        <div class="detail">平均分：${byDifficulty[d].averageScore}</div>
      </div>`;
    })
    .join('');
}

function buildWeakCategories(weakCategories: ReportData['weakCategories']): string {
  return weakCategories
    .map((wc) => {
      const barColor = wc.correctRate < 50 ? '#ea4335' : wc.correctRate < 70 ? '#f9ab00' : '#34a853';
      return `<div class="weak-item">
        <div class="row"><span class="cat">${wc.category}</span><span style="color:${barColor};font-weight:600">${formatRate(wc.correctRate)}</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${wc.correctRate}%;background:${barColor}"></div></div>
        <div class="suggestion">${wc.suggestion}</div>
      </div>`;
    })
    .join('');
}

function buildTriageTable(byTriageLevel: ReportData['byTriageLevel']): string {
  const rows = TRIAGE_ORDER
    .filter((tl) => byTriageLevel[tl]?.total > 0)
    .map((tl) => {
      const color = TRIAGE_COLORS[tl] || '#999';
      return `<tr>
        <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px"></span>${TRIAGE_LABELS[tl] || tl}</td>
        <td>${byTriageLevel[tl].total}</td>
        <td>${byTriageLevel[tl].correct}</td>
        <td>${formatRate(byTriageLevel[tl].correctRate)}</td>
      </tr>`;
    })
    .join('');
  return rows ? `<table style="width:100%;border-collapse:collapse;margin-top:0.5rem">
    <thead><tr style="background:#f8f9fa"><th style="text-align:left;padding:0.5rem">分诊级别</th><th style="text-align:left;padding:0.5rem">题数</th><th style="text-align:left;padding:0.5rem">正确数</th><th style="text-align:left;padding:0.5rem">正确率</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>` : '<p style="color:#999">暂无数据</p>';
}

function buildTrendTable(trend: ReportData['trend']): string {
  if (trend.length === 0) return '<p style="color:#999">暂无趋势数据</p>';
  const rows = trend
    .map(
      (t) => `<tr>
        <td>${t.date}</td>
        <td>${t.score}</td>
        <td>${t.correct ? '✅' : '❌'}</td>
      </tr>`,
    )
    .join('');
  return `<table style="width:100%;border-collapse:collapse;margin-top:0.5rem">
    <thead><tr style="background:#f8f9fa"><th style="text-align:left;padding:0.5rem">日期</th><th style="text-align:left;padding:0.5rem">平均分</th><th style="text-align:left;padding:0.5rem">全对</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

// ── Main export function ──

export interface ChartSvgs {
  trendSvg?: string;
  difficultySvg?: string;
  triageSvg?: string;
}

/**
 * Generate a stand-alone HTML report and trigger a browser download.
 *
 * @param report    - The ReportData returned by the backend
 * @param chartSvgs - Serialized SVG markup for recharts (pass empty strings
 *                    if charts are unavailable)
 */
export function exportReportHtml(report: ReportData, chartSvgs: ChartSvgs): void {
  const { user: userInfo, stats, byDifficulty, byTriageLevel, weakCategories, trend } = report;

  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>训练报告 - ${userInfo.name} - Triage-SeasonPass</title>
  <style>${STYLES}</style>
</head>
<body>

<div class="header">
  <h1>🏥 急诊分诊训练报告</h1>
  <div class="sub">${userInfo.name} · ${userInfo.role} · 加入 ${userInfo.joinedDays} 天 · 生成时间：${now}</div>
</div>

<!-- ======== Stats ======== -->
<h2>总体统计</h2>
<div class="stats-grid">${buildStatBoxes(stats)}</div>

<!-- ======== Trend ======== -->
<h2>分数趋势</h2>
<div class="section">
  ${chartSvgs.trendSvg ? `<div class="chart-container">${chartSvgs.trendSvg}</div>` : ''}
  ${buildTrendTable(trend)}
</div>

<!-- ======== Difficulty ======== -->
<h2>难度等级表现</h2>
<div class="section">
  <div class="diff-grid">${buildDifficultyCards(byDifficulty)}</div>
  ${chartSvgs.difficultySvg ? `<div class="chart-container">${chartSvgs.difficultySvg}</div>` : ''}
</div>

<!-- ======== Triage Level ======== -->
<h2>分诊级别正确率</h2>
<div class="section">
  ${chartSvgs.triageSvg ? `<div class="chart-container">${chartSvgs.triageSvg}</div>` : ''}
  ${buildTriageTable(byTriageLevel)}
</div>

<!-- ======== Weak Categories ======== -->
${weakCategories.length > 0 ? `
<h2>薄弱环节</h2>
<div class="section">
  <p style="font-size:0.85rem;margin-bottom:0.75rem;color:#5f6368">以下按正确率从低到高排列</p>
  ${buildWeakCategories(weakCategories)}
</div>` : ''}

<div class="footer">
  <p>报告由 Triage-SeasonPass（急诊分诊闯关季票训练器）自动生成</p>
  <p>${now}</p>
</div>

</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `训练报告_${userInfo.name}_${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
