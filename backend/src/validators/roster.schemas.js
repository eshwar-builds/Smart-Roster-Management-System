import { z } from 'zod';
import { ROSTER_VIEW_LEVELS } from '../engine/constants.js';

export const generateRosterSchema = z.object({
  year: z.coerce.number().int().min(2000, 'Year must be 2000 or later').max(2100),
  month: z.coerce.number().int().min(1, 'Month must be between 1 and 12').max(12),
});

export const rosterViewsQuerySchema = z.object({
  level: z.enum(ROSTER_VIEW_LEVELS).optional(),
});
