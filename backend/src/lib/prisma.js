import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

/**
 * Shared Prisma client instance across backend services.
 */
export const prisma =
  globalForPrisma.__dataStrawPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__dataStrawPrisma = prisma;
}

/**
 * Verifies live PostgreSQL connectivity with one brief retry to tolerate Neon cold wake-ups.
 */
export async function checkDatabaseConnection() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await prisma.$queryRaw`SELECT 1`;
    return true;
  }
}
