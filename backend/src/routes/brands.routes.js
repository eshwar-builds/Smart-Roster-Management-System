import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  brandProcessInputSchema,
  createBrandSchema,
  createStaffingOverrideSchema,
  updateBrandProcessInputSchema,
  updateBrandSchema,
} from '../validators/management.schemas.js';
import {
  paramString,
  parseBody,
  parseOptionalBoolean,
} from './routeHelpers.js';

export function createBrandsRouter(brandsService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const search =
        typeof req.query.search === 'string' ? req.query.search : undefined;
      const isActive = parseOptionalBoolean(req.query.isActive);
      const brands = await brandsService.list({ search, isActive });
      res.status(200).json({ data: brands });
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parseBody(createBrandSchema, req.body);
      const created = await brandsService.create(body);
      res.status(201).json({ data: created });
    }),
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(updateBrandSchema, req.body);
      const updated = await brandsService.update(id, body);
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await brandsService.remove(id);
      res.status(204).send();
    }),
  );

  router.post(
    '/:brandId/processes',
    asyncHandler(async (req, res) => {
      const brandId = paramString(req.params.brandId);
      const body = parseBody(brandProcessInputSchema, req.body);
      const updated = await brandsService.addProcess(brandId, body);
      res.status(201).json({ data: updated });
    }),
  );

  router.patch(
    '/:brandId/processes/:brandProcessId',
    asyncHandler(async (req, res) => {
      const brandId = paramString(req.params.brandId);
      const brandProcessId = paramString(req.params.brandProcessId);
      const body = parseBody(updateBrandProcessInputSchema, req.body);
      const updated = await brandsService.updateProcess(
        brandId,
        brandProcessId,
        body,
      );
      res.status(200).json({ data: updated });
    }),
  );

  router.delete(
    '/:brandId/processes/:brandProcessId',
    asyncHandler(async (req, res) => {
      const brandId = paramString(req.params.brandId);
      const brandProcessId = paramString(req.params.brandProcessId);
      const updated = await brandsService.removeProcess(brandId, brandProcessId);
      res.status(200).json({ data: updated });
    }),
  );

  router.post(
    '/:brandId/processes/:brandProcessId/overrides',
    asyncHandler(async (req, res) => {
      const brandId = paramString(req.params.brandId);
      const brandProcessId = paramString(req.params.brandProcessId);
      const body = parseBody(createStaffingOverrideSchema, req.body);
      const updated = await brandsService.addStaffingOverride(
        brandId,
        brandProcessId,
        body,
      );
      res.status(201).json({ data: updated });
    }),
  );

  router.delete(
    '/:brandId/processes/:brandProcessId/overrides/:overrideId',
    asyncHandler(async (req, res) => {
      const brandId = paramString(req.params.brandId);
      const brandProcessId = paramString(req.params.brandProcessId);
      const overrideId = paramString(req.params.overrideId);
      const updated = await brandsService.removeStaffingOverride(
        brandId,
        brandProcessId,
        overrideId,
      );
      res.status(200).json({ data: updated });
    }),
  );

  router.get(
    '/:brandId/processes/:brandProcessId/calendar-preview',
    asyncHandler(async (req, res) => {
      const brandId = paramString(req.params.brandId);
      const brandProcessId = paramString(req.params.brandProcessId);
      const date =
        typeof req.query.date === 'string' && req.query.date.length > 0
          ? req.query.date
          : new Date().toISOString().slice(0, 10);
      const preview = await brandsService.previewCalendarDay(
        brandId,
        brandProcessId,
        date,
      );
      res.status(200).json({ data: preview });
    }),
  );

  return router;
}
