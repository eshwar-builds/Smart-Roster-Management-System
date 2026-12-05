import {
  areShiftsIncompatible,
  doShiftWindowsOverlap,
  evaluateBrandProcessDay,
  findEmployeeAbsenceOnDate,
  isEmployeeActiveOnDate,
  WEEKDAY_NAMES,
} from './calendar.js';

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

function assignmentActiveOnDate(assignment, date) {
  if (!assignment.isActive) return false;
  if (assignment.startDate && date < assignment.startDate) return false;
  if (assignment.endDate && date > assignment.endDate) return false;
  return true;
}

function mapAbsenceToDayStatus(absenceType) {
  if (absenceType === 'APPROVED_COMP_OFF') return 'COMP_OFF';
  if (absenceType === 'UNAVAILABLE') return 'UNAVAILABLE';
  return 'PLANNED_LEAVE';
}

function groupDatesByWeek(days) {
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

/**
 * Generates a complete deterministic monthly roster from an operational snapshot.
 * Strictly pure: no database, HTTP, or UI dependencies.
 */
export function generateMonthlyRoster({
  year,
  month,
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
  const label = formatRosterLabel(year, month);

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

  // Pre-evaluate every BrandProcess operating status & staffing need per date.
  const bpEvalByDate = new Map();
  for (const day of monthDays) {
    const mapForDate = new Map();
    for (const bp of allBrandProcesses) {
      mapForDate.set(
        bp.id,
        evaluateBrandProcessDay({
          brandProcess: bp,
          date: day.date,
          holidays,
        }),
      );
    }
    bpEvalByDate.set(day.date, mapForDate);
  }

  const sortedEmployees = [...employees].sort((a, b) =>
    (a.employeeCode ?? '').localeCompare(b.employeeCode ?? ''),
  );
  const employeeById = new Map(sortedEmployees.map((e) => [e.id, e]));

  // Track dayState[empId][date] -> { dayStatus, notes, assignedBrandProcessIds, ... }
  const empStates = new Map();
  const conflicts = [];

  function getActiveAssignmentsForEmpOnDate(empId, date) {
    return assignments.filter(
      (a) => a.employeeId === empId && assignmentActiveOnDate(a, date),
    );
  }

  // Pass 1: Lock hard non-working days (inactive, leaves, comp-offs, public holidays).
  for (const emp of sortedEmployees) {
    const perDate = new Map();
    empStates.set(emp.id, perDate);

    for (const day of monthDays) {
      if (!isEmployeeActiveOnDate(emp, day.date)) {
        perDate.set(day.date, {
          employeeId: emp.id,
          date: day.date,
          dayStatus: 'UNAVAILABLE',
          assignedBrandProcessIds: [],
          isLocked: true,
          notes: emp.inactiveFrom
            ? `Inactive from ${emp.inactiveFrom}`
            : 'Employee marked inactive',
        });
        continue;
      }

      const absence = findEmployeeAbsenceOnDate({
        employeeId: emp.id,
        date: day.date,
        leavesAndCompOffs,
      });
      if (absence) {
        perDate.set(day.date, {
          employeeId: emp.id,
          date: day.date,
          dayStatus: mapAbsenceToDayStatus(absence.type),
          assignedBrandProcessIds: [],
          isLocked: true,
          notes: absence.reason || absence.type.replace(/_/g, ' '),
        });
        continue;
      }

      const activeAsg = getActiveAssignmentsForEmpOnDate(emp.id, day.date);
      const evals = bpEvalByDate.get(day.date);
      const hasAnyOperating = activeAsg.some(
        (a) => evals.get(a.brandProcessId)?.isOperatingDay,
      );
      const holidayNames = activeAsg
        .map((a) => evals.get(a.brandProcessId)?.holidayName)
        .filter(Boolean);

      if (activeAsg.length > 0 && !hasAnyOperating && holidayNames.length > 0) {
        perDate.set(day.date, {
          employeeId: emp.id,
          date: day.date,
          dayStatus: 'PUBLIC_HOLIDAY',
          assignedBrandProcessIds: [],
          isLocked: true,
          notes: `Public Holiday: ${holidayNames[0]}`,
        });
        continue;
      }

      perDate.set(day.date, {
        employeeId: emp.id,
        date: day.date,
        dayStatus: 'WORKING',
        assignedBrandProcessIds: [],
        isLocked: false,
        notes: null,
      });
    }
  }

  // Helper: estimate how many processes would fall short if empId takes `date` off,
  // plus how many colleagues sharing the same process are already off on `date`.
  function scoreCandidateOffDay(emp, date) {
    const state = empStates.get(emp.id).get(date);
    if (!state || state.dayStatus !== 'WORKING') {
      return { pain: Number.POSITIVE_INFINITY, peerOffCount: 99, allClosed: false };
    }

    const evals = bpEvalByDate.get(date);
    const empAsg = getActiveAssignmentsForEmpOnDate(emp.id, date).filter(
      (a) => evals.get(a.brandProcessId)?.isOperatingDay,
    );

    if (empAsg.length === 0) {
      return { pain: 0, peerOffCount: 0, allClosed: true };
    }

    let pain = 0;
    let peerOffCount = 0;

    for (const a of empAsg) {
      const bpEval = evals.get(a.brandProcessId);
      const required = bpEval?.requiredStaff ?? 1;

      const peerAsg = assignments.filter(
        (other) =>
          other.brandProcessId === a.brandProcessId &&
          other.employeeId !== emp.id &&
          assignmentActiveOnDate(other, date),
      );

      let availablePeers = 0;
      for (const peer of peerAsg) {
        const peerState = empStates.get(peer.employeeId)?.get(date);
        if (peerState?.dayStatus === 'WORKING') {
          availablePeers += 1;
        } else if (peerState?.dayStatus === 'WEEKLY_OFF') {
          peerOffCount += 1;
        }
      }

      if (a.assignmentRole !== 'BACKUP' && availablePeers < required) {
        pain += required - availablePeers;
      }
    }

    return { pain, peerOffCount, allClosed: false };
  }

  function sortOffDayCandidates(a, b, preferLatest = false) {
    if (a.pain !== b.pain) return a.pain - b.pain;
    if (a.peerOffCount !== b.peerOffCount) return a.peerOffCount - b.peerOffCount;
    if (a.dist !== undefined && b.dist !== undefined && a.dist !== b.dist) {
      return a.dist - b.dist;
    }
    return preferLatest
      ? b.day.dayOfMonth - a.day.dayOfMonth
      : a.day.dayOfMonth - b.day.dayOfMonth;
  }

  // Pass 2: Assign weekly offs in strict priority order:
  // 2A: FIXED -> 2B: PREFERRED (Flexible Target) -> 2C: ROTATING -> 2D: Streak check
  const passOrder = ['FIXED', 'PREFERRED', 'ROTATING'];
  for (const modePass of passOrder) {
    sortedEmployees.forEach((emp, empIdx) => {
      const offMode = emp.weeklyOffMode ?? 'PREFERRED';
      if (offMode !== modePass) return;

      const perDate = empStates.get(emp.id);
      const offCount = emp.weeklyOffCount ?? 1;
      const targetDays = emp.preferredOffDays ?? [];

      if (offCount <= 0) return;

      for (const week of weeks) {
        const isFullWeek = week.days.length === 7;
        const alreadyNonWorkingInWeek = week.days.filter(
          (d) => perDate.get(d.date).dayStatus !== 'WORKING',
        ).length;
        const workingDaysInWeek = week.days.filter(
          (d) => perDate.get(d.date).dayStatus === 'WORKING',
        );
        if (workingDaysInWeek.length === 0) continue;

        if (offMode === 'FIXED') {
          for (const day of week.days) {
            if (!targetDays.includes(day.weekday)) continue;
            const cell = perDate.get(day.date);
            if (cell.dayStatus === 'WORKING') {
              cell.dayStatus = 'WEEKLY_OFF';
              cell.notes = `Fixed weekly off (${day.weekdayLabel})`;
            }
          }
          continue;
        }

        if (offMode === 'PREFERRED') {
          const targetDatesInWeek = week.days.filter((d) =>
            targetDays.includes(d.weekday),
          );
          const needed = isFullWeek
            ? Math.max(0, offCount - alreadyNonWorkingInWeek)
            : targetDatesInWeek.filter(
                (d) => perDate.get(d.date).dayStatus === 'WORKING',
              ).length;

          let remaining = needed;
          for (const targetDay of targetDatesInWeek) {
            if (remaining <= 0) break;
            const targetCell = perDate.get(targetDay.date);
            if (targetCell.dayStatus !== 'WORKING') continue;

            const targetScore = scoreCandidateOffDay(emp, targetDay.date);
            if (targetScore.pain === 0) {
              targetCell.dayStatus = 'WEEKLY_OFF';
              targetCell.notes = `Flexible weekly off (${targetDay.weekdayLabel})`;
              remaining -= 1;
              continue;
            }

            const alternatives = week.days
              .filter((d) => d.date !== targetDay.date)
              .map((d) => ({ day: d, ...scoreCandidateOffDay(emp, d.date) }))
              .filter((cand) => cand.pain < targetScore.pain)
              .sort((a, b) => sortOffDayCandidates(a, b));

            if (alternatives.length > 0) {
              const best = alternatives[0].day;
              const bestCell = perDate.get(best.date);
              bestCell.dayStatus = 'WEEKLY_OFF';
              bestCell.notes = `Flexible weekly off shifted from ${targetDay.weekdayLabel} to ${best.weekdayLabel} for coverage`;
              remaining -= 1;

              conflicts.push({
                severity: 'WARNING',
                category: 'PREFERENCE_OVERRIDDEN',
                date: targetDay.date,
                brandId: null,
                brandProcessId: null,
                employeeId: emp.id,
                title: `${emp.fullName}'s target off shifted (${targetDay.weekdayLabel} → ${best.weekdayLabel})`,
                explanation: `Coverage on ${targetDay.date} needed ${emp.fullName}, so their flexible off was moved to ${best.date}.`,
                suggestedAction: `Keep as scheduled or assign backup coverage for ${targetDay.date}.`,
              });
            } else {
              targetCell.dayStatus = 'WEEKLY_OFF';
              targetCell.notes = `Weekly off (${targetDay.weekdayLabel})`;
              remaining -= 1;
            }
          }

          while (remaining > 0) {
            const candidates = week.days
              .filter((d) => perDate.get(d.date).dayStatus === 'WORKING')
              .map((d) => ({ day: d, ...scoreCandidateOffDay(emp, d.date) }))
              .sort((a, b) => sortOffDayCandidates(a, b));
            if (candidates.length === 0) break;
            const chosen = candidates[0].day;
            const cell = perDate.get(chosen.date);
            cell.dayStatus = 'WEEKLY_OFF';
            cell.notes = `Weekly off (${chosen.weekdayLabel})`;
            remaining -= 1;
          }
          continue;
        }

        // ROTATING mode: stagger across weeks & teammates after Fixed & Preferred are locked.
        const neededRotating = isFullWeek
          ? Math.max(0, offCount - alreadyNonWorkingInWeek)
          : week.days.length >= 5 && alreadyNonWorkingInWeek === 0
            ? 1
            : 0;

        let remRot = neededRotating;
        const preferredRotateWeekday = (empIdx + week.weekIndex * 2) % 7;

        while (remRot > 0) {
          const candidates = week.days
            .filter((d) => perDate.get(d.date).dayStatus === 'WORKING')
            .map((d) => ({
              day: d,
              ...scoreCandidateOffDay(emp, d.date),
              dist: Math.abs(d.weekday - preferredRotateWeekday),
            }))
            .sort((a, b) => sortOffDayCandidates(a, b));

          if (candidates.length === 0) break;
          const chosen = candidates[0].day;
          const cell = perDate.get(chosen.date);
          cell.dayStatus = 'WEEKLY_OFF';
          cell.notes = `Rotating weekly off (${chosen.weekdayLabel})`;
          remRot -= 1;
        }
      }
    });
  }

  // Pass 2D: Cross-week Max Work Streak check & automatic break insertion for flexible/rotating
  for (const emp of sortedEmployees) {
    if ((emp.weeklyOffCount ?? 1) <= 0) continue;
    const perDate = empStates.get(emp.id);
    const offMode = emp.weeklyOffMode ?? 'PREFERRED';
    const maxStreak = emp.maxConsecutiveWorkDays ?? 6;
    let streak = 0;
    let streakStartIdx = 0;

    for (let idx = 0; idx < monthDays.length; idx += 1) {
      const cell = perDate.get(monthDays[idx].date);
      if (cell.dayStatus === 'WORKING') {
        if (streak === 0) streakStartIdx = idx;
        streak += 1;

        if (streak > maxStreak) {
          if (offMode === 'FIXED') {
            conflicts.push({
              severity: 'WARNING',
              category: 'CONSECUTIVE_DAYS_EXCEEDED',
              date: monthDays[idx].date,
              brandId: null,
              brandProcessId: null,
              employeeId: emp.id,
              title: `${emp.fullName} exceeds ${maxStreak}-day work streak`,
              explanation: `${emp.fullName} is scheduled ${streak} straight days ending ${monthDays[idx].date} under Fixed Day rules.`,
              suggestedAction: `Increase Max Work Streak or adjust weekly offs.`,
            });
          } else {
            const windowDays = monthDays.slice(streakStartIdx, idx + 1);
            const candidates = windowDays
              .filter((d) => perDate.get(d.date).dayStatus === 'WORKING')
              .map((d) => ({ day: d, ...scoreCandidateOffDay(emp, d.date) }))
              .sort((a, b) => sortOffDayCandidates(a, b, true));

            if (candidates.length > 0) {
              const breakDay = candidates[0].day;
              const breakCell = perDate.get(breakDay.date);
              breakCell.dayStatus = 'WEEKLY_OFF';
              breakCell.notes = `Streak-break weekly off (max ${maxStreak}d streak)`;

              streak = 0;
              for (let k = idx; k >= 0; k -= 1) {
                if (perDate.get(monthDays[k].date).dayStatus === 'WORKING') {
                  streak += 1;
                } else {
                  break;
                }
              }
              streakStartIdx = idx - streak + 1;
            }
          }
        }
      } else {
        streak = 0;
      }
    }
  }

  // Pass 3: Populate BrandProcess daily coverage & populate WORKING employee assignedBrandProcessIds
  const coverages = [];
  const offCauseTracker = new Map(); // empId:date -> list of affected open brand-processes

  for (const day of monthDays) {
    const evals = bpEvalByDate.get(day.date);

    for (const bp of allBrandProcesses) {
      const bpEval = evals.get(bp.id);

      if (!bpEval?.isOperatingDay) {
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

      const activeForBp = assignments.filter(
        (a) => a.brandProcessId === bp.id && assignmentActiveOnDate(a, day.date),
      );

      const workingPrimaryAndShared = [];
      const workingBackups = [];
      const offOrAbsent = [];

      for (const a of activeForBp) {
        const cell = empStates.get(a.employeeId)?.get(day.date);
        if (!cell) continue;
        if (cell.dayStatus === 'WORKING') {
          if (a.assignmentRole === 'BACKUP') {
            workingBackups.push(a);
          } else {
            workingPrimaryAndShared.push(a);
          }
        } else {
          offOrAbsent.push({ assignment: a, cell });
        }
      }

      // Deterministic order by employeeCode
      const sortByCode = (a, b) => {
        const empA = employeeById.get(a.employeeId);
        const empB = employeeById.get(b.employeeId);
        return (empA?.employeeCode ?? '').localeCompare(empB?.employeeCode ?? '');
      };
      workingPrimaryAndShared.sort(sortByCode);
      workingBackups.sort(sortByCode);

      const chosen = [...workingPrimaryAndShared];
      for (const backupAsg of workingBackups) {
        if (chosen.length >= bpEval.requiredStaff) break;
        chosen.push(backupAsg);
      }

      const assignedEmployeeIds = chosen.map((a) => a.employeeId);
      for (const empId of assignedEmployeeIds) {
        const cell = empStates.get(empId).get(day.date);
        if (!cell.assignedBrandProcessIds.includes(bp.id)) {
          cell.assignedBrandProcessIds.push(bp.id);
        }
      }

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
        const isUncovered = coverageStatus === 'UNCOVERED';
        const reasonSummary =
          offOrAbsent.length > 0
            ? offOrAbsent
                .map(({ assignment, cell }) => {
                  const e = employeeById.get(assignment.employeeId);
                  return `${e?.fullName ?? assignment.employeeId} (${cell.dayStatus.replace(/_/g, ' ')})`;
                })
                .join(', ')
            : 'no active employee assigned';

        conflicts.push({
          severity: 'ERROR',
          category: isUncovered ? 'UNCOVERED_PROCESS' : 'UNDERSTAFFED_PROCESS',
          date: day.date,
          brandId: bp.brandId,
          brandProcessId: bp.id,
          employeeId: offOrAbsent[0]?.assignment.employeeId ?? null,
          title: `${bp.brandName} ${bp.processCode} ${isUncovered ? 'uncovered' : 'understaffed'} on ${day.date}`,
          explanation: `Needs ${requiredStaff} staff (${bpEval.reason}), but ${assignedStaff} available (${reasonSummary}).`,
          suggestedAction:
            offOrAbsent.length > 0
              ? `Assign backup coverage or swap weekly off on ${day.date}.`
              : `Assign an active employee to ${bp.brandName} ${bp.processCode}.`,
        });

        for (const { assignment, cell } of offOrAbsent) {
          const key = `${assignment.employeeId}:${day.date}`;
          if (!offCauseTracker.has(key)) {
            offCauseTracker.set(key, {
              employeeId: assignment.employeeId,
              date: day.date,
              dayStatus: cell.dayStatus,
              brands: new Set(),
            });
          }
          offCauseTracker.get(key).brands.add(`${bp.brandName} (${bp.processCode})`);
        }
      }
    }
  }

  // Pass 4: Check incompatible shifts on WORKING days & multi-brand cascade alerts
  for (const emp of sortedEmployees) {
    const perDate = empStates.get(emp.id);

    for (const day of monthDays) {
      const cell = perDate.get(day.date);
      if (cell.dayStatus === 'WORKING') {
        if (cell.assignedBrandProcessIds.length > 0 && !cell.notes) {
          cell.notes = `Covering ${cell.assignedBrandProcessIds.length} process(es)`;
        } else if (cell.assignedBrandProcessIds.length === 0 && !cell.notes) {
          cell.notes = 'Available (bench / no operating process today)';
        }

        const activeOnDay = getActiveAssignmentsForEmpOnDate(emp.id, day.date).filter(
          (a) => cell.assignedBrandProcessIds.includes(a.brandProcessId),
        );

        let shiftConflictFound = false;
        for (let i = 0; i < activeOnDay.length && !shiftConflictFound; i += 1) {
          for (let j = i + 1; j < activeOnDay.length; j += 1) {
            const bpA = bpById.get(activeOnDay[i].brandProcessId);
            const bpB = bpById.get(activeOnDay[j].brandProcessId);
            const shiftA = activeOnDay[i].effectiveShift ?? activeOnDay[i].shift ?? bpA?.shift ?? null;
            const shiftB = activeOnDay[j].effectiveShift ?? activeOnDay[j].shift ?? bpB?.shift ?? null;
            if (areShiftsIncompatible(shiftA, shiftB)) {
              const overlap = doShiftWindowsOverlap(shiftA, shiftB);
              shiftConflictFound = true;
              conflicts.push({
                severity: 'ERROR',
                category: 'INCOMPATIBLE_SHIFT',
                date: day.date,
                brandId: bpB?.brandId ?? null,
                brandProcessId: bpB?.id ?? null,
                employeeId: emp.id,
                title: `${emp.fullName} has ${overlap ? 'overlapping' : 'incompatible'} shifts on ${day.date}`,
                explanation: `${shiftA.name} (${shiftA.startTime}–${shiftA.endTime}) conflicts with ${shiftB.name} (${shiftB.startTime}–${shiftB.endTime}).`,
                suggestedAction: `Unify shift override or split assignments across two employees.`,
              });
              break;
            }
          }
        }
      }

      const cascade = offCauseTracker.get(`${emp.id}:${day.date}`);
      if (cascade && cascade.brands.size >= 2) {
        const brandList = [...cascade.brands].join(', ');
        conflicts.push({
          severity: 'ERROR',
          category: 'MULTI_BRAND_CASCADE',
          date: day.date,
          brandId: null,
          brandProcessId: null,
          employeeId: emp.id,
          title: `${emp.fullName} (${cascade.dayStatus.replace(/_/g, ' ')}) creates multi-brand gap on ${day.date}`,
          explanation: `Absence leaves multiple brand processes short on ${day.date}: ${brandList}.`,
          suggestedAction: `Assign temporary backup across the affected brands.`,
        });
      }
    }
  }

  // Flatten entries ordered by date, employee
  const entries = [];
  for (const day of monthDays) {
    for (const emp of sortedEmployees) {
      const cell = empStates.get(emp.id).get(day.date);
      entries.push({
        employeeId: cell.employeeId,
        date: cell.date,
        dayStatus: cell.dayStatus,
        assignedBrandProcessIds: cell.assignedBrandProcessIds,
        isManualOverride: false,
        notes: cell.notes,
      });
    }
  }

  const errorCount = conflicts.filter((c) => c.severity === 'ERROR').length;
  const warningCount = conflicts.filter((c) => c.severity === 'WARNING').length;

  const operatingCoverages = coverages.filter((c) => c.isOperatingDay);
  const coveredCount = operatingCoverages.filter(
    (c) => c.coverageStatus === 'COVERED',
  ).length;
  const understaffedCount = operatingCoverages.filter(
    (c) => c.coverageStatus === 'UNDERSTAFFED',
  ).length;
  const uncoveredCount = operatingCoverages.filter(
    (c) => c.coverageStatus === 'UNCOVERED',
  ).length;

  const status = errorCount > 0 ? 'HAS_CONFLICTS' : 'VALIDATED';

  return {
    year,
    month,
    label,
    daysInMonth: monthDays.length,
    status,
    entries,
    coverages,
    conflicts,
    summary: {
      employeeCount: sortedEmployees.length,
      brandProcessCount: allBrandProcesses.length,
      operatingSlotCount: operatingCoverages.length,
      coveredSlotCount: coveredCount,
      understaffedSlotCount: understaffedCount,
      uncoveredSlotCount: uncoveredCount,
      errorCount,
      warningCount,
      coverageRate:
        operatingCoverages.length > 0
          ? Math.round((coveredCount / operatingCoverages.length) * 1000) / 10
          : 100,
    },
  };
}
