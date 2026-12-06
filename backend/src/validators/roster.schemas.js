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
      .enum(['EMPLOYEE_ABSENCE', 'BRAND_REQUIREMENT', 'LIVE_SNAPSHOT_SYNC'])
      .default('EMPLOYEE_ABSENCE'),
    employeeId: z.string().min(1).optional(),
    startDate: isoDateField.optional(),
    endDate: isoDateField.optional(),
    dayStatus: z
      .enum(['PLANNED_LEAVE', 'COMP_OFF', 'UNAVAILABLE', 'WEEKLY_OFF'])
      .default('PLANNED_LEAVE'),
    brandProcessId: z.string().min(1).optional(),
    ruleScope: z.enum(['SPECIFIC_DATE', 'WHOLE_MONTH']).default('SPECIFIC_DATE'),
    specificDate: isoDateField.optional().nullable(),
    minStaff: z.coerce.number().int().min(1).max(20).optional(),
    calendarType: z
      .enum([
        'ALWAYS_365',
        'DAILY_EXCEPT_HOLIDAYS',
        'SUNDAYS_AND_HOLIDAYS_OFF',
        'CUSTOM_WEEKDAYS',
      ])
      .optional(),
    operatingWeekdays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
    obeysPublicHolidays: z.boolean().optional(),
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
    } else if (val.changeType === 'BRAND_REQUIREMENT') {
      if (!val.brandProcessId) {
        ctx.addIssue({
          code: 'custom',
          path: ['brandProcessId'],
          message: 'Brand process is required for a requirement change.',
        });
      }
      if (val.ruleScope === 'SPECIFIC_DATE' && !val.specificDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['specificDate'],
          message: 'Specific date is required for a peak-day rule change.',
        });
      }
      if (val.minStaff === undefined && !val.calendarType) {
        ctx.addIssue({
          code: 'custom',
          path: ['minStaff'],
          message: 'Provide a new minimum staff count or operating calendar rule.',
        });
      }
    }
  });

export const coverOptionsQuerySchema = z.object({
  brandProcessId: z.string().min(1, 'brandProcessId is required'),
  date: isoDateField,
});
