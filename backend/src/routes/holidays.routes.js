import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  createHolidaySchema,
  updateHolidaySchema,
} from '../validators/management.schemas.js';
import { paramString, parseBody } from './routeHelpers.js';

export function createHolidaysRouter(holidaysService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const brandId =
        typeof req.query.brandId === 'string' && req.query.brandId.length > 0
          ? req.query.brandId
          : undefined;
      const year =
        typeof req.query.year === 'string' && req.query.year.length > 0
          ? req.query.year
          : undefined;
      const holidays = await holidaysService.list({ brandId, year });
      res.status(200).json({ data: holidays });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createHolidaySchema, req.body);
      const created = await holidaysService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateHolidaySchema, req.body);
      const updated = await holidaysService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await holidaysService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
