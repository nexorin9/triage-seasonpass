import request from 'supertest';
import app from '../../index';
import { resetAttemptsStore } from '../attempts';

beforeEach(() => {
  resetAttemptsStore();
});

// ============ POST /api/attempts ============

describe('POST /api/attempts', () => {
  const validPayload = {
    caseId: 'triage-t001',
    selectedOptionId: 'opt-2',
    timeSpent: 30,
    userId: 'test-nurse-1',
  };

  // ── Required fields ──

  it('should return 400 when caseId is missing', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, caseId: undefined });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('caseId');
  });

  it('should return 400 when selectedOptionId is missing', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, selectedOptionId: undefined });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('selectedOptionId');
  });

  it('should return 400 when timeSpent is missing', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, timeSpent: undefined });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('timeSpent');
  });

  it('should return 400 when userId is missing', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, userId: undefined });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('userId');
  });

  it('should return 400 when timeSpent is negative', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, timeSpent: -1 });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('non-negative');
  });

  // ── Case validation ──

  it('should return 404 when caseId does not exist', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, caseId: 'non-existent' });
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('not found');
  });

  it('should return 400 when selectedOptionId is not in options', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, selectedOptionId: 'opt-999' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('not a valid option');
  });

  // ── Correct / incorrect answers ──

  it('should return correct=true when answer is right', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send(validPayload);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.correct).toBe(true);
    expect(res.body.data.correctOptionId).toBe('opt-2');
    expect(res.body.data.explanation).toBeDefined();
    expect(res.body.data.totalScore).toBeGreaterThan(0);
    expect(res.body.data.breakdown.baseScore).toBeGreaterThan(0);
    expect(res.body.data.streak).toBe(1);
  });

  it('should return correct=false when answer is wrong', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, selectedOptionId: 'opt-0' });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(false);
    expect(res.body.data.totalScore).toBe(0);
    expect(res.body.data.breakdown.baseScore).toBe(0);
    expect(res.body.data.breakdown.timeBonus).toBe(0);
    expect(res.body.data.breakdown.streakBonus).toBe(0);
    expect(res.body.data.streak).toBe(0);
  });

  // ── Time bonus ──

  it('should give full time bonus for instant answer (0s)', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, timeSpent: 0 });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(true);
    // TRAINEE max time bonus = 20
    expect(res.body.data.breakdown.timeBonus).toBe(20);
  });

  it('should give partial time bonus for medium speed', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, timeSpent: 60 });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(true);
    // 120s limit, 60s spent = 50% remaining → 20 * 0.5 = 10
    expect(res.body.data.breakdown.timeBonus).toBe(10);
  });

  it('should give 0 time bonus when timeSpent >= timeLimit', async () => {
    const res = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, timeSpent: 120 });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(true);
    expect(res.body.data.breakdown.timeBonus).toBe(0);
  });

  // ── Streak tracking ──

  it('should increase streak on consecutive correct answers', async () => {
    const payload = (caseId: string) => ({
      caseId,
      selectedOptionId: 'opt-2',
      timeSpent: 30,
      userId: 'streak-test-user',
    });

    // First correct
    const r1 = await request(app).post('/api/attempts').send(payload('triage-t001'));
    expect(r1.body.data.streak).toBe(1);

    // Second correct
    const r2 = await request(app).post('/api/attempts').send(payload('triage-t002'));
    expect(r2.body.data.streak).toBe(2);
    // Streak bonus for 2 consecutive = 10
    expect(r2.body.data.breakdown.streakBonus).toBe(10);
  });

  it('should reset streak on wrong answer', async () => {
    const r1 = await request(app).post('/api/attempts').send(validPayload);
    expect(r1.body.data.streak).toBe(1);

    // Wrong answer
    const r2 = await request(app)
      .post('/api/attempts')
      .send({ ...validPayload, caseId: 'triage-t002', selectedOptionId: 'opt-0' });
    expect(r2.body.data.correct).toBe(false);
    expect(r2.body.data.streak).toBe(0);
  });

  it('should reset streak to 0 immediately after wrong, then increment again', async () => {
    const base = { userId: 'streak-reset-user', timeSpent: 20 };

    // Correct → streak 1
    const r1 = await request(app).post('/api/attempts').send({ ...base, caseId: 'triage-t001', selectedOptionId: 'opt-2' });
    expect(r1.body.data.streak).toBe(1);

    // Wrong → streak 0
    const r2 = await request(app).post('/api/attempts').send({ ...base, caseId: 'triage-t002', selectedOptionId: 'opt-0' });
    expect(r2.body.data.streak).toBe(0);

    // Correct → streak 1 again (not 3)
    const r3 = await request(app).post('/api/attempts').send({ ...base, caseId: 'triage-t003', selectedOptionId: 'opt-1' });
    expect(r3.body.data.streak).toBe(1);
  });

  // ── Level up detection ──

  it('should detect user level up when XP crosses threshold', async () => {
    // Use a SENIOR case that gives 300+ base score to cross level threshold quickly
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-s001',
      selectedOptionId: 'opt-0', // correct for s001
      timeSpent: 10,
      userId: 'level-up-user',
    });
    expect(res.body.data.correct).toBe(true);
    // SENIOR base=300, level up every 500 XP, so first correct should not level up user level
    expect(res.body.data.totalScore).toBeGreaterThanOrEqual(300);
    // But may level up season level
    expect(res.body.data.newLevel).toBeDefined();
  });

  // ── Multiple difficulty levels ──

  it('should handle JUNIOR case correctly', async () => {
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-j001',
      selectedOptionId: 'opt-2', // correct for j001
      timeSpent: 20,
      userId: 'multi-diff-user',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(true);
    expect(res.body.data.breakdown.baseScore).toBe(200); // JUNIOR base
  });

  it('should handle EXPERT case correctly', async () => {
    const res = await request(app).post('/api/attempts').send({
      caseId: 'triage-e001',
      selectedOptionId: 'opt-0', // correct for e001
      timeSpent: 10,
      userId: 'expert-user',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBe(true);
    expect(res.body.data.breakdown.baseScore).toBe(500); // EXPERT base
  });

  // ── User session auto-creation ──

  it('should auto-create user session for new userId', async () => {
    const res = await request(app).post('/api/attempts').send({
      ...validPayload,
      userId: 'brand-new-user',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.correct).toBeDefined();
  });

  // ── Streak bonus cap ──

  it('should cap streak bonus at 100 after 6+ consecutive correct', async () => {
    const payload = (caseId: string, correctOption: string) => ({
      caseId,
      selectedOptionId: correctOption,
      timeSpent: 10,
      userId: 'streak-cap-user',
    });

    // TRAINEE correct options
    const traineeCorrect: Record<string, string> = {
      'triage-t001': 'opt-2',
      'triage-t002': 'opt-2',
      'triage-t003': 'opt-1',
      'triage-t004': 'opt-1',
      'triage-t005': 'opt-1',
    };

    // Submit 5 TRAINEE correct answers
    for (const [caseId, optId] of Object.entries(traineeCorrect)) {
      await request(app).post('/api/attempts').send(payload(caseId, optId));
    }

    // 6th correct (JUNIOR) — streak bonus should be 100 (capped)
    const r6 = await request(app).post('/api/attempts').send({
      caseId: 'triage-j001',
      selectedOptionId: 'opt-2',
      timeSpent: 10,
      userId: 'streak-cap-user',
    });
    expect(r6.body.data.correct).toBe(true);
    // Streak bonus at 6+ consecutive = 100 (capped)
    expect(r6.body.data.breakdown.streakBonus).toBe(100);
    expect(r6.body.data.streak).toBe(6);
  });
});
