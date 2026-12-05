import { z } from 'zod';
import {
  ROSTER_DAY_STATUSES,
  ROSTER_VIEW_LEVELS,
} from '../engine/constants.js';

const isoDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const generateRosterSchema = z.object({
  year: z.coerce.number().int().min(2000, 'Year must be 2000 or later').max(2100),
  month: z.coerce.number().int().min(1, 'Month must be between 1 and 12').max(12),
});

export const rosterViewsQuerySchema = z.object({
  level: z.enum(ROSTER_VIEW_LEVELS).optional(),
});

export const editRosterEntrySchema = z.object({
  employeeId: z.string().min(1, 'Employee is required'),
  date: isoDateField,
  dayStatus: z.enum(ROSTER_DAY_STATUSES),
  assignedBrandProcessIds: z.array(z.string().min(1)).default([]),
  notes: z.string().max(300).optional().nullable(),
});

export const changeImpactSchema = z
  .object({
    changeType: z
      .enum(['EMPLOYEE_ABSENCE', 'LIVE_SNAPSHOT_SYNC'])
      .default('EMPLOYEE_ABSENCE'),
    employeeId: z.string().min(1).optional(),
    startDate: isoDateField.optional(),
    endDate: isoDateField.optional(),
    dayStatus: z
      .enum(['PLANNED_LEAVE', 'COMP_OFF', 'UNAVAILABLE', 'WEEKLY_OFF'])
      .default('PLANNED_LEAVE'),
    reason: z.string().max(300).optional().nullable(),
    createLeaveRecord: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.changeType === 'EMPLOYEE_ABSENCE') {
      if (!val.employeeId) {
        ctx.addIssue({
          code: 'custom',
          path: ['employeeId'],
          message: 'Employee is required for an employee change.',
        });
      }
      if (!val.startDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: 'Start date is required.',
        });
      }
      if (!val.endDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'End date is required.',
        });
      }
      if (val.startDate && val.endDate && val.startDate > val.endDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'End date cannot be earlier than start date.',
        });
      }
    }
  });

export const coverOptionsQuerySchema = z.object({
  brandProcessId: z.string().min(1, 'brandProcessId is required'),
  date: isoDateField,
});
