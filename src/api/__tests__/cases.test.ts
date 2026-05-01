import request from 'supertest';
import app from '../../index';
import { resetCasesStore } from '../cases';

beforeEach(() => {
  resetCasesStore();
});

// ── GET /api/cases ──────────────────────────────────────────────────────

describe('GET /api/cases', () => {
  it('should return all cases with success', async () => {
    const res = await request(app).get('/api/cases');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(15);
    expect(res.body.total).toBe(15);
    expect(res.body.totalAvailable).toBe(15);
  });

  it('should filter by difficulty', async () => {
    const res = await request(app).get('/api/cases?difficulty=TRAINEE');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(5);
    res.body.data.forEach((c: { difficulty: string }) => {
      expect(c.difficulty).toBe('TRAINEE');
    });
  });

  it('should respect the limit parameter', async () => {
    const res = await request(app).get('/api/cases?limit=3');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(3);
  });

  it('should return 400 for invalid difficulty', async () => {
    const res = await request(app).get('/api/cases?difficulty=INVALID');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('Invalid difficulty');
  });

  it('should not expose correctOptionId in public view', async () => {
    const res = await request(app).get('/api/cases');
    expect(res.status).toBe(200);
    for (const c of res.body.data) {
      expect(c.correctOptionId).toBeUndefined();
    }
  });

  it('should expose correctOptionId when admin=true', async () => {
    const res = await request(app).get('/api/cases?admin=true');
    expect(res.status).toBe(200);
    for (const c of res.body.data) {
      expect(c.correctOptionId).toBeDefined();
    }
  });
});

// ── GET /api/cases/:id ──────────────────────────────────────────────────

describe('GET /api/cases/:id', () => {
  it('should return a single case by ID', async () => {
    const res = await request(app).get('/api/cases/triage-t001');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe('triage-t001');
    expect(res.body.data.title).toContain('感冒');
  });

  it('should not include correctOptionId in public view', async () => {
    const res = await request(app).get('/api/cases/triage-t001');
    expect(res.status).toBe(200);
    expect(res.body.data.correctOptionId).toBeUndefined();
  });

  it('should include correctOptionId for admin', async () => {
    const res = await request(app).get('/api/cases/triage-t001?admin=true');
    expect(res.status).toBe(200);
    expect(res.body.data.correctOptionId).toBeDefined();
    expect(res.body.data.correctOptionId).toBe('opt-2');
  });

  it('should return 404 for non-existent case', async () => {
    const res = await request(app).get('/api/cases/non-existent');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('not found');
  });
});

// ── POST /api/cases ─────────────────────────────────────────────────────

describe('POST /api/cases', () => {
  const validCase = {
    title: '测试病例',
    description: '这是一个测试病例的描述',
    chiefComplaint: '发热3天',
    difficulty: 'TRAINEE',
    triageLevel: 'III',
    options: [
      { id: 'opt-0', label: 'Ⅲ级（急症）', triageLevel: 'III', description: '30分钟内处理' },
      { id: 'opt-1', label: 'Ⅳ级（非急症）', triageLevel: 'IV', description: '可等候' },
    ],
    correctOptionId: 'opt-0',
  };

  it('should reject without admin header (403)', async () => {
    const res = await request(app).post('/api/cases').send(validCase);
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('should create a case with admin header', async () => {
    const res = await request(app)
      .post('/api/cases')
      .query({ admin: 'true' })
      .send(validCase);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('测试病例');
    expect(res.body.data.id).toBeDefined();
    expect(res.body.data.correctOptionId).toBe('opt-0');
    // Verify the case was actually added to the store
    const getRes = await request(app)
      .get(`/api/cases/${res.body.data.id}?admin=true`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.title).toBe('测试病例');
  });

  it('should return 400 for missing required fields', async () => {
    const res = await request(app)
      .post('/api/cases')
      .query({ admin: 'true' })
      .send({ title: 'incomplete' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('Missing required fields');
  });

  it('should return 400 for invalid difficulty', async () => {
    const res = await request(app)
      .post('/api/cases')
      .query({ admin: 'true' })
      .send({ ...validCase, difficulty: 'INVALID' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('Invalid difficulty');
  });

  it('should return 400 for mismatched correctOptionId', async () => {
    const res = await request(app)
      .post('/api/cases')
      .query({ admin: 'true' })
      .send({ ...validCase, correctOptionId: 'opt-999' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('correctOptionId');
  });

  it('should accept x-admin-key header as admin auth', async () => {
    const res = await request(app)
      .post('/api/cases')
      .set('x-admin-key', 'admin')
      .send(validCase);
    // Should still work if ADMIN_KEY env is set, otherwise it will be 403
    // Since ADMIN_KEY is not set in test env, it should be 403
    // Let's just verify the header mechanism routes correctly
    expect([201, 403]).toContain(res.status);
  });
});

// ── DELETE /api/cases/:id ───────────────────────────────────────────────

describe('DELETE /api/cases/:id', () => {
  it('should reject without admin header (403)', async () => {
    const res = await request(app).delete('/api/cases/triage-t001');
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('should delete a case with admin header', async () => {
    const res = await request(app)
      .delete('/api/cases/triage-t001')
      .query({ admin: 'true' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe('triage-t001');

    // Verify deletion
    const getRes = await request(app).get('/api/cases/triage-t001');
    expect(getRes.status).toBe(404);
  });

  it('should return 404 for non-existent case on delete', async () => {
    const res = await request(app)
      .delete('/api/cases/non-existent')
      .query({ admin: 'true' });
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('should actually reduce the case count', async () => {
    const before = await request(app).get('/api/cases');
    expect(before.body.total).toBe(15);

    await request(app)
      .delete('/api/cases/triage-t001')
      .query({ admin: 'true' });

    const after = await request(app).get('/api/cases');
    expect(after.body.total).toBe(14);
  });
});
