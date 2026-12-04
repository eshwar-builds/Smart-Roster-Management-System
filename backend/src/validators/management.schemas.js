import { z } from 'zod';

const time24Schema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:MM (24-hour) format');

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const optionalTrimmedString = z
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
  podLeadId: z.string().trim().min(1).nullable().optional(),
});

export const updatePodSchema = createPodSchema.partial();

export const createEmployeeSchema = z.object({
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
  podId: z.string().trim().min(1).nullable().optional(),
  isActive: z.boolean().default(true),
  maxConcurrentBrands: z.coerce.number().int().min(1).max(20).default(2),
  maxDailyShiftHours: z.coerce.number().min(1).max(24).default(9),
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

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

export const brandProcessInputSchema = z.object({
  processId: z.string().trim().min(1, 'Process is required'),
  shiftId: z.string().trim().min(1, 'Shift is required'),
  isActive: z.boolean().default(true),
});

export const updateBrandProcessInputSchema = z.object({
  shiftId: z.string().trim().min(1).optional(),
  isActive: z.boolean().optional(),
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
