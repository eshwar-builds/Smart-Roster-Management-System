import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  bulkBrandAssignmentSchema,
  createAssignmentSchema,
  updateAssignmentSchema,
} from '../validators/management.schemas.js';
import {
  paramString,
  parseBody,
  parseOptionalBoolean,
} from './routeHelpers.js';

export function createAssignmentsRouter(assignmentsService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const employeeId =
        typeof req.query.employeeId === 'string' &&
        req.query.employeeId.length > 0
          ? req.query.employeeId
          : undefined;
      const brandId =
        typeof req.query.brandId === 'string' && req.query.brandId.length > 0
          ? req.query.brandId
          : undefined;
      const brandProcessId =
        typeof req.query.brandProcessId === 'string' &&
        req.query.brandProcessId.length > 0
          ? req.query.brandProcessId
          : undefined;
      const isActive = parseOptionalBoolean(req.query.isActive);

      const assignments = await assignmentsService.list({
        employeeId,
        brandId,
        brandProcessId,
        isActive,
      });
      res.status(200).json({ data: assignments });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createAssignmentSchema, req.body);
      const created = await assignmentsService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.post(
    '/bulk-brand',
    asyncHandler(async (req, res) => {
      const body = parseBody(bulkBrandAssignmentSchema, req.body);
      const result = await assignmentsService.bulkAssignBrand(body);
      res.status(201).json({ data: result });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateAssignmentSchema, req.body);
      const updated = await assignmentsService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await assignmentsService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
