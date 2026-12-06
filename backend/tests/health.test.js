import { Prisma } from '@prisma/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv, parseAllowedOrigins } from '../src/config/env.js';
import { mapPrismaError } from '../src/utils/errors.js';

describe('Backend config, health checks, and Prisma error mapping', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('validates env configuration explicitly when DATABASE_URL is missing', () => {
    delete process.env.DATABASE_URL;
    expect(() => loadEnv(true)).toThrow(/Missing DATABASE_URL/);

    const nonDbEnv = loadEnv(false);
    expect(nonDbEnv.PORT).toBe(4000);
    expect(nonDbEnv.FRONTEND_URL).toBe('http://localhost:5173');
  });

  it('returns 200 OK on GET /api/health when database check succeeds', async () => {
    const app = createApp({
      frontendUrl: 'http://localhost:5173',
      checkDatabase: async () => true,
    });

    const server = app.listen(0);
    try {
      const { port } = server.address();
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body.status).toBe('ok');
      expect(body.database).toBe('connected');
    } finally {
      await new Promise((resolve) => server.close(() => resolve()));
    }
  });

  it('returns 503 degraded on GET /api/health when database check fails', async () => {
    const app = createApp({
      frontendUrl: 'http://localhost:5173',
      checkDatabase: async () => {
        throw new Error('Connection refused');
      },
    });

    const server = app.listen(0);
    try {
      const { port } = server.address();
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const body = await res.json();

      expect(res.status).toBe(503);
      expect(body.status).toBe('degraded');
      expect(body.database).toBe('disconnected');
      expect(body.error).toContain('Connection refused');
    } finally {
      await new Promise((resolve) => server.close(() => resolve()));
    }
  });

  it('maps Prisma initialization errors to a sanitized 503 AppError', () => {
    const err = new Prisma.PrismaClientInitializationError(
      "Can't reach database server at secret-host:5432",
      '6.19.3',
    );
    const mapped = mapPrismaError(err);
    expect(mapped?.statusCode).toBe(503);
    expect(mapped?.message).toContain('waking up or temporarily unreachable');
    expect(mapped?.message).not.toContain('secret-host');
  });

  it('normalizes trailing slashes and supports comma-separated FRONTEND_URL CORS origins', async () => {
    process.env.FRONTEND_URL = 'https://smart-roster.vercel.app/, http://localhost:5173/';
    const env = loadEnv(false);
    expect(parseAllowedOrigins(env.FRONTEND_URL)).toEqual([
      'https://smart-roster.vercel.app',
      'http://localhost:5173',
    ]);

    const app = createApp({
      frontendUrl: env.FRONTEND_URL,
      checkDatabase: async () => true,
    });
    const server = app.listen(0);
    try {
      const { port } = server.address();
      const rootRes = await fetch(`http://127.0.0.1:${port}/`);
      expect(rootRes.status).toBe(200);

      const corsRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
        headers: { Origin: 'https://smart-roster.vercel.app' },
      });
      expect(corsRes.headers.get('access-control-allow-origin')).toBe(
        'https://smart-roster.vercel.app',
      );
    } finally {
      await new Promise((resolve) => server.close(() => resolve()));
    }
  });
});
