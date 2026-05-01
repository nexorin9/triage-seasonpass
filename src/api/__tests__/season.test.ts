import request from 'supertest';
import app from '../../index';
import { userSessions, currentSeason, resetAttemptsStore } from '../attempts';
import { createInitialProgress } from '../../engine/season';

const testUserId = 'test-user-season';
const testUserId2 = 'test-user-season-2';

/** 注册一个测试用户（默认用 testUserId） */
function registerTestUser(userId = testUserId, xp = 0): void {
  const progress = createInitialProgress({
    userId,
    userName: userId,
    role: 'NURSE' as any,
  });
  progress.totalXp = xp;
  if (xp > 0) {
    progress.totalAttempts = Math.ceil(xp / 150);
    progress.correctAttempts = Math.ceil(progress.totalAttempts * 0.7);
  }
  userSessions.set(userId, progress);
}

beforeEach(() => {
  resetAttemptsStore();
});

describe('GET /api/season/:userId', () => {
  it('returns 404 for non-existent user', async () => {
    const res = await request(app).get('/api/season/ghost-user');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('ghost-user');
  });

  it('returns season progress for registered user with zero XP', async () => {
    registerTestUser();
    const res = await request(app).get(`/api/season/${testUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      seasonId: currentSeason.id,
      seasonName: currentSeason.name,
      totalXp: 0,
      totalXpRequired: expect.any(Number),
      progressPercent: 0,
      currentSeasonLevel: 1,
      totalLevels: 20,
    });
    expect(res.body.data.unlockedLevels).toEqual([1]);   // level 1 always unlocked
    expect(res.body.data.completedLevels).toEqual([]);
  });

  it('returns correct progress for user with XP', async () => {
    registerTestUser(testUserId, 2500); // enough XP to unlock several levels
    const res = await request(app).get(`/api/season/${testUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totalXp).toBe(2500);
    expect(res.body.data.progressPercent).toBeGreaterThan(0);
    expect(res.body.data.unlockedLevels.length).toBeGreaterThan(1);
    expect(res.body.data.currentSeasonLevel).toBeGreaterThan(1);
  });

  it('returns 100% progress for max XP user', async () => {
    registerTestUser(testUserId, 10500); // TOTAL_XP_REQUIRED
    const res = await request(app).get(`/api/season/${testUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.progressPercent).toBe(100);
    expect(res.body.data.currentSeasonLevel).toBe(20);
    expect(res.body.data.lockedLevels).toEqual([]);
  });
});

describe('GET /api/season/progress-bar/:userId', () => {
  it('returns 404 for non-existent user', async () => {
    const res = await request(app).get('/api/season/progress-bar/nobody');
    expect(res.status).toBe(404);
  });

  it('returns progress bar data for existing user', async () => {
    registerTestUser(testUserId, 3000);
    const res = await request(app).get(`/api/season/progress-bar/${testUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      totalXp: 3000,
      totalXpRequired: 10500,
      progressPercent: expect.any(Number),
      currentLevel: expect.any(Number),
      totalLevels: 20,
      completedLevels: expect.any(Number),
      remainingLevels: expect.any(Number),
      estimatedRemainingCases: expect.any(Number),
      estimatedTimeMinutes: expect.any(Number),
    });
    // completed + remaining + current in-progress(1) should roughly match total
    expect(res.body.data.totalLevels).toBe(
      res.body.data.completedLevels + res.body.data.remainingLevels + 1
    );
  });

  it('returns zero remaining for max XP user', async () => {
    registerTestUser(testUserId, 10500);
    const res = await request(app).get(`/api/season/progress-bar/${testUserId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.remainingLevels).toBe(0);
    expect(res.body.data.estimatedRemainingCases).toBe(0);
    expect(res.body.data.progressPercent).toBe(100);
  });
});

describe('GET /api/season/leaderboard', () => {
  it('returns empty leaderboard when no users exist', async () => {
    const res = await request(app).get('/api/season/leaderboard');
    expect(res.status).toBe(200);
    expect(res.body.data.totalParticipants).toBe(0);
    expect(res.body.data.leaderboard).toEqual([]);
  });

  it('returns ranked leaderboard sorted by XP descending', async () => {
    registerTestUser('user-low', 500);
    registerTestUser('user-high', 5000);
    registerTestUser('user-mid', 2000);

    const res = await request(app).get('/api/season/leaderboard');
    expect(res.status).toBe(200);
    expect(res.body.data.totalParticipants).toBe(3);
    expect(res.body.data.leaderboard).toHaveLength(3);
    // Should be sorted high -> low
    expect(res.body.data.leaderboard[0].totalXp).toBe(5000);
    expect(res.body.data.leaderboard[1].totalXp).toBe(2000);
    expect(res.body.data.leaderboard[2].totalXp).toBe(500);
    // Rank numbers
    expect(res.body.data.leaderboard[0].rank).toBe(1);
    expect(res.body.data.leaderboard[1].rank).toBe(2);
    expect(res.body.data.leaderboard[2].rank).toBe(3);
  });

  it('caps leaderboard at 20 entries', async () => {
    for (let i = 0; i < 25; i++) {
      registerTestUser(`bulk-user-${i}`, i * 100);
    }
    const res = await request(app).get('/api/season/leaderboard');
    expect(res.body.data.leaderboard).toHaveLength(20);
    expect(res.body.data.totalParticipants).toBe(25);
  });

  it('includes correctRate and highestStreak', async () => {
    registerTestUser(testUserId, 1000);
    const user = userSessions.get(testUserId);
    if (user) {
      user.highestStreak = 5;
    }
    const res = await request(app).get('/api/season/leaderboard');
    expect(res.body.data.leaderboard[0]).toMatchObject({
      rank: 1,
      totalXp: 1000,
      highestStreak: 5,
      correctRate: expect.any(Number),
    });
  });
});

describe('POST /api/season/reset', () => {
  it('returns 403 without admin auth', async () => {
    const res = await request(app).post('/api/season/reset');
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('resets season with admin=true query', async () => {
    // Set up users with progress
    registerTestUser(testUserId, 5000);
    registerTestUser(testUserId2, 3000);
    expect(userSessions.size).toBe(2);
    expect(userSessions.get(testUserId)!.totalXp).toBe(5000);

    const res = await request(app)
      .post('/api/season/reset')
      .query({ admin: 'true' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Verify all users reset
    expect(userSessions.get(testUserId)!.totalXp).toBe(0);
    expect(userSessions.get(testUserId2)!.totalXp).toBe(0);
    expect(userSessions.get(testUserId)!.currentLevel).toBe(1);
    expect(userSessions.get(testUserId)!.totalAttempts).toBe(0);
  });

  it('resets with x-admin-key header', async () => {
    process.env.ADMIN_KEY = 'test-admin-key';
    registerTestUser(testUserId, 2000);

    const res = await request(app)
      .post('/api/season/reset')
      .set('x-admin-key', 'test-admin-key');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(userSessions.get(testUserId)!.totalXp).toBe(0);

    delete process.env.ADMIN_KEY;
  });
});
