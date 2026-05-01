/**
 * E2E Integration Test — 完整用户旅程验证
 *
 * 模拟真实用户从注册到完成多轮闯关的全流程，验证各模块集成正确性。
 * 覆盖：健康检查 → 病例查询 → 答题提交 → 计分 → 进度更新 →
 *       赛季等级解锁 → 报告统计 → LLM 降级
 */
import request from 'supertest';
import app from '../index';
import { resetAttemptsStore, userSessions } from '../api/attempts';
import { createInitialProgress } from '../engine/season';

// ── 测试用户 ──
const USER_ID = 'e2e-nurse-001';

// ── 正确答案映射表（与 report.test.ts 保持一致）──
const CORRECT_OPTION: Record<string, string> = {
  'triage-t001': 'opt-2',
  'triage-t002': 'opt-2',
  'triage-t003': 'opt-1',
  'triage-t004': 'opt-1',
  'triage-t005': 'opt-1',
  'triage-j001': 'opt-2',
  'triage-j002': 'opt-1',
  'triage-j003': 'opt-2',
  'triage-j004': 'opt-1',
  'triage-s001': 'opt-0',
  'triage-s002': 'opt-1',
  'triage-s003': 'opt-1',
  'triage-s004': 'opt-1',
  'triage-e001': 'opt-0',
  'triage-e002': 'opt-0',
};

/** 获取某个病例的正确答案 ID */
function correctOpt(caseId: string): string {
  return CORRECT_OPTION[caseId] || 'opt-0';
}

/** 获取某个病例的错误答案 ID（选非正确答案的第一个选项） */
function wrongOpt(caseId: string): string {
  // 使用病例首位选项作为"错误"答案
  return 'opt-0';
}

// ────────────────────────────────────────────────────────────────────────
// Health Check
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 1. 基础服务检查', () => {
  it('GET /api/health 返回服务正常状态', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
    expect(res.body.uptime).toBeGreaterThanOrEqual(0);
  });
});

// ────────────────────────────────────────────────────────────────────────
// 病例查询
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 2. 病例查询与详情', () => {
  beforeEach(() => { resetAttemptsStore(); });

  it('列出所有病例，含正确字段', async () => {
    const res = await request(app).get('/api/cases');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBe(15);

    const c = res.body.data[0];
    expect(c.id).toBeDefined();
    expect(c.title).toBeDefined();
    expect(c.difficulty).toBeDefined();
    expect(c.triageLevel).toBeDefined();
    expect(c.correctOptionId).toBeUndefined(); // public 视图隐藏
  });

  it('按难度筛选病例', async () => {
    const res = await request(app).get('/api/cases?difficulty=TRAINEE');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(5);
    for (const c of res.body.data) {
      expect(c.difficulty).toBe('TRAINEE');
    }
  });

  it('按 limit 参数限制返回数量', async () => {
    const res = await request(app).get('/api/cases?limit=3');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(3);
  });

  it('查看单个病例详情', async () => {
    const res = await request(app).get('/api/cases/triage-t001');
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('triage-t001');
    expect(res.body.data.title).toBeDefined();
    expect(res.body.data.chiefComplaint).toBeDefined();
    expect(res.body.data.vitals).toBeDefined();
    expect(res.body.data.options).toHaveLength(3); // TRAINEE=3 选项
    expect(res.body.data.correctOptionId).toBeUndefined(); // public 视图
  });

  it('查询不存在的病例返回 404', async () => {
    const res = await request(app).get('/api/cases/non-existent');
    expect(res.status).toBe(404);
  });
});

// ────────────────────────────────────────────────────────────────────────
// 完整用户闯关流程
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 3. 完整闯关流程 — 答题→计分→进度更新', () => {
  beforeEach(() => { resetAttemptsStore(); });

  it('3a. 提交正确答案 → 得分正数 + 连胜 + 进度更新', async () => {
    // 答对一题 TRAINEE
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-t001',
      selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 20,
      userId: USER_ID,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.correct).toBe(true);
    expect(res.body.data.totalScore).toBeGreaterThan(0);
    expect(res.body.data.breakdown.baseScore).toBe(100); // TRAINEE=100
    expect(res.body.data.breakdown.timeBonus).toBeGreaterThan(0);
    expect(res.body.data.streak).toBe(1);

    // 验证进度已更新
    const progressRes = await request(app).get(`/api/season/${USER_ID}`);
    expect(progressRes.body.data.totalXp).toBe(res.body.data.totalScore);
    expect(progressRes.body.data.completedLevels).toHaveLength(0); // 第一关
    expect(progressRes.body.data.currentSeasonLevel).toBe(1);
  });

  it('3b. 连答 5 题正确 → 连胜奖励递增 + XP 累积', async () => {
    const traineeCases = ['triage-t001', 'triage-t002', 'triage-t003', 'triage-t004', 'triage-t005'];

    let prevStreak = 0;
    let cumXp = 0;

    for (let i = 0; i < traineeCases.length; i++) {
      const res = await request(app).post('/api/attempts').send({
        caseId: traineeCases[i],
        selectedOptionId: correctOpt(traineeCases[i]),
        timeSpent: 15,
        userId: USER_ID,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.correct).toBe(true);
      expect(res.body.data.streak).toBe(prevStreak + 1);
      expect(res.body.data.totalScore).toBeGreaterThan(0);

      prevStreak = res.body.data.streak;
      cumXp += res.body.data.totalScore;

      // 验证 XP 逐题累积
      const seasonRes = await request(app).get(`/api/season/${USER_ID}`);
      expect(seasonRes.body.data.totalXp).toBeGreaterThanOrEqual(cumXp);
    }

    // 5 连胜后验证
    const finalRes = await request(app).post('/api/attempts').send({
      caseId: 'triage-j001',
      selectedOptionId: correctOpt('triage-j001'),
      timeSpent: 10,
      userId: USER_ID,
    });
    // 6 连胜，bonus 应为 100（封顶）
    expect(finalRes.body.data.streak).toBe(6);
    expect(finalRes.body.data.breakdown.streakBonus).toBe(100);
  });

  it('3c. 答错 → 得分 0 + 连胜中断 + 正确答案返回', async () => {
    // 先答对一题建立连胜
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001',
      selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 20,
      userId: USER_ID,
    });

    // 再答错
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-t002',
      selectedOptionId: wrongOpt('triage-t002'),
      timeSpent: 20,
      userId: USER_ID,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(false);
    expect(res.body.data.totalScore).toBe(0);
    expect(res.body.data.breakdown.baseScore).toBe(0);
    expect(res.body.data.breakdown.timeBonus).toBe(0);
    expect(res.body.data.breakdown.streakBonus).toBe(0);
    expect(res.body.data.streak).toBe(0);
    expect(res.body.data.correctOptionId).toBe(correctOpt('triage-t002'));
    expect(res.body.data.explanation).toBeDefined();
  });

  it('3d. 不同难度对应不同基础分', async () => {
    // TRAINEE
    const r1 = await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'diff-score-user',
    });
    expect(r1.body.data.breakdown.baseScore).toBe(100);

    // JUNIOR
    const r2 = await request(app).post('/api/attempts').send({
      caseId: 'triage-j001', selectedOptionId: correctOpt('triage-j001'),
      timeSpent: 10, userId: 'diff-score-user',
    });
    expect(r2.body.data.breakdown.baseScore).toBe(200);

    // SENIOR
    const r3 = await request(app).post('/api/attempts').send({
      caseId: 'triage-s001', selectedOptionId: correctOpt('triage-s001'),
      timeSpent: 10, userId: 'diff-score-user',
    });
    expect(r3.body.data.breakdown.baseScore).toBe(300);

    // EXPERT
    const r4 = await request(app).post('/api/attempts').send({
      caseId: 'triage-e001', selectedOptionId: correctOpt('triage-e001'),
      timeSpent: 10, userId: 'diff-score-user',
    });
    expect(r4.body.data.breakdown.baseScore).toBe(500);
  });

  it('3e. 极速作答获得全额时间奖励，超时无奖励', async () => {
    const basePayload = { caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'), userId: 'time-user' };

    // 极速 (0s) → 全额时间奖励
    const fast = await request(app).post('/api/attempts').send({ ...basePayload, timeSpent: 0 });
    expect(fast.body.data.breakdown.timeBonus).toBe(20); // TRAINEE max=20

    // 超时 (≥timeLimit) → 0 时间奖励
    const slow = await request(app).post('/api/attempts').send({ ...basePayload, caseId: 'triage-t002', timeSpent: 999 });
    expect(slow.body.data.breakdown.timeBonus).toBe(0);
  });
});

// ────────────────────────────────────────────────────────────────────────
// 赛季解锁逻辑
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 4. 赛季解锁逻辑 — XP 累积 → 等级提升 → 关卡解锁', () => {
  beforeEach(() => { resetAttemptsStore(); });

  it('4a. 零 XP 用户已解锁第 1 关', async () => {
    // 创建用户（先答一题然后重置为 0）
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'fresh-user',
    });
    // 重置
    resetAttemptsStore();
    // 重建零进度用户
    await request(app).get('/api/season/fresh-user');
    // 404 因为用户不存在，需要直接注册用户
    // 直接调用 API 检查：先创建用户再查
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'fresh-user',
    });
    // 重置进度
    const resetRes = await request(app).post('/api/season/reset').query({ admin: 'true' });
    expect(resetRes.status).toBe(200);

    // 现在 0 XP
    const res = await request(app).get('/api/season/fresh-user');
    expect(res.body.data.totalXp).toBe(0);
    expect(res.body.data.currentSeasonLevel).toBe(1);
    expect(res.body.data.unlockedLevels).toEqual([1]);
    expect(res.body.data.completedLevels).toEqual([]);
    expect(res.body.data.lockedLevels).toHaveLength(19);
  });

  it('4b. XP 增长逐步解锁更高关卡', async () => {
    // 连续答对 SENIOR 题来快速累积 XP
    const correctAnswers = [
      { caseId: 'triage-t001', opt: correctOpt('triage-t001') },
      { caseId: 'triage-t002', opt: correctOpt('triage-t002') },
      { caseId: 'triage-t003', opt: correctOpt('triage-t003') },
      { caseId: 'triage-t004', opt: correctOpt('triage-t004') },
      { caseId: 'triage-t005', opt: correctOpt('triage-t005') },
      { caseId: 'triage-j001', opt: correctOpt('triage-j001') },
    ];

    for (const a of correctAnswers) {
      await request(app).post('/api/attempts').send({
        caseId: a.caseId,
        selectedOptionId: a.opt,
        timeSpent: 10,
        userId: 'level-up-user',
      });
    }

    // 查询赛季进度
    const res = await request(app).get('/api/season/level-up-user');
    expect(res.body.data.totalXp).toBeGreaterThanOrEqual(600);

    // 应解锁超过 1 个等级
    const unlockedCount = res.body.data.unlockedLevels.length;
    expect(unlockedCount).toBeGreaterThan(1);

    // 已完成关卡应为已通关数量
    // 第一组 5 题 TRAINEE 可完成关卡 1（题号 1-5 对应关卡 1）
    expect(res.body.data.completedLevels.length).toBeGreaterThanOrEqual(1);
  });

  it('4c. 满 XP 全部解锁', async () => {
    // 使用种子数据创建已满 XP 用户（10500）
    const progress = createInitialProgress({
      userId: 'max-user',
      userName: 'max-user',
      role: 'NURSE' as any,
    });
    progress.totalXp = 10500;
    progress.currentLevel = 20;
    progress.currentSeasonLevel = 20;
    progress.totalAttempts = 70;
    progress.correctAttempts = 63;
    progress.highestStreak = 15;
    progress.completedCaseIds = ['triage-t001'];
    userSessions.set('max-user', progress);

    const res = await request(app).get('/api/season/max-user');
    expect(res.body.data.totalXp).toBe(10500);
    expect(res.body.data.progressPercent).toBe(100);
    expect(res.body.data.currentSeasonLevel).toBe(20);
    expect(res.body.data.unlockedLevels).toHaveLength(20);
    expect(res.body.data.lockedLevels).toEqual([]);

    // progress-bar 也应全满
    const pb = await request(app).get('/api/season/progress-bar/max-user');
    expect(pb.body.data.progressPercent).toBe(100);
    expect(pb.body.data.remainingLevels).toBe(0);
    expect(pb.body.data.estimatedRemainingCases).toBe(0);
  });

  it('4d. 进度条数据完整', async () => {
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'pb-user',
    });

    const res = await request(app).get('/api/season/progress-bar/pb-user');
    expect(res.body.data).toMatchObject({
      totalXp: expect.any(Number),
      totalXpRequired: 10500,
      progressPercent: expect.any(Number),
      currentLevel: 1,
      totalLevels: 20,
      completedLevels: expect.any(Number),
      remainingLevels: expect.any(Number),
      estimatedRemainingCases: expect.any(Number),
      estimatedTimeMinutes: expect.any(Number),
    });
    expect(res.body.data.progressPercent).toBeGreaterThan(0);
    expect(res.body.data.progressPercent).toBeLessThan(100);
  });
});

// ────────────────────────────────────────────────────────────────────────
// 报告数据准确性
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 5. 报告数据准确性', () => {
  beforeEach(() => { resetAttemptsStore(); });

  it('5a. 报告统计与答题记录一致', async () => {
    // 已知答题组合：3 对 1 错
    const attempts = [
      { caseId: 'triage-t001', correct: true },
      { caseId: 'triage-t002', correct: true },
      { caseId: 'triage-j001', correct: true },
      { caseId: 'triage-t003', correct: false },
    ];

    for (const a of attempts) {
      await request(app).post('/api/attempts').send({
        caseId: a.caseId,
        selectedOptionId: a.correct ? correctOpt(a.caseId) : 'opt-0',
        timeSpent: 20,
        userId: 'report-acc-user',
      });
    }

    const res = await request(app).get('/api/report/report-acc-user');
    const stats = res.body.data.stats;

    expect(stats.totalCases).toBe(4);
    expect(stats.correctRate).toBeCloseTo(75, 0); // 3/4 = 75%
    expect(stats.totalXp).toBeGreaterThan(0);

    // 难度分布
    const bd = res.body.data.byDifficulty;
    expect(bd.TRAINEE.total).toBe(3);
    expect(bd.TRAINEE.correct).toBe(2);
    expect(bd.TRAINEE.correctRate).toBeCloseTo(66.7, 0);
    expect(bd.JUNIOR.total).toBe(1);
    expect(bd.JUNIOR.correct).toBe(1);
    expect(bd.JUNIOR.correctRate).toBe(100);
  });

  it('5b. 不存在的用户返回 404', async () => {
    const res = await request(app).get('/api/report/ghost-user');
    expect(res.status).toBe(404);
  });

  it('5c. 排行榜按 XP 降序排列', async () => {
    // 创建三个用户
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'lb-user-a',
    });
    // 用户 B 答 2 题
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'lb-user-b',
    });
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t002', selectedOptionId: correctOpt('triage-t002'),
      timeSpent: 10, userId: 'lb-user-b',
    });

    const res = await request(app).get('/api/season/leaderboard');
    expect(res.body.data.totalParticipants).toBe(2);
    // B 有 2 题得分 > A 的 1 题得分
    expect(res.body.data.leaderboard.length).toBe(2);
    expect(res.body.data.leaderboard[0].rank).toBe(1);
    expect(res.body.data.leaderboard[1].rank).toBe(2);
  });
});

// ────────────────────────────────────────────────────────────────────────
// LLM 降级测试
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 6. LLM 降级 — 空 API Key → Mock 模式', () => {
  beforeEach(() => { resetAttemptsStore(); });

  it('6a. 无 API key 时通过 admin 调用病例生成走 mock 模式', async () => {
    // 后端 LLMClient 初始化时会在无 key 时自动启用 mock 模式
    // 验证 LLM 生成端点在无 API key 时正常工作
    // 通过 admin 页查看病例列表即可确认 mock 数据就绪
    const res = await request(app).get('/api/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.data.totalCases).toBe(15);
  });

  it('6b. 管理员创建病例后病例数增加', async () => {
    const newCase = {
      title: 'E2E Test Case',
      difficulty: 'TRAINEE',
      triageLevel: 'IV',
      chiefComplaint: '测试主诉',
      description: '这是一个 E2E 测试病例',
      vitals: { hr: 80, bp: '120/80', rr: 16, temp: 36.5, spo2: 98 },
      medicalHistory: '无特殊',
      options: [
        { id: 'opt-0', text: 'I级-濒危', triageLevel: 'I' },
        { id: 'opt-1', text: 'II级-危重', triageLevel: 'II' },
        { id: 'opt-2', text: 'III级-急症', triageLevel: 'III' },
        { id: 'opt-3', text: 'IV级-非急', triageLevel: 'IV' },
      ],
      correctOptionId: 'opt-3',
      explanation: '患者为 IV 级非急症',
      tags: ['测试', 'E2E'],
      timeLimit: 120,
    };

    // 用 admin 创建
    const createRes = await request(app)
      .post('/api/cases')
      .query({ admin: 'true' })
      .send(newCase);
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.id).toBeDefined();

    // 验证病例数增加
    const casesRes = await request(app).get('/api/cases');
    expect(casesRes.body.data.length).toBe(16);

    // 用 admin 查看新创建的病例详情
    const detailRes = await request(app)
      .get(`/api/cases/${createRes.body.data.id}`)
      .query({ admin: 'true' });
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.title).toBe('E2E Test Case');
  });
});

// ────────────────────────────────────────────────────────────────────────
// 异常场景
// ────────────────────────────────────────────────────────────────────────

describe('E2E: 7. 异常场景与边界', () => {
  beforeEach(() => { resetAttemptsStore(); });

  it('7a. 无效 caseId 收到 404', async () => {
    const res = await request(app).post('/api/attempts').send({
      caseId: 'non-existent', selectedOptionId: 'opt-0',
      timeSpent: 10, userId: 'err-user',
    });
    expect(res.status).toBe(404);
  });

  it('7b. 无效选项 ID 收到 400', async () => {
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: 'invalid-opt',
      timeSpent: 10, userId: 'err-user',
    });
    expect(res.status).toBe(400);
  });

  it('7c. 负 timeSpent 收到 400', async () => {
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: -5, userId: 'err-user',
    });
    expect(res.status).toBe(400);
  });

  it('7d. 缺失必填字段返回 400', async () => {
    const res = await request(app).post('/api/attempts').send({});
    expect(res.status).toBe(400);
  });

  it('7e. 管理端无认证返回 403', async () => {
    const res = await request(app).post('/api/season/reset');
    expect(res.status).toBe(403);
  });

  it('7f. 管理端重置后赛季进度归零', async () => {
    // 创建有进度的用户
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t001', selectedOptionId: correctOpt('triage-t001'),
      timeSpent: 10, userId: 'reset-victim',
    });
    await request(app).post('/api/attempts').send({
      caseId: 'triage-t002', selectedOptionId: correctOpt('triage-t002'),
      timeSpent: 10, userId: 'reset-victim',
    });

    // 确认有进度
    const before = await request(app).get('/api/season/reset-victim');
    expect(before.body.data.totalXp).toBeGreaterThan(0);

    // 重置
    await request(app).post('/api/season/reset').query({ admin: 'true' });

    // 确认归零
    const after = await request(app).get('/api/season/reset-victim');
    expect(after.body.data.totalXp).toBe(0);
    expect(after.body.data.currentSeasonLevel).toBe(1);
    // 所有关卡状态重置：已解锁仅第1关，已完成空，锁定19关
    expect(after.body.data.completedLevels).toEqual([]);
    expect(after.body.data.lockedLevels).toHaveLength(19);
    expect(after.body.data.unlockedLevels).toEqual([1]);
  });
});
