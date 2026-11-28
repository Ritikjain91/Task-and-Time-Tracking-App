import bcrypt from 'bcryptjs';
import { runMigrations } from './migrate';
import { pool, withTransaction } from './pool';

export async function seedDemoData() {
  await runMigrations();

  const demoEmail = 'demo@taskpulse.app';
  const existing = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [
    demoEmail
  ]);

  if (existing.rowCount && existing.rowCount > 0) {
    console.log('Demo user already seeded:', demoEmail);
    return;
  }

  const passwordHash = await bcrypt.hash('DemoPass123!', 12);

  await withTransaction(async (client) => {
    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ['Alex Rivera', demoEmail, passwordHash]
    );
    const userId = userRes.rows[0].id;

    const now = new Date();
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000);
    const minsAgo = (m: number) => new Date(now.getTime() - m * 60 * 1000);
    const minsAhead = (m: number) => new Date(now.getTime() + m * 60 * 1000);

    const task1 = await client.query<{ id: string }>(
      `INSERT INTO tasks (user_id, raw_input, title, description, status, ai_generated, completed_at, created_at)
       VALUES ($1, $2, $3, $4, 'Completed', true, $5, $6)
       RETURNING id`,
      [
        userId,
        'follow up with designer',
        'Follow up with UI Designer',
        'Send a Slack message to confirm wireframe delivery status and responsive breakpoint notes.',
        hoursAgo(2),
        hoursAgo(5)
      ]
    );

    const task2 = await client.query<{ id: string }>(
      `INSERT INTO tasks (user_id, raw_input, title, description, status, ai_generated, reminder_at, created_at)
       VALUES ($1, $2, $3, $4, 'In Progress', true, $5, $6)
       RETURNING id`,
      [
        userId,
        'build auth middleware and task endpoints',
        'Implement Auth Middleware & Task APIs',
        'Finalize JWT cookie/header verification, ownership checks, and Zod request validation across task routes.',
        minsAhead(45),
        hoursAgo(4)
      ]
    );

    const task3 = await client.query<{ id: string }>(
      `INSERT INTO tasks (user_id, raw_input, title, description, status, ai_generated, reminder_at, created_at)
       VALUES ($1, $2, $3, $4, 'Pending', true, $5, $6)
       RETURNING id`,
      [
        userId,
        'prepare sprint review slides',
        'Prepare Sprint Review Presentation',
        'Summarize weekly velocity metrics, completed user flows, and live demo talking points.',
        minsAhead(120),
        hoursAgo(3)
      ]
    );

    const task4 = await client.query<{ id: string }>(
      `INSERT INTO tasks (user_id, raw_input, title, description, status, ai_generated, completed_at, created_at)
       VALUES ($1, $2, $3, $4, 'Completed', false, $5, $6)
       RETURNING id`,
      [
        userId,
        'postgres schema index tuning',
        'Optimize PostgreSQL Time Log Indexes',
        'Add partial unique index for active timers and composite user/date indexes for fast daily summaries.',
        hoursAgo(26),
        hoursAgo(30)
      ]
    );

    // Today's sessions
    await client.query(
      `INSERT INTO time_logs (user_id, task_id, start_time, end_time, duration_seconds, notes)
       VALUES
       ($1, $2, $3, $4, 2700, 'Reviewed mobile header spacing and typography tokens.'),
       ($1, $5, $6, $7, 4200, 'Implemented JWT validation and integration test fixtures.'),
       ($1, $5, $8, $9, 1800, 'Added ownership guards and PostgreSQL error mapping.')`,
      [
        userId,
        task1.rows[0].id,
        hoursAgo(4.5),
        hoursAgo(3.75),
        task2.rows[0].id,
        hoursAgo(3.5),
        hoursAgo(2.3333),
        minsAgo(90),
        minsAgo(60)
      ]
    );

    // Previous days' sessions for weekly chart richness
    await client.query(
      `INSERT INTO time_logs (user_id, task_id, start_time, end_time, duration_seconds, notes)
       VALUES
       ($1, $2, $3, $4, 5400, 'Schema design and partial unique constraint verification.'),
       ($1, $2, $5, $6, 3600, 'Query plan benchmarking for daily summary aggregation.'),
       ($1, $7, $8, $9, 4500, 'Initial wireframe feedback and component inventory.')`,
      [
        userId,
        task4.rows[0].id,
        hoursAgo(28),
        hoursAgo(26.5),
        hoursAgo(52),
        hoursAgo(51),
        task1.rows[0].id,
        hoursAgo(76),
        hoursAgo(74.75)
      ]
    );
  });

  console.log('Seeded demo user:', demoEmail, '/ DemoPass123!');
}

if (require.main === module) {
  seedDemoData()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}
