import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  createLeaveSchema,
  updateLeaveSchema,
} from '../validators/management.schemas.js';
import { paramString, parseBody } from './routeHelpers.js';

export function createLeavesRouter(leavesService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const employeeId =
        typeof req.query.employeeId === 'string' &&
        req.query.employeeId.length > 0
          ? req.query.employeeId
          : undefined;
      const type =
        req.query.type === 'PLANNED_LEAVE' ||
        req.query.type === 'APPROVED_COMP_OFF' ||
        req.query.type === 'UNAVAILABLE'
          ? req.query.type
          : undefined;
      const status =
        req.query.status === 'APPROVED' ||
        req.query.status === 'PENDING' ||
        req.query.status === 'CANCELLED' ||
        req.query.status === 'REJECTED'
          ? req.query.status
          : undefined;

      const leaves = await leavesService.list({ employeeId, type, status });
      res.status(200).json({ data: leaves });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createLeaveSchema, req.body);
      const created = await leavesService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateLeaveSchema, req.body);
      const updated = await leavesService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await leavesService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
