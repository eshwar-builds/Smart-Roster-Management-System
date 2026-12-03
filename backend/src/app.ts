import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';

export interface AppDependencies {
  frontendUrl: string;
  checkDatabase: () => Promise<boolean>;
}

/**
 * Creates the Express HTTP application with CORS, JSON parsing, health check,
 * and centralized error handling.
 */
export function createApp(deps: AppDependencies) {
  const app = express();

  app.use(
    cors({
      origin: deps.frontendUrl,
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await deps.checkDatabase();
      res.status(200).json({
        status: 'ok',
        service: 'smart-roster-backend',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Database connection check failed';
      res.status(503).json({
        status: 'degraded',
        service: 'smart-roster-backend',
        database: 'disconnected',
        error: message,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: 'Route not found',
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}
