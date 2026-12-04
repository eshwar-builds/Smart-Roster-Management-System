import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  createPodSchema,
  updatePodSchema,
} from '../validators/management.schemas.js';
import { paramString, parseBody } from './routeHelpers.js';

export function createPodsRouter(podsService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const pods = await podsService.list();
      res.status(200).json({ data: pods });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createPodSchema, req.body);
      const created = await podsService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updatePodSchema, req.body);
      const updated = await podsService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await podsService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
