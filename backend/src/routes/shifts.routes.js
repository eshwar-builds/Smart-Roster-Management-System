import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  createShiftSchema,
  updateShiftSchema,
} from '../validators/management.schemas.js';
import { paramString, parseBody } from './routeHelpers.js';

export function createShiftsRouter(shiftsService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const shifts = await shiftsService.list();
      res.status(200).json({ data: shifts });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createShiftSchema, req.body);
      const created = await shiftsService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateShiftSchema, req.body);
      const updated = await shiftsService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await shiftsService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
