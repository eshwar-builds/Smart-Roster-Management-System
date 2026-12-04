import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  createProcessSchema,
  updateProcessSchema,
} from '../validators/management.schemas.js';
import { paramString, parseBody } from './routeHelpers.js';

export function createProcessesRouter(processesService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const processes = await processesService.list();
      res.status(200).json({ data: processes });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createProcessSchema, req.body);
      const created = await processesService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateProcessSchema, req.body);
      const updated = await processesService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await processesService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
