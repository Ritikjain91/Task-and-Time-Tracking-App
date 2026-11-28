import { createApp } from './app';
import { env } from './config/env';
import { runMigrations } from './db/migrate';
import { pool } from './db/pool';
import { seedDemoData } from './db/seed';

async function startServer() {
  try {
    const dbUrl = new URL(env.databaseUrl);
    console.log(
      `Connecting to PostgreSQL at ${dbUrl.hostname}:${dbUrl.port || '5432'}${dbUrl.pathname} (ssl=${env.dbSsl})`
    );
  } catch {
    console.log(`Connecting to PostgreSQL (ssl=${env.dbSsl})`);
  }

  await runMigrations();
  if (process.env.SEED_DEMO !== 'false') {
    await seedDemoData();
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`TaskPulse API running on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`${signal} received, shutting down gracefully...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch(async (err) => {
  console.error('Failed to start server:', err);
  await pool.end();
  process.exit(1);
});
