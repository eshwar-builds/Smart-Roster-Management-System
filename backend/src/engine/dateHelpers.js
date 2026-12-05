import { WEEKDAY_NAMES } from './calendar.js';

const MONTH_NAMES = Object.freeze([
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]);

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Builds ordered calendar day metadata for every day in a YYYY-MM month.
 * Groups days into Sunday-Saturday calendar weeks.
 */
export function buildMonthDates(year, month) {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = [];
  let weekIndex = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    if (day > 1 && weekday === 0) {
      weekIndex += 1;
    }
    days.push({
      date: `${year}-${pad2(month)}-${pad2(day)}`,
      dayOfMonth: day,
      weekday,
      weekdayLabel: WEEKDAY_NAMES[weekday],
      weekIndex,
    });
  }

  return days;
}

/**
 * Formats a readable month label such as "December 2026".
 */
export function formatRosterLabel(year, month) {
  return `${MONTH_NAMES[month - 1] ?? `Month ${month}`} ${year}`;
}

export function assignmentActiveOnDate(assignment, date) {
  if (!assignment.isActive) return false;
  if (assignment.startDate && date < assignment.startDate) return false;
  if (assignment.endDate && date > assignment.endDate) return false;
  return true;
}

export function mapAbsenceToDayStatus(absenceType) {
  if (absenceType === 'APPROVED_COMP_OFF') return 'COMP_OFF';
  if (absenceType === 'UNAVAILABLE') return 'UNAVAILABLE';
  return 'PLANNED_LEAVE';
}

export function groupDatesByWeek(days) {
  const weeks = [];
  let current = null;
  for (const day of days) {
    if (!current || current.weekIndex !== day.weekIndex) {
      current = { weekIndex: day.weekIndex, days: [] };
      weeks.push(current);
    }
    current.days.push(day);
  }
  return weeks;
}
