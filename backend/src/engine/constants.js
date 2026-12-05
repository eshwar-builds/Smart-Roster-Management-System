/**
 * Pure domain constants for the scheduling and validation engine.
 * Kept strictly independent of Express, Prisma, and frontend frameworks.
 */

export const WEEKLY_OFF_MODES = Object.freeze([
  'FIXED',
  'PREFERRED',
  'ROTATING',
]);

export const OPERATING_CALENDAR_TYPES = Object.freeze([
  'ALWAYS_365',
  'DAILY_EXCEPT_HOLIDAYS',
  'SUNDAYS_AND_HOLIDAYS_OFF',
  'CUSTOM_WEEKDAYS',
]);

export const ABSENCE_TYPES = Object.freeze([
  'PLANNED_LEAVE',
  'APPROVED_COMP_OFF',
  'UNAVAILABLE',
]);

export const ROSTER_DAY_STATUSES = Object.freeze([
  'WORKING',
  'WEEKLY_OFF',
  'PUBLIC_HOLIDAY',
  'PLANNED_LEAVE',
  'COMP_OFF',
  'UNAVAILABLE',
]);

export const COVERAGE_STATUSES = Object.freeze([
  'NOT_REQUIRED',
  'COVERED',
  'UNDERSTAFFED',
  'UNCOVERED',
]);

export const CONFLICT_SEVERITIES = Object.freeze(['ERROR', 'WARNING']);

export const CONFLICT_CATEGORIES = Object.freeze([
  'UNCOVERED_PROCESS',
  'UNDERSTAFFED_PROCESS',
  'INCOMPATIBLE_SHIFT',
  'WORKLOAD_OVERLOAD',
  'OFF_LEAVE_CONFLICT',
  'MULTI_BRAND_CASCADE',
  'PREFERENCE_OVERRIDDEN',
  'CONSECUTIVE_DAYS_EXCEEDED',
]);

export const ROSTER_VIEW_LEVELS = Object.freeze([
  'company',
  'pod',
  'brand',
  'process',
  'employee',
]);
