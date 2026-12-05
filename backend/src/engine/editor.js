import { ROSTER_DAY_STATUSES } from './constants.js';
import { buildMonthDates } from './dateHelpers.js';
import { diffValidationStates, validateRoster } from './validator.js';

/**
 * Simulates a manual edit to one (employeeId, date) cell in memory and returns
 * the exact before/after validation diff without mutating any database state.
 * Pure domain function: zero Express, Prisma, or frontend dependencies.
 */
export function previewRosterEntryEdit({
  year,
  month,
  entries = [],
  employees = [],
  brands = [],
  assignments = [],
  holidays = [],
  leavesAndCompOffs = [],
  edit,
}) {
  if (!edit || !edit.employeeId || !edit.date) {
    throw new Error('Edit requires employeeId and date.');
  }
  if (!ROSTER_DAY_STATUSES.includes(edit.dayStatus)) {
    throw new Error(`Invalid day status: ${edit.dayStatus}`);
  }

  const validDates = new Set(buildMonthDates(year, month).map((d) => d.date));
  if (!validDates.has(edit.date)) {
    throw new Error(
      `Date ${edit.date} does not belong to ${year}-${String(month).padStart(2, '0')}.`,
    );
  }

  const normalizedBpIds =
    edit.dayStatus === 'WORKING'
      ? [...new Set(edit.assignedBrandProcessIds ?? [])]
      : [];

  const proposedEntry = {
    employeeId: edit.employeeId,
    date: edit.date,
    dayStatus: edit.dayStatus,
    assignedBrandProcessIds: normalizedBpIds,
    isManualOverride: edit.isManualOverride !== false,
    notes: edit.notes ?? null,
  };

  let matchedExisting = false;
  const updatedEntries = entries.map((entry) => {
    if (entry.employeeId === edit.employeeId && entry.date === edit.date) {
      matchedExisting = true;
      return proposedEntry;
    }
    return entry;
  });
  if (!matchedExisting) {
    updatedEntries.push(proposedEntry);
  }

  const beforeValidation = validateRoster({
    year,
    month,
    entries,
    employees,
    brands,
    assignments,
    holidays,
    leavesAndCompOffs,
  });

  const afterValidation = validateRoster({
    year,
    month,
    entries: updatedEntries,
    employees,
    brands,
    assignments,
    holidays,
    leavesAndCompOffs,
  });

  const { delta, resolvedConflicts, introducedConflicts } = diffValidationStates(
    beforeValidation,
    afterValidation,
  );

  return {
    proposedEntry,
    before: {
      status: beforeValidation.status,
      isPublishable: beforeValidation.isPublishable,
      summary: beforeValidation.summary,
    },
    after: afterValidation,
    delta,
    resolvedConflicts,
    introducedConflicts,
  };
}
