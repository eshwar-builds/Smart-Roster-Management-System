import { z } from 'zod';
import {
  ROSTER_DAY_STATUSES,
  ROSTER_VIEW_LEVELS,
} from '../engine/constants.js';

export const generateRosterSchema = z.object({
  year: z.coerce.number().int().min(2000, 'Year must be 2000 or later').max(2100),
  month: z.coerce.number().int().min(1, 'Month must be between 1 and 12').max(12),
});

export const rosterViewsQuerySchema = z.object({
  level: z.enum(ROSTER_VIEW_LEVELS).optional(),
});

export const editRosterEntrySchema = z.object({
  employeeId: z.string().min(1, 'Employee is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  dayStatus: z.enum(ROSTER_DAY_STATUSES),
  assignedBrandProcessIds: z.array(z.string().min(1)).default([]),
  notes: z.string().max(300).optional().nullable(),
});
