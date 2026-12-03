import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

describe('Phase 2 backend setup & health checks', () => {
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
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const body = (await res.json()) as { status: string; database: string };

      expect(res.status).toBe(200);
      expect(body.status).toBe('ok');
      expect(body.database).toBe('connected');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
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
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      const body = (await res.json()) as {
        status: string;
        database: string;
        error: string;
      };

      expect(res.status).toBe(503);
      expect(body.status).toBe('degraded');
      expect(body.database).toBe('disconnected');
      expect(body.error).toContain('Connection refused');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
