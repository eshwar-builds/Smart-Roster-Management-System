import { Router } from 'express';
import { asyncHandler } from '../utils/errors.js';
import {
  changeImpactSchema,
  coverOptionsQuerySchema,
  editRosterEntrySchema,
  generateRosterSchema,
  rosterViewsQuerySchema,
} from '../validators/roster.schemas.js';
import { paramString, parseBody } from './routeHelpers.js';

export function createRostersRouter(rostersService) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const runs = await rostersService.list();
      res.status(200).json({ data: runs });
    }),
  );

  router.post(
    '/generate',
    asyncHandler(async (req, res) => {
      const body = parseBody(generateRosterSchema, req.body);
      const roster = await rostersService.generate(body);
      res.status(201).json({ data: roster });
    }),
  );

  router.get(
    '/:id/views',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const query = parseBody(rosterViewsQuerySchema, req.query ?? {});
      const views = await rostersService.getViews(id, query.level ?? null);
      res.status(200).json({ data: views });
    }),
  );

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const roster = await rostersService.getById(id);
      res.status(200).json({ data: roster });
    }),
  );

  router.post(
    '/:id/validate',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const roster = await rostersService.validateRun(id);
      res.status(200).json({ data: roster });
    }),
  );

  router.post(
    '/:id/preview-edit',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(editRosterEntrySchema, req.body);
      const preview = await rostersService.previewEdit(id, body);
      res.status(200).json({ data: preview });
    }),
  );

  router.patch(
    '/:id/entries',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(editRosterEntrySchema, req.body);
      const result = await rostersService.updateEntry(id, body);
      res.status(200).json({ data: result });
    }),
  );

  router.post(
    '/:id/change-impact',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(changeImpactSchema, req.body);
      const report = await rostersService.previewChangeImpact(id, body);
      res.status(200).json({ data: report });
    }),
  );

  router.post(
    '/:id/apply-change',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const body = parseBody(changeImpactSchema, req.body);
      const result = await rostersService.applyChangeImpact(id, body);
      res.status(200).json({ data: result });
    }),
  );

  router.get(
    '/:id/cover-options',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const query = parseBody(coverOptionsQuerySchema, req.query ?? {});
      const options = await rostersService.getCoverOptions(id, query);
      res.status(200).json({ data: options });
    }),
  );

  router.post(
    '/:id/publish',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      const roster = await rostersService.publishRun(id);
      res.status(200).json({ data: roster });
    }),
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = paramString(req.params.id);
      await rostersService.remove(id);
      res.status(204).send();
    }),
  );

  return router;
}
