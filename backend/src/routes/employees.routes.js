import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  createEmployeeSchema,
  updateEmployeeSchema,
} from '../validators/management.schemas.js';
import {
  paramString,
  parseBody,
  parseOptionalBoolean,
} from './routeHelpers.js';

export function createEmployeesRouter(employeesService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const search =
        typeof req.query.search === 'string' ? req.query.search : undefined;
      const podId =
        typeof req.query.podId === 'string' && req.query.podId.length > 0
          ? req.query.podId
          : undefined;
      const role =
        req.query.role === 'AGENT' || req.query.role === 'POD_LEAD'
          ? req.query.role
          : undefined;
      const isActive = parseOptionalBoolean(req.query.isActive);

      const employees = await employeesService.list({
        search,
        podId,
        role,
        isActive,
      });
      res.status(200).json({ data: employees });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createEmployeeSchema, req.body);
      const created = await employeesService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateEmployeeSchema, req.body);
      const updated = await employeesService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await employeesService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
