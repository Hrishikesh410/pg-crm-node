import cron from 'node-cron';
import { env, validateProductionConfig } from './config/env.js';
import { closePool } from './db/pool.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import { runHoldExpiryAndOverdueCheck } from './services/bookingService.js';
import { createApp } from './app.js';

async function main() {
  validateProductionConfig();
  await runMigrations();
  await seedDatabase();

  const app = createApp();

  // Daily 00:05 scheduled job matching Spring's @Scheduled(cron = "0 5 0 * * *")
  const expiryTask = cron.schedule('5 0 * * *', async () => {
    try {
      const result = await runHoldExpiryAndOverdueCheck();
      console.log('[Scheduler] Hold expiry & overdue check:', result);
    } catch (err) {
      console.error('[Scheduler] Hold expiry check failed:', err);
    }
  });

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`PG CRM Node.js server listening on http://0.0.0.0:${env.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);
    expiryTask.stop();
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Failed to start PG CRM server:', err);
  process.exit(1);
});
