'use strict';

const app = require('./src/app');
const config = require('./src/config/env');
const db = require('./src/config/db');

async function start() {
  try {
    await db.ping();
    console.log('[db] connected to PostgreSQL');
  } catch (err) {
    console.error('[db] could not reach PostgreSQL:', err.message);
    console.error('     Check DATABASE_URL in your .env file (or the environment variables on Render).');
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port} (${config.nodeEnv})`);
    console.log(
      `[storage] item images -> ${
        config.supabase.enabled ? `Supabase Storage bucket "${config.supabase.bucket}"` : 'local public/uploads (Supabase not configured)'
      }`
    );
  });

  const shutdown = (signal) => {
    console.log(`\n[server] ${signal} received, shutting down`);
    server.close(async () => {
      await db.close().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[fatal] unhandled rejection:', reason);
});

start();
