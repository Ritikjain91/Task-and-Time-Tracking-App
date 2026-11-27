process.env.NODE_ENV = 'test';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { runMigrations } from '../src/db/migrate';
import { pool } from '../src/db/pool';

const app = createApp();

async function resetDatabase() {
  await pool.query('TRUNCATE TABLE time_logs, tasks, revoked_tokens, users RESTART IDENTITY CASCADE');
}

async function registerUser(name: string, email: string, password = 'Password123!') {
  const res = await request(app).post('/api/auth/signup').send({ name, email, password });
  expect(res.status).toBe(201);
  return {
    user: res.body.user,
    token: res.body.token as string
  };
}

describe('TaskPulse REST API', () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await pool.end();
  });

  describe('Health & Auth', () => {
    it('returns database health status', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.database).toBe('connected');
    });

    it('supports signup, login, me, duplicate check, and token revocation on logout', async () => {
      const signupRes = await request(app).post('/api/auth/signup').send({
        name: 'Alice Dev',
        email: 'Alice@Example.com',
        password: 'StrongPassword1!'
      });

      expect(signupRes.status).toBe(201);
      expect(signupRes.body.user.email).toBe('alice@example.com');
      expect(signupRes.body.token).toBeTypeOf('string');
      expect(signupRes.headers['set-cookie']).toBeDefined();

      // Duplicate signup
      const dupRes = await request(app).post('/api/auth/signup').send({
        name: 'Alice 2',
        email: 'alice@example.com',
        password: 'StrongPassword1!'
      });
      expect(dupRes.status).toBe(409);

      // Invalid login
      const badLogin = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'WrongPassword'
      });
      expect(badLogin.status).toBe(401);

      // Valid login
      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'StrongPassword1!'
      });
      expect(loginRes.status).toBe(200);
      const token = loginRes.body.token as string;

      // Protected /me
      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('alice@example.com');

      // Unauthenticated /me
      const unauthRes = await request(app).get('/api/auth/me');
      expect(unauthRes.status).toBe(401);

      // Logout revokes token
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`);
      expect(logoutRes.status).toBe(200);

      const postLogoutMe = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(postLogoutMe.status).toBe(401);
    });
  });

  describe('Task Management, AI Enhancement, and User Isolation', () => {
    it('enhances natural language input and supports full CRUD with strict user isolation', async () => {
      const alice = await registerUser('Alice', 'alice@test.dev');
      const bob = await registerUser('Bob', 'bob@test.dev');

      // AI / smart natural language enhancement
      const enhanceRes = await request(app)
        .post('/api/tasks/enhance')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ input: 'follow up with designer' });

      expect(enhanceRes.status).toBe(200);
      expect(enhanceRes.body.title).toBe('Follow up with UI Designer');
      expect(enhanceRes.body.description.length).toBeGreaterThan(10);

      // Auto-enhanced task creation from natural language
      const createRes = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ rawInput: 'follow up with designer', autoEnhance: true });

      expect(createRes.status).toBe(201);
      const taskId = createRes.body.task.id as string;
      expect(createRes.body.task.title).toBe('Follow up with UI Designer');
      expect(createRes.body.task.status).toBe('Pending');
      expect(createRes.body.task.aiGenerated).toBe(true);

      // Bob cannot see Alice's task in list or access by ID
      const bobList = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${bob.token}`);
      expect(bobList.status).toBe(200);
      expect(bobList.body.tasks).toHaveLength(0);

      const bobGet = await request(app)
        .get(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${bob.token}`);
      expect(bobGet.status).toBe(403);

      const bobPatch = await request(app)
        .patch(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ title: 'Hacked' });
      expect(bobPatch.status).toBe(403);

      const bobDelete = await request(app)
        .delete(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${bob.token}`);
      expect(bobDelete.status).toBe(403);

      // Alice updates task status to Completed -> completedAt set
      const completeRes = await request(app)
        .patch(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ status: 'Completed', title: 'Follow up with Senior UI Designer' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.task.status).toBe('Completed');
      expect(completeRes.body.task.completedAt).not.toBeNull();

      // Re-opening clears completedAt
      const reopenRes = await request(app)
        .patch(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ status: 'In Progress' });
      expect(reopenRes.status).toBe(200);
      expect(reopenRes.body.task.completedAt).toBeNull();

      // Validation errors
      const badUuidRes = await request(app)
        .get('/api/tasks/not-a-uuid')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(badUuidRes.status).toBe(400);

      // Delete task
      const delRes = await request(app)
        .delete(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(delRes.status).toBe(200);

      const getAfterDelete = await request(app)
        .get(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(getAfterDelete.status).toBe(404);
    });
  });

  describe('Real-Time Time Tracking & Daily/Weekly Summary', () => {
    it('tracks live sessions, switches cleanly across tasks, supports manual logs, and computes summaries', async () => {
      const alice = await registerUser('Alice', 'alice-time@test.dev');
      const bob = await registerUser('Bob', 'bob-time@test.dev');

      const t1 = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ title: 'API Architecture', description: 'Design REST endpoints' });
      const t2 = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ title: 'Frontend UI', description: 'Build dashboard' });
      const t3 = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ title: 'Write Docs', description: 'Update README', status: 'Completed' });

      const task1Id = t1.body.task.id as string;
      const task2Id = t2.body.task.id as string;
      expect(t3.status).toBe(201);

      // Bob cannot start timer on Alice's task
      const bobStart = await request(app)
        .post('/api/time-logs/start')
        .set('Authorization', `Bearer ${bob.token}`)
        .send({ taskId: task1Id });
      expect(bobStart.status).toBe(403);

      // Start timer on task 1
      const start1 = await request(app)
        .post('/api/time-logs/start')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ taskId: task1Id, notes: 'Deep work' });
      expect(start1.status).toBe(201);
      expect(start1.body.timeLog.isActive).toBe(true);
      expect(start1.body.stoppedTimeLog).toBeNull();

      // Task 1 status automatically promoted from Pending -> In Progress
      const task1AfterStart = await request(app)
        .get(`/api/tasks/${task1Id}`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(task1AfterStart.body.task.status).toBe('In Progress');

      // Starting same task again returns 409
      const dupStart = await request(app)
        .post('/api/time-logs/start')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ taskId: task1Id });
      expect(dupStart.status).toBe(409);

      // Starting task 2 stops task 1 and starts task 2 atomically
      const start2 = await request(app)
        .post('/api/time-logs/start')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ taskId: task2Id });
      expect(start2.status).toBe(201);
      expect(start2.body.stoppedTimeLog).not.toBeNull();
      expect(start2.body.stoppedTimeLog.taskId).toBe(task1Id);
      expect(start2.body.timeLog.taskId).toBe(task2Id);

      // Active timer check
      const activeRes = await request(app)
        .get('/api/time-logs/active')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(activeRes.status).toBe(200);
      expect(activeRes.body.activeTimeLog.taskId).toBe(task2Id);

      // Stop active timer
      const stopRes = await request(app)
        .post('/api/time-logs/stop')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ notes: 'Finished UI layout' });
      expect(stopRes.status).toBe(200);
      expect(stopRes.body.timeLog.isActive).toBe(false);
      expect(stopRes.body.timeLog.notes).toBe('Finished UI layout');

      // Manual time log (45 mins today)
      const now = Date.now();
      const manualStart = new Date(now - 45 * 60 * 1000).toISOString();
      const manualEnd = new Date(now - 10 * 60 * 1000).toISOString();
      const manualRes = await request(app)
        .post('/api/time-logs')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({
          taskId: task1Id,
          startTime: manualStart,
          endTime: manualEnd,
          notes: 'Earlier design session'
        });
      expect(manualRes.status).toBe(201);
      expect(manualRes.body.timeLog.durationSeconds).toBe(2100);
      const manualLogId = manualRes.body.timeLog.id as string;

      // Update manual log notes
      const patchLogRes = await request(app)
        .patch(`/api/time-logs/${manualLogId}`)
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ notes: 'Updated earlier session' });
      expect(patchLogRes.status).toBe(200);
      expect(patchLogRes.body.timeLog.notes).toBe('Updated earlier session');

      // List all logs + task summary
      const logsRes = await request(app)
        .get('/api/time-logs')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(logsRes.status).toBe(200);
      expect(logsRes.body.timeLogs.length).toBe(3);
      expect(logsRes.body.summary.totalTrackedSeconds).toBeGreaterThanOrEqual(2100);

      // Daily summary
      const dailyRes = await request(app)
        .get('/api/summary/daily?tz=Asia/Kolkata')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(dailyRes.status).toBe(200);
      expect(dailyRes.body.stats.totalTrackedSeconds).toBeGreaterThanOrEqual(2100);
      expect(dailyRes.body.stats.tasksWorkedOnCount).toBe(2);
      expect(dailyRes.body.completedTasks).toHaveLength(1);
      expect(dailyRes.body.inProgressTasks).toHaveLength(2);

      // Weekly summary
      const weeklyRes = await request(app)
        .get('/api/summary/weekly?tz=Asia/Kolkata')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(weeklyRes.status).toBe(200);
      expect(weeklyRes.body.days).toHaveLength(7);
      expect(weeklyRes.body.totalWeekSeconds).toBeGreaterThanOrEqual(2100);

      // Invalid timezone rejected
      const badTzRes = await request(app)
        .get('/api/summary/daily?tz=Mars/Olympus')
        .set('Authorization', `Bearer ${alice.token}`);
      expect(badTzRes.status).toBe(400);

      // Delete manual time log
      const delLogRes = await request(app)
        .delete(`/api/time-logs/${manualLogId}`)
        .set('Authorization', `Bearer ${alice.token}`);
      expect(delLogRes.status).toBe(200);
    });
  });
});
