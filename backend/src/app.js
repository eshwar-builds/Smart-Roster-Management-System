import cors from 'cors';
import express from 'express';
import { ZodError } from 'zod';
import { parseAllowedOrigins } from './config/env.js';
import { createAssignmentsRouter } from './routes/assignments.routes.js';
import { createBrandsRouter } from './routes/brands.routes.js';
import { createEmployeesRouter } from './routes/employees.routes.js';
import { createHolidaysRouter } from './routes/holidays.routes.js';
import { createLeavesRouter } from './routes/leaves.routes.js';
import { createPodsRouter } from './routes/pods.routes.js';
import { createProcessesRouter } from './routes/processes.routes.js';
import { createRostersRouter } from './routes/rosters.routes.js';
import { createShiftsRouter } from './routes/shifts.routes.js';
import { AppError, mapPrismaError } from './utils/errors.js';

/**
 * Creates the Express HTTP application with CORS, JSON parsing, health check,
 * management endpoints, and centralized error handling.
 */
export function createApp(deps) {
  const app = express();
  const allowedOrigins = parseAllowedOrigins(deps.frontendUrl);

  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin) {
          callback(null, true);
          return;
        }
        const normalized = requestOrigin.trim().replace(/\/+$/, '');
        callback(null, allowedOrigins.includes(normalized));
      },
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'smart-roster-backend',
      health: '/api/health',
    });
  });

  app.get('/api/health', async (_req, res) => {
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

  if (deps.services) {
    app.use('/api/pods', createPodsRouter(deps.services.pods));
    app.use('/api/employees', createEmployeesRouter(deps.services.employees));
    app.use('/api/shifts', createShiftsRouter(deps.services.shifts));
    app.use('/api/processes', createProcessesRouter(deps.services.processes));
    app.use('/api/brands', createBrandsRouter(deps.services.brands));
    app.use(
      '/api/assignments',
      createAssignmentsRouter(deps.services.assignments),
    );
    if (deps.services.holidays) {
      app.use('/api/holidays', createHolidaysRouter(deps.services.holidays));
    }
    if (deps.services.leaves) {
      app.use('/api/leaves', createLeavesRouter(deps.services.leaves));
    }
    if (deps.services.rosters) {
      app.use('/api/rosters', createRostersRouter(deps.services.rosters));
    }
  }

  app.use((_req, res) => {
    res.status(404).json({
      error: 'Route not found',
    });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: err.issues[0]?.message ?? 'Validation failed',
        details: err.issues,
      });
      return;
    }

    const mappedPrisma = mapPrismaError(err);
    if (mappedPrisma) {
      res.status(mappedPrisma.statusCode).json({ error: mappedPrisma.message });
      return;
    }

    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}
