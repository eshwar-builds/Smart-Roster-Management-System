/**
 * Pure domain types for the scheduling and validation engine.
 * Kept strictly independent of Express, Prisma, and frontend frameworks.
 */

export type WeeklyOffMode = 'FIXED' | 'PREFERRED' | 'ROTATING';

export type OperatingCalendarType =
  | 'ALWAYS_365'
  | 'DAILY_EXCEPT_HOLIDAYS'
  | 'SUNDAYS_AND_HOLIDAYS_OFF'
  | 'CUSTOM_WEEKDAYS';

export type AbsenceType = 'PLANNED_LEAVE' | 'APPROVED_COMP_OFF' | 'UNAVAILABLE';

export type RosterDayStatus =
  | 'WORKING'
  | 'WEEKLY_OFF'
  | 'PUBLIC_HOLIDAY'
  | 'PLANNED_LEAVE'
  | 'COMP_OFF'
  | 'UNAVAILABLE';

export type CoverageStatus =
  | 'NOT_REQUIRED'
  | 'COVERED'
  | 'UNDERSTAFFED'
  | 'UNCOVERED';

export type ConflictSeverity = 'ERROR' | 'WARNING';

export type ConflictCategory =
  | 'UNCOVERED_PROCESS'
  | 'UNDERSTAFFED_PROCESS'
  | 'INCOMPATIBLE_SHIFT'
  | 'WORKLOAD_OVERLOAD'
  | 'OFF_LEAVE_CONFLICT'
  | 'MULTI_BRAND_CASCADE'
  | 'PREFERENCE_OVERRIDDEN'
  | 'CONSECUTIVE_DAYS_EXCEEDED';

export interface EngineShift {
  id: string;
  name: string;
  startMinutes: number;
  durationHours: number;
}

export interface EngineEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  podId: string | null;
  weeklyOffMode: WeeklyOffMode;
  weeklyOffCount: number;
  preferredOffDays: number[];
  maxConsecutiveWorkDays: number;
  maxConcurrentBrands: number;
  maxDailyShiftHours: number;
}

export interface EngineBrandProcess {
  id: string;
  brandId: string;
  brandName: string;
  processId: string;
  processCode: string;
  shiftId: string;
  calendarType: OperatingCalendarType;
  operatingWeekdays: number[];
  obeysPublicHolidays: boolean;
  defaultMinStaff: number;
}

export interface EngineConflict {
  severity: ConflictSeverity;
  category: ConflictCategory;
  date: string | null;
  brandId: string | null;
  brandProcessId: string | null;
  employeeId: string | null;
  title: string;
  explanation: string;
  suggestedAction: string | null;
}
