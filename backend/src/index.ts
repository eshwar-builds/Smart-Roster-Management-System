import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { checkDatabaseConnection, prisma } from './lib/prisma.js';

const env = loadEnv(true);

const app = createApp({
  frontendUrl: env.FRONTEND_URL,
  checkDatabase: checkDatabaseConnection,
});

const server = app.listen(env.PORT, () => {
  console.log(`Smart Roster backend listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
