/**
 * Pure operating-calendar and availability evaluation logic.
 * Strictly independent of Express, Prisma, and frontend frameworks.
 */

export const WEEKDAY_NAMES = Object.freeze([
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
]);

/**
 * Parses a YYYY-MM-DD string safely in UTC and returns date components + weekday (0=Sun..6=Sat).
 */
export function parseIsoDateParts(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date string: ${isoDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: ${isoDate}`);
  }
  return {
    year,
    month,
    day,
    weekday: utc.getUTCDay(),
  };
}

/**
 * Returns standard operatingWeekdays and obeysPublicHolidays defaults for calendar presets.
 */
export function resolveCalendarConfig({
  calendarType,
  operatingWeekdays,
  obeysPublicHolidays,
}) {
  switch (calendarType) {
    case 'ALWAYS_365':
      return {
        calendarType,
        operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
        obeysPublicHolidays: false,
      };
    case 'DAILY_EXCEPT_HOLIDAYS':
      return {
        calendarType,
        operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
        obeysPublicHolidays: true,
      };
    case 'SUNDAYS_AND_HOLIDAYS_OFF':
      return {
        calendarType,
        operatingWeekdays: [1, 2, 3, 4, 5, 6],
        obeysPublicHolidays: true,
      };
    case 'CUSTOM_WEEKDAYS': {
      const cleaned = [
        ...new Set(
          (operatingWeekdays ?? [1, 2, 3, 4, 5]).filter(
            (d) => Number.isInteger(d) && d >= 0 && d <= 6,
          ),
        ),
      ].sort((a, b) => a - b);
      return {
        calendarType,
        operatingWeekdays: cleaned.length > 0 ? cleaned : [1, 2, 3, 4, 5],
        obeysPublicHolidays: Boolean(obeysPublicHolidays),
      };
    }
    default:
      throw new Error(`Unsupported operating calendar type: ${calendarType}`);
  }
}

/**
 * Finds an applicable company-wide or brand-specific holiday for a given date.
 */
export function findApplicableHoliday({ date, brandId, holidays = [] }) {
  return (
    holidays.find(
      (h) =>
        h.date === date && (h.brandId === null || h.brandId === undefined || h.brandId === brandId),
    ) ?? null
  );
}

/**
 * Determines whether a BrandProcess operates on a specific date and how many staff it requires.
 * Priority: inactive -> closed weekday -> public holiday -> SPECIFIC_DATE override -> WEEKDAY override -> defaultMinStaff.
 */
export function evaluateBrandProcessDay({
  brandProcess,
  date,
  holidays = [],
}) {
  const { weekday } = parseIsoDateParts(date);

  if (!brandProcess.isActive) {
    return {
      date,
      weekday,
      weekdayLabel: WEEKDAY_NAMES[weekday],
      isOperatingDay: false,
      requiredStaff: 0,
      reason: 'Process is inactive',
      holidayName: null,
    };
  }

  const operatingWeekdays = brandProcess.operatingWeekdays ?? [
    0, 1, 2, 3, 4, 5, 6,
  ];
  if (!operatingWeekdays.includes(weekday)) {
    return {
      date,
      weekday,
      weekdayLabel: WEEKDAY_NAMES[weekday],
      isOperatingDay: false,
      requiredStaff: 0,
      reason: `Closed on ${WEEKDAY_NAMES[weekday]}`,
      holidayName: null,
    };
  }

  if (brandProcess.obeysPublicHolidays) {
    const holiday = findApplicableHoliday({
      date,
      brandId: brandProcess.brandId,
      holidays,
    });
    if (holiday) {
      return {
        date,
        weekday,
        weekdayLabel: WEEKDAY_NAMES[weekday],
        isOperatingDay: false,
        requiredStaff: 0,
        reason: `Public Holiday: ${holiday.name}`,
        holidayName: holiday.name,
      };
    }
  }

  const overrides = brandProcess.staffingOverrides ?? [];
  const specificOverride = overrides.find(
    (o) => o.overrideType === 'SPECIFIC_DATE' && o.specificDate === date,
  );
  const weekdayOverride = overrides.find(
    (o) => o.overrideType === 'WEEKDAY' && o.weekday === weekday,
  );
  const activeOverride = specificOverride ?? weekdayOverride ?? null;

  const requiredStaff = activeOverride
    ? activeOverride.minStaff
    : (brandProcess.defaultMinStaff ?? 1);

  if (requiredStaff <= 0) {
    return {
      date,
      weekday,
      weekdayLabel: WEEKDAY_NAMES[weekday],
      isOperatingDay: false,
      requiredStaff: 0,
      reason: activeOverride?.reason || 'Special override (0 staff required)',
      holidayName: null,
    };
  }

  return {
    date,
    weekday,
    weekdayLabel: WEEKDAY_NAMES[weekday],
    isOperatingDay: true,
    requiredStaff,
    reason: activeOverride
      ? activeOverride.reason ||
        (specificOverride
          ? `Date override (${requiredStaff} staff)`
          : `${WEEKDAY_NAMES[weekday]} override (${requiredStaff} staff)`)
      : `Standard operating day (${requiredStaff} staff)`,
    holidayName: null,
  };
}

/**
 * Checks whether an employee has an approved leave, comp-off, or unavailability on a date.
 */
export function findEmployeeAbsenceOnDate({
  employeeId,
  date,
  leavesAndCompOffs = [],
}) {
  return (
    leavesAndCompOffs.find(
      (item) =>
        item.employeeId === employeeId &&
        item.status === 'APPROVED' &&
        item.startDate <= date &&
        date <= item.endDate,
    ) ?? null
  );
}

/**
 * Checks whether an employee is active on a specific YYYY-MM-DD date,
 * honoring optional inactiveFrom leaving dates while preserving earlier history.
 */
export function isEmployeeActiveOnDate(employee, date) {
  parseIsoDateParts(date);
  if (employee?.inactiveFrom) {
    return date < employee.inactiveFrom;
  }
  return Boolean(employee?.isActive);
}

function toClockMinutes(hhmm) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

function shiftIntervals(shift) {
  const start = toClockMinutes(shift.startTime);
  let end = toClockMinutes(shift.endTime);
  if (end <= start) {
    end += 1440;
  }
  return [
    [start, end],
    [start + 1440, end + 1440],
  ];
}

/**
 * Checks whether two fixed shift windows overlap on the clock (including overnight shifts).
 */
export function doShiftWindowsOverlap(shiftA, shiftB) {
  if (!shiftA?.startTime || !shiftA?.endTime || !shiftB?.startTime || !shiftB?.endTime) {
    return false;
  }
  const intervalsA = shiftIntervals(shiftA);
  const intervalsB = shiftIntervals(shiftB);
  return intervalsA.some(([aStart, aEnd]) =>
    intervalsB.some(([bStart, bEnd]) => aStart < bEnd && bStart < aEnd),
  );
}

/**
 * Determines whether two shifts represent different conflicting shift schedules on the same day.
 * Same shift windows (single-resource bundling) and flexible daily processes (null shift) are compatible.
 */
export function areShiftsIncompatible(shiftA, shiftB) {
  if (!shiftA || !shiftB) {
    return false;
  }
  if (shiftA.id && shiftB.id && shiftA.id === shiftB.id) {
    return false;
  }
  if (shiftA.startTime === shiftB.startTime && shiftA.endTime === shiftB.endTime) {
    return false;
  }
  return true;
}
