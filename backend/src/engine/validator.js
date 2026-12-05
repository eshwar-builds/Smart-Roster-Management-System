import {
  areShiftsIncompatible,
  doShiftWindowsOverlap,
  evaluateBrandProcessDay,
  findEmployeeAbsenceOnDate,
  isEmployeeActiveOnDate,
} from './calendar.js';
import { CONFLICT_CATEGORIES } from './constants.js';
import {
  assignmentActiveOnDate,
  buildMonthDates,
  groupDatesByWeek,
} from './dateHelpers.js';

function buildEmptyCategoryCounts() {
  return Object.fromEntries(CONFLICT_CATEGORIES.map((cat) => [cat, 0]));
}

/**
 * Stable canonical key identifying a logical conflict across before/after validation passes.
 */
export function buildConflictSignature(conflict) {
  return [
    conflict.severity,
    conflict.category,
    conflict.date ?? '',
    conflict.brandId ?? '',
    conflict.brandProcessId ?? '',
    conflict.employeeId ?? '',
    conflict.title,
  ].join('|');
}

/**
 * Computes metric deltas and resolved vs. newly introduced conflicts between two validation passes.
 */
export function diffValidationStates(beforeValidation, afterValidation) {
  const beforeMap = new Map(
    beforeValidation.conflicts.map((cf) => [buildConflictSignature(cf), cf]),
  );
  const afterMap = new Map(
    afterValidation.conflicts.map((cf) => [buildConflictSignature(cf), cf]),
  );

  const resolvedConflicts = beforeValidation.conflicts.filter(
    (cf) => !afterMap.has(buildConflictSignature(cf)),
  );
  const introducedConflicts = afterValidation.conflicts.filter(
    (cf) => !beforeMap.has(buildConflictSignature(cf)),
  );

  const b = beforeValidation.summary;
  const a = afterValidation.summary;

  return {
    delta: {
      coverageRateDiff: Math.round((a.coverageRate - b.coverageRate) * 10) / 10,
      errorCountDiff: a.errorCount - b.errorCount,
      warningCountDiff: a.warningCount - b.warningCount,
      coveredSlotDiff: a.coveredSlotCount - b.coveredSlotCount,
      understaffedSlotDiff: a.understaffedSlotCount - b.understaffedSlotCount,
      uncoveredSlotDiff: a.uncoveredSlotCount - b.uncoveredSlotCount,
    },
    resolvedConflicts,
    introducedConflicts,
  };
}

/**
 * Validates any monthly roster (generated or manually edited) against all mandatory
 * constraints and soft preferences independently.
 * Pure domain function: zero Express, Prisma, or frontend dependencies.
 */
export function validateRoster({
  year,
  month,
  entries = [],
  employees = [],
  brands = [],
  assignments = [],
  holidays = [],
  leavesAndCompOffs = [],
}) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error(`Invalid roster year: ${year}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid roster month: ${month}`);
  }

  const monthDays = buildMonthDates(year, month);
  const weeks = groupDatesByWeek(monthDays);
  const employeeById = new Map(employees.map((e) => [e.id, e]));

  const allBrandProcesses = [];
  for (const brand of brands) {
    for (const bp of brand.brandProcesses ?? []) {
      allBrandProcesses.push({
        ...bp,
        brandId: bp.brandId ?? brand.id,
        brandName: brand.name,
        processCode: bp.process?.code ?? bp.processCode ?? '',
        processName: bp.process?.name ?? bp.processName ?? '',
      });
    }
  }
  const bpById = new Map(allBrandProcesses.map((bp) => [bp.id, bp]));

  // Index entries by "employeeId:date"
  const entryMap = new Map();
  for (const entry of entries) {
    entryMap.set(`${entry.employeeId}:${entry.date}`, entry);
  }

  const conflicts = [];
  const coverages = [];
  const conflictKeys = new Set();

  function addConflict(conflict) {
    const key = buildConflictSignature(conflict);
    if (conflictKeys.has(key)) return;
    conflictKeys.add(key);
    conflicts.push(conflict);
  }

  // Track which employee absences leave brand-processes short on a given date
  // key: "employeeId:date" -> { dayStatus, brands: Set<brandId>, items: Array<string> }
  const offGapImpact = new Map();

  // 1. Validate daily BrandProcess coverage from entries
  for (const day of monthDays) {
    const workingEntriesForDay = employees
      .map((emp) => entryMap.get(`${emp.id}:${day.date}`))
      .filter((e) => e && e.dayStatus === 'WORKING');

    for (const bp of allBrandProcesses) {
      const bpEval = evaluateBrandProcessDay({
        brandProcess: bp,
        date: day.date,
        holidays,
      });

      if (!bpEval.isOperatingDay) {
        coverages.push({
          brandId: bp.brandId,
          brandProcessId: bp.id,
          date: day.date,
          isOperatingDay: false,
          requiredStaff: 0,
          assignedStaff: 0,
          coverageStatus: 'NOT_REQUIRED',
          assignedEmployeeIds: [],
        });
        continue;
      }

      const assignedEmployeeIds = workingEntriesForDay
        .filter((e) => (e.assignedBrandProcessIds ?? []).includes(bp.id))
        .map((e) => e.employeeId);

      const assignedStaff = assignedEmployeeIds.length;
      const requiredStaff = bpEval.requiredStaff;
      const coverageStatus =
        assignedStaff === 0
          ? 'UNCOVERED'
          : assignedStaff < requiredStaff
            ? 'UNDERSTAFFED'
            : 'COVERED';

      coverages.push({
        brandId: bp.brandId,
        brandProcessId: bp.id,
        date: day.date,
        isOperatingDay: true,
        requiredStaff,
        assignedStaff,
        coverageStatus,
        assignedEmployeeIds,
      });

      if (coverageStatus !== 'COVERED') {
        const activeAssignments = assignments.filter(
          (a) => a.brandProcessId === bp.id && assignmentActiveOnDate(a, day.date),
        );

        const offOrAbsent = [];
        for (const a of activeAssignments) {
          const emp = employeeById.get(a.employeeId);
          const cell = entryMap.get(`${a.employeeId}:${day.date}`);
          if (!emp || !cell) continue;
          if (cell.dayStatus !== 'WORKING') {
            offOrAbsent.push({ emp, cell });

            if (!offGapImpact.has(`${emp.id}:${day.date}`)) {
              offGapImpact.set(`${emp.id}:${day.date}`, {
                emp,
                dayStatus: cell.dayStatus,
                brands: new Set(),
                labels: [],
              });
            }
            const tracker = offGapImpact.get(`${emp.id}:${day.date}`);
            tracker.brands.add(bp.brandId);
            tracker.labels.push(`${bp.brandName} (${bp.processCode})`);
          }
        }

        const isUncovered = coverageStatus === 'UNCOVERED';
        const reasonSummary =
          offOrAbsent.length > 0
            ? offOrAbsent
                .map(
                  ({ emp, cell }) =>
                    `${emp.fullName} (${cell.dayStatus.replace(/_/g, ' ')})`,
                )
                .join(', ')
            : 'no active employee assigned';

        addConflict({
          severity: 'ERROR',
          category: isUncovered ? 'UNCOVERED_PROCESS' : 'UNDERSTAFFED_PROCESS',
          date: day.date,
          brandId: bp.brandId,
          brandProcessId: bp.id,
          employeeId: offOrAbsent[0]?.emp.id ?? null,
          title: `${bp.brandName} ${bp.processCode} ${isUncovered ? 'uncovered' : 'understaffed'} on ${day.date}`,
          explanation: `Needs ${requiredStaff} staff (${bpEval.reason}), but ${assignedStaff} available (${reasonSummary}).`,
          suggestedAction:
            offOrAbsent.length > 0
              ? `Assign backup coverage or adjust off day on ${day.date}.`
              : `Assign an active employee to ${bp.brandName} ${bp.processCode}.`,
        });
      }
    }
  }

  // 2. Emit OFF_LEAVE_CONFLICT (coverage broken by weekly off/leave) & MULTI_BRAND_CASCADE (2+ brands affected)
  for (const day of monthDays) {
    for (const emp of employees) {
      const impact = offGapImpact.get(`${emp.id}:${day.date}`);
      if (impact) {
        const statusLabel = impact.dayStatus.replace(/_/g, ' ');
        const uniqueLabels = [...new Set(impact.labels)];

        addConflict({
          severity: 'ERROR',
          category: 'OFF_LEAVE_CONFLICT',
          date: day.date,
          brandId: null,
          brandProcessId: null,
          employeeId: emp.id,
          title: `${emp.fullName}'s ${statusLabel} leaves coverage short on ${day.date}`,
          explanation: `${emp.fullName} is marked ${statusLabel} on ${day.date}, leaving ${uniqueLabels.join(', ')} short of required staff.`,
          suggestedAction:
            impact.dayStatus === 'WEEKLY_OFF' && emp.weeklyOffMode !== 'FIXED'
              ? `Shift weekly off to a covered day or assign backup coverage.`
              : `Assign temporary backup coverage for ${day.date}.`,
        });

        if (impact.brands.size >= 2) {
          addConflict({
            severity: 'ERROR',
            category: 'MULTI_BRAND_CASCADE',
            date: day.date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} (${statusLabel}) creates multi-brand gap on ${day.date}`,
            explanation: `Absence cascades across ${impact.brands.size} brands on ${day.date}: ${uniqueLabels.join(', ')}.`,
            suggestedAction: `Coordinate backup cover across all affected brands for ${day.date}.`,
          });
        }
      }
    }
  }

  // 3. Per-employee daily compliance checks (Fixed off violation, inactive/leave scheduling, incompatible shifts, preferences, streaks)
  for (const emp of employees) {
    const offMode = emp.weeklyOffMode ?? 'PREFERRED';
    const offCount = emp.weeklyOffCount ?? 1;
    const targetDays = emp.preferredOffDays ?? [];
    const maxStreak = emp.maxConsecutiveWorkDays ?? 6;
    let streak = 0;

    for (const day of monthDays) {
      const entry = entryMap.get(`${emp.id}:${day.date}`);
      if (!entry) continue;

      if (entry.dayStatus === 'WORKING') {
        streak += 1;

        // 3a. Scheduled while inactive or past inactiveFrom
        if (!isEmployeeActiveOnDate(emp, day.date)) {
          addConflict({
            severity: 'ERROR',
            category: 'WORKLOAD_OVERLOAD',
            date: day.date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} scheduled while inactive on ${day.date}`,
            explanation: emp.inactiveFrom
              ? `${emp.fullName} is marked inactive from ${emp.inactiveFrom}, so they cannot be scheduled on ${day.date}.`
              : `${emp.fullName} is marked inactive and cannot be scheduled on ${day.date}.`,
            suggestedAction: `Mark ${day.date} Unavailable and assign another employee.`,
          });
        }

        // 3b. Scheduled on Approved Leave / Comp-Off / Unavailable
        const absence = findEmployeeAbsenceOnDate({
          employeeId: emp.id,
          date: day.date,
          leavesAndCompOffs,
        });
        if (absence) {
          addConflict({
            severity: 'ERROR',
            category: 'WORKLOAD_OVERLOAD',
            date: day.date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} scheduled during ${absence.type.replace(/_/g, ' ')} on ${day.date}`,
            explanation: `${emp.fullName} has an approved ${absence.type.replace(/_/g, ' ')} (${absence.startDate} to ${absence.endDate}) conflicting with a Working schedule.`,
            suggestedAction: `Set ${day.date} to ${absence.type.replace(/_/g, ' ')} and arrange backup cover.`,
          });
        }

        // 3c. Scheduled on a mandatory Fixed Day weekly off
        if (
          offMode === 'FIXED' &&
          offCount > 0 &&
          targetDays.includes(day.weekday)
        ) {
          addConflict({
            severity: 'ERROR',
            category: 'OFF_LEAVE_CONFLICT',
            date: day.date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} scheduled on Fixed Day off (${day.weekdayLabel}) on ${day.date}`,
            explanation: `${emp.fullName} has a strict Fixed weekly off on ${day.weekdayLabel}, which cannot be silently overridden.`,
            suggestedAction: `Restore ${day.date} to Weekly Off and assign another employee.`,
          });
        }

        // 3d. Flexible Target preference overridden when worked on target weekday
        if (
          offMode === 'PREFERRED' &&
          offCount > 0 &&
          targetDays.includes(day.weekday) &&
          (entry.assignedBrandProcessIds ?? []).length > 0
        ) {
          addConflict({
            severity: 'WARNING',
            category: 'PREFERENCE_OVERRIDDEN',
            date: day.date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} scheduled on target off day (${day.weekdayLabel}) on ${day.date}`,
            explanation: `Coverage requirements took priority over ${emp.fullName}'s Flexible Target off day (${day.weekdayLabel}).`,
            suggestedAction: `Confirm alternate weekly off day in the same week.`,
          });
        }

        // 3e. Incompatible / overlapping shift windows across assigned working processes
        const workingBpIds = entry.assignedBrandProcessIds ?? [];
        const assignmentByBp = new Map(
          assignments
            .filter(
              (a) => a.employeeId === emp.id && assignmentActiveOnDate(a, day.date),
            )
            .map((a) => [a.brandProcessId, a]),
        );
        const scheduledOnDay = workingBpIds
          .map((bpId) => {
            const bp = bpById.get(bpId);
            if (!bp) return null;
            const asg = assignmentByBp.get(bpId);
            const shift =
              asg?.effectiveShift ?? asg?.shift ?? bp.shift ?? null;
            return { bp, shift };
          })
          .filter(Boolean);

        let shiftConflictAdded = false;
        for (let i = 0; i < scheduledOnDay.length && !shiftConflictAdded; i += 1) {
          for (let j = i + 1; j < scheduledOnDay.length; j += 1) {
            const { bp: bpA, shift: shiftA } = scheduledOnDay[i];
            const { bp: bpB, shift: shiftB } = scheduledOnDay[j];
            if (bpA.id === bpB.id) continue;

            if (areShiftsIncompatible(shiftA, shiftB)) {
              const overlap = doShiftWindowsOverlap(shiftA, shiftB);
              shiftConflictAdded = true;
              addConflict({
                severity: 'ERROR',
                category: 'INCOMPATIBLE_SHIFT',
                date: day.date,
                brandId: bpB?.brandId ?? null,
                brandProcessId: bpB?.id ?? null,
                employeeId: emp.id,
                title: `${emp.fullName} has ${overlap ? 'overlapping' : 'incompatible'} shifts on ${day.date}`,
                explanation: `${shiftA.name} (${shiftA.startTime}–${shiftA.endTime}) conflicts with ${shiftB.name} (${shiftB.startTime}–${shiftB.endTime}).`,
                suggestedAction: `Unify shift override or split processes across separate employees.`,
              });
              break;
            }
          }
        }

        // 3f. Max Work Streak exceeded
        if (streak > maxStreak) {
          addConflict({
            severity: 'WARNING',
            category: 'CONSECUTIVE_DAYS_EXCEEDED',
            date: day.date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} exceeds ${maxStreak}-day work streak on ${day.date}`,
            explanation: `${emp.fullName} is scheduled ${streak} straight days ending ${day.date} (limit: ${maxStreak} days).`,
            suggestedAction: `Add a weekly off day inside this streak window.`,
          });
        }
      } else {
        streak = 0;
      }
    }

    // 3g. Check weekly off count shortfall across full 7-day weeks for active employees
    if (offCount > 0) {
      for (const week of weeks) {
        if (week.days.length < 7) continue;
        const activeWeekDays = week.days.filter((d) =>
          isEmployeeActiveOnDate(emp, d.date),
        );
        if (activeWeekDays.length < 7) continue;

        const nonWorkingCount = week.days.filter((d) => {
          const cell = entryMap.get(`${emp.id}:${d.date}`);
          return cell && cell.dayStatus !== 'WORKING';
        }).length;

        if (nonWorkingCount < offCount) {
          addConflict({
            severity: 'WARNING',
            category: 'PREFERENCE_OVERRIDDEN',
            date: week.days[0].date,
            brandId: null,
            brandProcessId: null,
            employeeId: emp.id,
            title: `${emp.fullName} has only ${nonWorkingCount}/${offCount} off day(s) in week of ${week.days[0].date}`,
            explanation: `Company weekly-off rule sets ${offCount} off day(s)/week, but only ${nonWorkingCount} non-working day(s) appear from ${week.days[0].date} to ${week.days[6].date}.`,
            suggestedAction: `Assign remaining weekly off day in this week.`,
          });
        }
      }
    }
  }

  conflicts.sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === 'ERROR' ? -1 : 1;
    }
    if ((a.date ?? '') !== (b.date ?? '')) {
      return (a.date ?? '').localeCompare(b.date ?? '');
    }
    return a.title.localeCompare(b.title);
  });

  const byCategory = buildEmptyCategoryCounts();
  for (const cf of conflicts) {
    if (byCategory[cf.category] !== undefined) {
      byCategory[cf.category] += 1;
    }
  }

  const operatingCoverages = coverages.filter((c) => c.isOperatingDay);
  const coveredSlotCount = operatingCoverages.filter(
    (c) => c.coverageStatus === 'COVERED',
  ).length;
  const understaffedSlotCount = operatingCoverages.filter(
    (c) => c.coverageStatus === 'UNDERSTAFFED',
  ).length;
  const uncoveredSlotCount = operatingCoverages.filter(
    (c) => c.coverageStatus === 'UNCOVERED',
  ).length;

  const errorCount = conflicts.filter((c) => c.severity === 'ERROR').length;
  const warningCount = conflicts.filter((c) => c.severity === 'WARNING').length;
  const isPublishable = errorCount === 0;
  const status = isPublishable ? 'VALIDATED' : 'HAS_CONFLICTS';

  return {
    status,
    isPublishable,
    coverages,
    conflicts,
    summary: {
      employeeCount: employees.length,
      brandProcessCount: allBrandProcesses.length,
      operatingSlotCount: operatingCoverages.length,
      coveredSlotCount,
      understaffedSlotCount,
      uncoveredSlotCount,
      errorCount,
      warningCount,
      byCategory,
      coverageRate:
        operatingCoverages.length > 0
          ? Math.round((coveredSlotCount / operatingCoverages.length) * 1000) / 10
          : 100,
    },
  };
}
