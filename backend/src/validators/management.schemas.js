import { z } from 'zod';

const time24Schema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:MM (24-hour) format');

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const weekdaySchema = z.coerce.number().int().min(0).max(6);

const optionalTrimmedString = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed.length === 0 ? null : trimmed;
  });

const optionalNullableId = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed.length === 0 ? null : trimmed;
  });

export const createPodSchema = z.object({
  name: z.string().trim().min(2, 'Pod name must be at least 2 characters').max(80),
  description: optionalTrimmedString,
  podLeadId: optionalNullableId,
});

export const updatePodSchema = createPodSchema.partial();

const employeeBaseSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code must be at least 2 characters')
    .max(30),
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z
    .union([z.string().trim().email('Invalid email format'), z.literal(''), z.null()])
    .optional()
    .transform((val) => (val === '' || val === null ? null : val)),
  role: z.enum(['AGENT', 'POD_LEAD']).default('AGENT'),
  podId: optionalNullableId,
  isActive: z.boolean().default(true),
  inactiveFrom: isoDateSchema.nullable().optional(),
  weeklyOffMode: z.enum(['FIXED', 'PREFERRED', 'ROTATING']).default('PREFERRED'),
  weeklyOffCount: z.coerce.number().int().min(0).max(3).default(1),
  preferredOffDays: z
    .array(weekdaySchema)
    .max(7)
    .default([0])
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  maxConsecutiveWorkDays: z.coerce.number().int().min(1).max(31).default(6),
});

export const createEmployeeSchema = employeeBaseSchema.superRefine((data, ctx) => {
  if (
    data.weeklyOffMode === 'FIXED' &&
    data.weeklyOffCount > 0 &&
    data.preferredOffDays.length !== data.weeklyOffCount
  ) {
    ctx.addIssue({
      code: 'custom',
      message: `Fixed Day mode requires selecting ${data.weeklyOffCount} off weekday(s).`,
      path: ['preferredOffDays'],
    });
  }
});

export const updateEmployeeSchema = employeeBaseSchema.partial();

export const createShiftSchema = z.object({
  name: z.string().trim().min(2, 'Shift name is required').max(80),
  startTime: time24Schema,
  endTime: time24Schema,
  isActive: z.boolean().default(true),
});

export const updateShiftSchema = createShiftSchema.partial();

export const createProcessSchema = z.object({
  name: z.string().trim().min(2, 'Process name is required').max(100),
  code: z
    .string()
    .trim()
    .min(2, 'Process code must be 2–20 characters')
    .max(20)
    .transform((val) => val.toUpperCase()),
  description: optionalTrimmedString,
  isActive: z.boolean().default(true),
});

export const updateProcessSchema = createProcessSchema.partial();

export const calendarTypeSchema = z.enum([
  'ALWAYS_365',
  'DAILY_EXCEPT_HOLIDAYS',
  'SUNDAYS_AND_HOLIDAYS_OFF',
  'CUSTOM_WEEKDAYS',
]);

export const brandProcessInputSchema = z.object({
  processId: z.string().trim().min(1, 'Process is required'),
  shiftId: optionalNullableId.transform((val) => (val === undefined ? null : val)),
  calendarType: calendarTypeSchema.optional().default('ALWAYS_365'),
  operatingWeekdays: z.array(weekdaySchema).min(1).optional(),
  obeysPublicHolidays: z.boolean().optional(),
  defaultMinStaff: z.coerce.number().int().min(1).max(50).optional().default(1),
  isActive: z.boolean().default(true),
});

export const updateBrandProcessInputSchema = z.object({
  shiftId: optionalNullableId,
  calendarType: calendarTypeSchema.optional(),
  operatingWeekdays: z
    .array(weekdaySchema)
    .min(1, 'Select at least one operating day')
    .optional(),
  obeysPublicHolidays: z.boolean().optional(),
  defaultMinStaff: z.coerce.number().int().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
});

export const createStaffingOverrideSchema = z
  .object({
    overrideType: z.enum(['WEEKDAY', 'SPECIFIC_DATE']),
    weekday: weekdaySchema.nullable().optional(),
    specificDate: isoDateSchema.nullable().optional(),
    minStaff: z.coerce.number().int().min(0).max(50),
    reason: optionalTrimmedString,
  })
  .superRefine((data, ctx) => {
    if (data.overrideType === 'WEEKDAY') {
      if (data.weekday === null || data.weekday === undefined) {
        ctx.addIssue({
          code: 'custom',
          message: 'Weekday (0-6) is required for weekday overrides.',
          path: ['weekday'],
        });
      }
      if (data.specificDate) {
        ctx.addIssue({
          code: 'custom',
          message: 'Specific date must be omitted for weekday overrides.',
          path: ['specificDate'],
        });
      }
    } else {
      if (!data.specificDate) {
        ctx.addIssue({
          code: 'custom',
          message: 'Specific date is required for date overrides.',
          path: ['specificDate'],
        });
      }
      if (data.weekday !== null && data.weekday !== undefined) {
        ctx.addIssue({
          code: 'custom',
          message: 'Weekday must be omitted for specific date overrides.',
          path: ['weekday'],
        });
      }
    }
  });

export const createBrandSchema = z.object({
  name: z.string().trim().min(2, 'Brand name is required').max(100),
  code: z
    .union([z.string().trim().max(20), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val.length === 0) return null;
      return val.toUpperCase();
    }),
  isActive: z.boolean().default(true),
  notes: optionalTrimmedString,
  processes: z.array(brandProcessInputSchema).optional().default([]),
});

export const updateBrandSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  code: z
    .union([z.string().trim().max(20), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val.length === 0) return null;
      return val.toUpperCase();
    }),
  isActive: z.boolean().optional(),
  notes: optionalTrimmedString,
});

export const createAssignmentSchema = z
  .object({
    employeeId: z.string().trim().min(1, 'Employee is required'),
    brandProcessId: z.string().trim().min(1, 'Brand process is required'),
    shiftId: z.string().trim().min(1).nullable().optional(),
    assignmentRole: z.enum(['PRIMARY', 'SHARED', 'BACKUP']).default('PRIMARY'),
    startDate: isoDateSchema.nullable().optional(),
    endDate: isoDateSchema.nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) => !(data.startDate && data.endDate && data.endDate < data.startDate),
    {
      message: 'endDate cannot be earlier than startDate',
      path: ['endDate'],
    },
  );

export const updateAssignmentSchema = z
  .object({
    shiftId: z.string().trim().min(1).nullable().optional(),
    assignmentRole: z.enum(['PRIMARY', 'SHARED', 'BACKUP']).optional(),
    startDate: isoDateSchema.nullable().optional(),
    endDate: isoDateSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => !(data.startDate && data.endDate && data.endDate < data.startDate),
    {
      message: 'endDate cannot be earlier than startDate',
      path: ['endDate'],
    },
  );

export const bulkBrandAssignmentSchema = z.object({
  employeeId: z.string().trim().min(1, 'Employee is required'),
  brandId: z.string().trim().min(1, 'Brand is required'),
  shiftId: z.string().trim().min(1).nullable().optional(),
  assignmentRole: z.enum(['PRIMARY', 'SHARED', 'BACKUP']).default('PRIMARY'),
});

export const createHolidaySchema = z.object({
  date: isoDateSchema,
  name: z.string().trim().min(2, 'Holiday name is required').max(120),
  brandId: z.string().trim().min(1).nullable().optional(),
});

export const updateHolidaySchema = createHolidaySchema.partial();

export const createLeaveSchema = z
  .object({
    employeeId: z.string().trim().min(1, 'Employee is required'),
    type: z.enum(['PLANNED_LEAVE', 'APPROVED_COMP_OFF', 'UNAVAILABLE']),
    status: z
      .enum(['APPROVED', 'PENDING', 'CANCELLED', 'REJECTED'])
      .default('APPROVED'),
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    reason: optionalTrimmedString,
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'endDate cannot be earlier than startDate',
    path: ['endDate'],
  });

export const updateLeaveSchema = z
  .object({
    type: z.enum(['PLANNED_LEAVE', 'APPROVED_COMP_OFF', 'UNAVAILABLE']).optional(),
    status: z.enum(['APPROVED', 'PENDING', 'CANCELLED', 'REJECTED']).optional(),
    startDate: isoDateSchema.optional(),
    endDate: isoDateSchema.optional(),
    reason: optionalTrimmedString,
  })
  .refine(
    (data) => !(data.startDate && data.endDate && data.endDate < data.startDate),
    {
      message: 'endDate cannot be earlier than startDate',
      path: ['endDate'],
    },
  );
