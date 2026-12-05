import {
  evaluateBrandProcessDay,
  findEmployeeAbsenceOnDate,
  isEmployeeActiveOnDate,
} from './calendar.js';
import {
  assignmentActiveOnDate,
  buildMonthDates,
  formatRosterLabel,
  groupDatesByWeek,
  mapAbsenceToDayStatus,
} from './dateHelpers.js';
import { validateRoster } from './validator.js';

export { buildMonthDates, formatRosterLabel };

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

        if (streak > maxStreak && offMode !== 'FIXED') {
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
      } else {
        streak = 0;
      }
    }
  }

  // Pass 3: Allocate WORKING employees to operating BrandProcesses (`PRIMARY`/`SHARED` + `BACKUP` up to requiredStaff)
  for (const day of monthDays) {
    const evals = bpEvalByDate.get(day.date);

    for (const bp of allBrandProcesses) {
      const bpEval = evals.get(bp.id);
      if (!bpEval?.isOperatingDay) continue;

      const activeForBp = assignments.filter(
        (a) => a.brandProcessId === bp.id && assignmentActiveOnDate(a, day.date),
      );

      const workingPrimaryAndShared = [];
      const workingBackups = [];

      for (const a of activeForBp) {
        const cell = empStates.get(a.employeeId)?.get(day.date);
        if (!cell || cell.dayStatus !== 'WORKING') continue;
        if (a.assignmentRole === 'BACKUP') {
          workingBackups.push(a);
        } else {
          workingPrimaryAndShared.push(a);
        }
      }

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

      for (const asg of chosen) {
        const cell = empStates.get(asg.employeeId).get(day.date);
        if (!cell.assignedBrandProcessIds.includes(bp.id)) {
          cell.assignedBrandProcessIds.push(bp.id);
        }
      }
    }
  }

  // Pass 4: Populate default WORKING day notes & flatten entries
  const entries = [];
  for (const day of monthDays) {
    for (const emp of sortedEmployees) {
      const cell = empStates.get(emp.id).get(day.date);
      if (cell.dayStatus === 'WORKING' && !cell.notes) {
        cell.notes =
          cell.assignedBrandProcessIds.length > 0
            ? `Covering ${cell.assignedBrandProcessIds.length} process(es)`
            : 'Available (bench / no operating process today)';
      }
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

  // Pass 5: Run independent constraint validation & conflict detection engine
  const validation = validateRoster({
    year,
    month,
    entries,
    employees: sortedEmployees,
    brands,
    assignments,
    holidays,
    leavesAndCompOffs,
  });

  return {
    year,
    month,
    label,
    daysInMonth: monthDays.length,
    status: validation.status,
    isPublishable: validation.isPublishable,
    entries,
    coverages: validation.coverages,
    conflicts: validation.conflicts,
    summary: validation.summary,
  };
}
