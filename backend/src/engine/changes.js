import {
  areShiftsIncompatible,
  evaluateBrandProcessDay,
  findEmployeeAbsenceOnDate,
  isEmployeeActiveOnDate,
  parseIsoDateParts,
  resolveCalendarConfig,
} from './calendar.js';
import { assignmentActiveOnDate, buildMonthDates } from './dateHelpers.js';
import { diffValidationStates, validateRoster } from './validator.js';

function mapDayStatusToAbsenceType(dayStatus) {
  if (dayStatus === 'COMP_OFF') return 'APPROVED_COMP_OFF';
  if (dayStatus === 'UNAVAILABLE') return 'UNAVAILABLE';
  return 'PLANNED_LEAVE';
}

function buildBrandProcessLookup(brands = []) {
  const map = new Map();
  for (const brand of brands) {
    for (const bp of brand.brandProcesses ?? []) {
      map.set(bp.id, {
        ...bp,
        brandId: bp.brandId ?? brand.id,
        brandName: brand.name,
        teamStructure: brand.teamStructure ?? 'SINGLE_RESOURCE',
        processCode: bp.process?.code ?? '',
        processName: bp.process?.name ?? '',
      });
    }
  }
  return map;
}

/**
 * Evaluates all active employees to find ranked eligible replacement candidates for a
 * specific (BrandProcess, Date) gap without violating shifts, leaves, or Fixed weekly offs.
 * Pure domain function: zero Express, Prisma, or frontend dependencies.
 */
export function findCoverCandidatesForSlot({
  year,
  month,
  entries = [],
  employees = [],
  brands = [],
  assignments = [],
  holidays = [],
  leavesAndCompOffs = [],
  brandProcessId,
  date,
}) {
  const validDates = new Set(buildMonthDates(year, month).map((d) => d.date));
  if (!validDates.has(date)) {
    throw new Error(
      `Date ${date} does not belong to ${year}-${String(month).padStart(2, '0')}.`,
    );
  }

  const bpById = buildBrandProcessLookup(brands);
  const targetBp = bpById.get(brandProcessId);
  if (!targetBp) {
    throw new Error(`Brand process not found: ${brandProcessId}`);
  }

  const bpEval = evaluateBrandProcessDay({
    brandProcess: targetBp,
    date,
    holidays,
  });

  const entryMap = new Map(entries.map((e) => [`${e.employeeId}:${e.date}`, e]));
  const alreadyCoveringIds = new Set(
    entries
      .filter(
        (e) =>
          e.date === date &&
          e.dayStatus === 'WORKING' &&
          (e.assignedBrandProcessIds ?? []).includes(brandProcessId),
      )
      .map((e) => e.employeeId),
  );

  const requiredStaff = bpEval.isOperatingDay ? bpEval.requiredStaff : 0;
  const assignedStaff = alreadyCoveringIds.size;
  const targetShift = targetBp.shift ?? null;
  const weekday = parseIsoDateParts(date).weekday;

  const eligible = [];
  const excluded = [];
  const sortedEmployees = [...employees].sort((a, b) =>
    (a.employeeCode ?? '').localeCompare(b.employeeCode ?? ''),
  );

  for (const emp of sortedEmployees) {
    if (alreadyCoveringIds.has(emp.id)) continue;

    if (!isEmployeeActiveOnDate(emp, date)) {
      excluded.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        reason: 'Employee inactive on this date',
      });
      continue;
    }

    const absence = findEmployeeAbsenceOnDate({
      employeeId: emp.id,
      date,
      leavesAndCompOffs,
    });
    const entry = entryMap.get(`${emp.id}:${date}`);
    const dayStatus = entry?.dayStatus ?? 'WORKING';

    if (
      absence ||
      dayStatus === 'PLANNED_LEAVE' ||
      dayStatus === 'COMP_OFF' ||
      dayStatus === 'UNAVAILABLE'
    ) {
      excluded.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        reason: `On ${(absence?.type ?? dayStatus).replace(/_/g, ' ')}`,
      });
      continue;
    }

    if (dayStatus === 'PUBLIC_HOLIDAY') {
      excluded.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        reason: 'Public Holiday off',
      });
      continue;
    }

    const isFixedOffDay =
      (emp.weeklyOffMode ?? 'PREFERRED') === 'FIXED' &&
      (emp.weeklyOffCount ?? 1) > 0 &&
      (emp.preferredOffDays ?? []).includes(weekday);

    if (dayStatus === 'WEEKLY_OFF' && isFixedOffDay) {
      excluded.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        reason: 'Strict Fixed Weekly Off day',
      });
      continue;
    }

    const workingBpIds =
      dayStatus === 'WORKING' ? (entry?.assignedBrandProcessIds ?? []) : [];
    const activeAssignments = assignments.filter(
      (a) => a.employeeId === emp.id && assignmentActiveOnDate(a, date),
    );
    const assignmentByBp = new Map(
      activeAssignments.map((a) => [a.brandProcessId, a]),
    );

    let shiftClashReason = null;
    for (const bpId of workingBpIds) {
      const existingBp = bpById.get(bpId);
      const asg = assignmentByBp.get(bpId);
      const existingShift =
        asg?.effectiveShift ?? asg?.shift ?? existingBp?.shift ?? null;
      if (areShiftsIncompatible(existingShift, targetShift)) {
        shiftClashReason = `${existingShift.name} (${existingShift.startTime}–${existingShift.endTime}) overlaps ${targetShift.name}`;
        break;
      }
    }

    if (shiftClashReason) {
      excluded.push({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        reason: shiftClashReason,
      });
      continue;
    }

    const hasAssignmentForBp = assignmentByBp.has(brandProcessId);
    const hasSameBrandAssignment = activeAssignments.some(
      (a) => bpById.get(a.brandProcessId)?.brandId === targetBp.brandId,
    );

    let category = 'COMPATIBLE_SHIFT';
    let priority = 3;
    let fitLabel = `Working ${workingBpIds.length} compatible process(es)`;

    if (dayStatus === 'WEEKLY_OFF') {
      category = 'FLEXIBLE_OFF_SWAP';
      priority = 4;
      fitLabel = `On ${emp.weeklyOffMode === 'ROTATING' ? 'Rotating' : 'Flexible'} Weekly Off (can swap)`;
    } else if (hasAssignmentForBp || hasSameBrandAssignment) {
      category = 'TRAINED_BACKUP';
      priority = 1;
      fitLabel = hasAssignmentForBp
        ? 'Trained backup assigned to this process'
        : `Already cross-trained on ${targetBp.brandName}`;
    } else if (workingBpIds.length === 0) {
      category = 'BENCH_AVAILABLE';
      priority = 2;
      fitLabel = 'Bench / free today (zero conflicting shifts)';
    }

    eligible.push({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      currentDayStatus: dayStatus,
      currentProcessCount: workingBpIds.length,
      category,
      priority,
      fitLabel,
      requiresOffSwap: dayStatus === 'WEEKLY_OFF',
    });
  }

  eligible.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.currentProcessCount !== b.currentProcessCount) {
      return a.currentProcessCount - b.currentProcessCount;
    }
    return (a.employeeCode ?? '').localeCompare(b.employeeCode ?? '');
  });

  return {
    target: {
      brandId: targetBp.brandId,
      brandName: targetBp.brandName,
      brandProcessId: targetBp.id,
      processCode: targetBp.processCode,
      processName: targetBp.processName,
      shiftName: targetShift?.name ?? 'Flexible (Daily)',
      shiftWindow: targetShift
        ? `${targetShift.startTime}–${targetShift.endTime}`
        : null,
      teamStructure: targetBp.teamStructure,
      date,
      isOperatingDay: bpEval.isOperatingDay,
      requiredStaff,
      assignedStaff,
      deficit: Math.max(0, requiredStaff - assignedStaff),
    },
    eligible,
    excludedCount: excluded.length,
    excludedSample: excluded.slice(0, 12),
  };
}

/**
 * Evaluates incremental mid-month operational changes (sudden employee absence or
 * live rule updates) without regenerating unaffected employees' schedules.
 * Distinguishes single-resource gaps vs. multi-employee absorption (`REQ-F1`–`REQ-F3`).
 */
export function analyzeRosterChangeImpact({
  year,
  month,
  entries = [],
  employees = [],
  brands = [],
  assignments = [],
  holidays = [],
  leavesAndCompOffs = [],
  change,
}) {
  const changeType = change?.changeType ?? 'EMPLOYEE_ABSENCE';
  const monthDates = buildMonthDates(year, month);
  const bpById = buildBrandProcessLookup(brands);
  const employeeById = new Map(employees.map((e) => [e.id, e]));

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

  let updatedEntries = [...entries];
  let effectiveLeaves = [...leavesAndCompOffs];
  let effectiveBrands = brands;
  let changedEntries = [];
  let affectedDates = [];
  let affectedEmp = null;
  let affectedBrandProcess = null;
  let targetBrandProcessId = null;

  if (changeType === 'EMPLOYEE_ABSENCE') {
    const {
      employeeId,
      startDate,
      endDate,
      dayStatus = 'PLANNED_LEAVE',
      reason = null,
    } = change ?? {};

    if (!employeeId || !startDate || !endDate) {
      throw new Error('Employee, startDate, and endDate are required.');
    }
    if (startDate > endDate) {
      throw new Error('Start date cannot be after end date.');
    }

    affectedEmp = employeeById.get(employeeId);
    if (!affectedEmp) {
      throw new Error(`Employee not found: ${employeeId}`);
    }

    affectedDates = monthDates
      .filter((d) => d.date >= startDate && d.date <= endDate)
      .map((d) => d.date);

    if (affectedDates.length === 0) {
      throw new Error(
        `No dates between ${startDate} and ${endDate} fall inside ${year}-${String(month).padStart(2, '0')}.`,
      );
    }

    const affectedDateSet = new Set(affectedDates);
    const noteText =
      reason?.trim() ||
      `Mid-month change: ${dayStatus.replace(/_/g, ' ')}`;

    const seenDates = new Set();
    updatedEntries = entries.map((entry) => {
      if (entry.employeeId === employeeId && affectedDateSet.has(entry.date)) {
        seenDates.add(entry.date);
        const nextEntry = {
          employeeId,
          date: entry.date,
          dayStatus,
          assignedBrandProcessIds: [],
          isManualOverride: true,
          notes: noteText,
        };
        changedEntries.push(nextEntry);
        return nextEntry;
      }
      return entry;
    });

    for (const d of affectedDates) {
      if (!seenDates.has(d)) {
        const nextEntry = {
          employeeId,
          date: d,
          dayStatus,
          assignedBrandProcessIds: [],
          isManualOverride: true,
          notes: noteText,
        };
        updatedEntries.push(nextEntry);
        changedEntries.push(nextEntry);
      }
    }

    if (
      dayStatus === 'PLANNED_LEAVE' ||
      dayStatus === 'COMP_OFF' ||
      dayStatus === 'UNAVAILABLE'
    ) {
      effectiveLeaves.push({
        id: '__SIMULATED_CHANGE__',
        employeeId,
        type: mapDayStatusToAbsenceType(dayStatus),
        status: 'APPROVED',
        startDate,
        endDate,
        reason: noteText,
      });
    }
  } else if (changeType === 'BRAND_REQUIREMENT') {
    const {
      brandProcessId,
      ruleScope = 'SPECIFIC_DATE',
      specificDate,
      minStaff,
      calendarType,
      operatingWeekdays,
      obeysPublicHolidays,
      reason = null,
    } = change ?? {};

    const targetBp = bpById.get(brandProcessId);
    if (!targetBp) {
      throw new Error(`Brand process not found: ${brandProcessId}`);
    }
    targetBrandProcessId = targetBp.id;

    const validDates = new Set(monthDates.map((d) => d.date));
    if (ruleScope === 'SPECIFIC_DATE') {
      if (!specificDate || !validDates.has(specificDate)) {
        throw new Error(
          `Date ${specificDate ?? '(missing)'} does not belong to ${year}-${String(month).padStart(2, '0')}.`,
        );
      }
      affectedDates = [specificDate];
    } else {
      affectedDates = monthDates.map((d) => d.date);
    }

    const nextMinStaff =
      minStaff !== undefined && minStaff !== null
        ? Number(minStaff)
        : targetBp.defaultMinStaff ?? 1;
    if (!Number.isInteger(nextMinStaff) || nextMinStaff < 1 || nextMinStaff > 20) {
      throw new Error('Minimum staff must be an integer between 1 and 20.');
    }

    let resolvedCalendar = null;
    if (ruleScope === 'WHOLE_MONTH' && calendarType) {
      resolvedCalendar = resolveCalendarConfig({
        calendarType,
        operatingWeekdays: operatingWeekdays ?? targetBp.operatingWeekdays,
        obeysPublicHolidays:
          obeysPublicHolidays !== undefined
            ? obeysPublicHolidays
            : targetBp.obeysPublicHolidays,
      });
    }

    const noteText =
      reason?.trim() ||
      (ruleScope === 'SPECIFIC_DATE'
        ? `Peak / rule override (${nextMinStaff} staff)`
        : 'Mid-month brand rule update');

    effectiveBrands = brands.map((brand) => {
      if (brand.id !== targetBp.brandId) return brand;
      return {
        ...brand,
        brandProcesses: (brand.brandProcesses ?? []).map((bp) => {
          if (bp.id !== targetBp.id) return bp;
          if (ruleScope === 'SPECIFIC_DATE') {
            const remainingOverrides = (bp.staffingOverrides ?? []).filter(
              (ov) =>
                !(
                  ov.overrideType === 'SPECIFIC_DATE' &&
                  ov.specificDate === specificDate
                ),
            );
            return {
              ...bp,
              staffingOverrides: [
                ...remainingOverrides,
                {
                  id: '__SIMULATED_OVERRIDE__',
                  overrideType: 'SPECIFIC_DATE',
                  weekday: null,
                  specificDate,
                  minStaff: nextMinStaff,
                  reason: noteText,
                },
              ],
            };
          }

          return {
            ...bp,
            defaultMinStaff: nextMinStaff,
            ...(resolvedCalendar ?? {}),
          };
        }),
      };
    });

    affectedBrandProcess = {
      id: targetBp.id,
      brandId: targetBp.brandId,
      brandName: targetBp.brandName,
      processCode: targetBp.processCode,
      processName: targetBp.processName,
      ruleScope,
      specificDate: ruleScope === 'SPECIFIC_DATE' ? specificDate : null,
      minStaff: nextMinStaff,
      calendarType: resolvedCalendar?.calendarType ?? targetBp.calendarType,
    };
  } else if (changeType !== 'LIVE_SNAPSHOT_SYNC') {
    throw new Error(`Unsupported changeType: ${changeType}`);
  }

  const afterValidation = validateRoster({
    year,
    month,
    entries: updatedEntries,
    employees,
    brands: effectiveBrands,
    assignments,
    holidays,
    leavesAndCompOffs: effectiveLeaves,
  });

  const { delta, resolvedConflicts, introducedConflicts } = diffValidationStates(
    beforeValidation,
    afterValidation,
  );

  const afterCovByKey = new Map(
    afterValidation.coverages.map((c) => [`${c.brandProcessId}:${c.date}`, c]),
  );
  const beforeCovByKey = new Map(
    beforeValidation.coverages.map((c) => [`${c.brandProcessId}:${c.date}`, c]),
  );
  const beforeEntryByKey = new Map(
    entries.map((e) => [`${e.employeeId}:${e.date}`, e]),
  );

  const deficitSlots = [];
  const absorbedSlots = [];

  if (changeType === 'EMPLOYEE_ABSENCE' && affectedEmp) {
    for (const date of affectedDates) {
      const oldEntry = beforeEntryByKey.get(`${affectedEmp.id}:${date}`);
      const oldBpIds = new Set(oldEntry?.assignedBrandProcessIds ?? []);
      for (const a of assignments) {
        if (
          a.employeeId === affectedEmp.id &&
          assignmentActiveOnDate(a, date)
        ) {
          oldBpIds.add(a.brandProcessId);
        }
      }

      for (const bpId of oldBpIds) {
        const cov = afterCovByKey.get(`${bpId}:${date}`);
        if (!cov || !cov.isOperatingDay) continue;
        const bp = bpById.get(bpId);
        if (!bp) continue;

        if (cov.coverageStatus === 'COVERED') {
          absorbedSlots.push({
            date,
            brandId: bp.brandId,
            brandName: bp.brandName,
            brandProcessId: bp.id,
            processCode: bp.processCode,
            teamStructure: bp.teamStructure,
            requiredStaff: cov.requiredStaff,
            remainingStaff: cov.assignedStaff,
            status: 'ABSORBED_BY_TEAM',
          });
        } else {
          const candidates = findCoverCandidatesForSlot({
            year,
            month,
            entries: updatedEntries,
            employees,
            brands: effectiveBrands,
            assignments,
            holidays,
            leavesAndCompOffs: effectiveLeaves,
            brandProcessId: bp.id,
            date,
          });
          deficitSlots.push({
            date,
            brandId: bp.brandId,
            brandName: bp.brandName,
            brandProcessId: bp.id,
            processCode: bp.processCode,
            teamStructure: bp.teamStructure,
            shiftName: bp.shift?.name ?? 'Flexible (Daily)',
            isSingleResourceBrand: bp.teamStructure === 'SINGLE_RESOURCE',
            requiredStaff: cov.requiredStaff,
            remainingStaff: cov.assignedStaff,
            deficit: Math.max(0, cov.requiredStaff - cov.assignedStaff),
            coverageStatus: cov.coverageStatus,
            topCandidates: candidates.eligible.slice(0, 5),
          });
        }
      }
    }
  } else if (changeType === 'BRAND_REQUIREMENT' && targetBrandProcessId) {
    const bp = bpById.get(targetBrandProcessId);
    for (const date of affectedDates) {
      const afterCov = afterCovByKey.get(`${targetBrandProcessId}:${date}`);
      const beforeCov = beforeCovByKey.get(`${targetBrandProcessId}:${date}`);
      if (!afterCov || !afterCov.isOperatingDay) continue;

      const changedRule =
        beforeCov?.isOperatingDay !== afterCov.isOperatingDay ||
        beforeCov?.requiredStaff !== afterCov.requiredStaff;

      if (afterCov.coverageStatus === 'COVERED') {
        if (changedRule || affectedDates.length === 1) {
          absorbedSlots.push({
            date,
            brandId: bp.brandId,
            brandName: bp.brandName,
            brandProcessId: bp.id,
            processCode: bp.processCode,
            teamStructure: bp.teamStructure,
            requiredStaff: afterCov.requiredStaff,
            remainingStaff: afterCov.assignedStaff,
            status: 'ABSORBED_BY_TEAM',
          });
        }
      } else {
        const candidates =
          deficitSlots.length < 5
            ? findCoverCandidatesForSlot({
                year,
                month,
                entries: updatedEntries,
                employees,
                brands: effectiveBrands,
                assignments,
                holidays,
                leavesAndCompOffs: effectiveLeaves,
                brandProcessId: bp.id,
                date,
              })
            : { eligible: [] };
        deficitSlots.push({
          date,
          brandId: bp.brandId,
          brandName: bp.brandName,
          brandProcessId: bp.id,
          processCode: bp.processCode,
          teamStructure: bp.teamStructure,
          shiftName: bp.shift?.name ?? 'Flexible (Daily)',
          isSingleResourceBrand: bp.teamStructure === 'SINGLE_RESOURCE',
          requiredStaff: afterCov.requiredStaff,
          remainingStaff: afterCov.assignedStaff,
          deficit: Math.max(0, afterCov.requiredStaff - afterCov.assignedStaff),
          coverageStatus: afterCov.coverageStatus,
          topCandidates: candidates.eligible.slice(0, 5),
        });
      }
    }
  } else {
    for (const cov of afterValidation.coverages) {
      if (!cov.isOperatingDay || cov.coverageStatus === 'COVERED') continue;
      const bp = bpById.get(cov.brandProcessId);
      if (!bp) continue;
      deficitSlots.push({
        date: cov.date,
        brandId: bp.brandId,
        brandName: bp.brandName,
        brandProcessId: bp.id,
        processCode: bp.processCode,
        teamStructure: bp.teamStructure,
        shiftName: bp.shift?.name ?? 'Flexible (Daily)',
        isSingleResourceBrand: bp.teamStructure === 'SINGLE_RESOURCE',
        requiredStaff: cov.requiredStaff,
        remainingStaff: cov.assignedStaff,
        deficit: Math.max(0, cov.requiredStaff - cov.assignedStaff),
        coverageStatus: cov.coverageStatus,
        topCandidates: [],
      });
    }
  }

  deficitSlots.sort((a, b) =>
    a.date === b.date
      ? `${a.brandName}:${a.processCode}`.localeCompare(
          `${b.brandName}:${b.processCode}`,
        )
      : a.date.localeCompare(b.date),
  );
  absorbedSlots.sort((a, b) =>
    a.date === b.date
      ? `${a.brandName}:${a.processCode}`.localeCompare(
          `${b.brandName}:${b.processCode}`,
        )
      : a.date.localeCompare(b.date),
  );

  const untouchedEmployeesCount = employees.filter(
    (e) => e.id !== affectedEmp?.id,
  ).length;

  return {
    changeType,
    affectedEmployee: affectedEmp
      ? {
          id: affectedEmp.id,
          employeeCode: affectedEmp.employeeCode,
          fullName: affectedEmp.fullName,
        }
      : null,
    affectedBrandProcess,
    affectedDates,
    changedEntries,
    untouchedEmployeesCount,
    before: {
      status: beforeValidation.status,
      isPublishable: beforeValidation.isPublishable,
      summary: beforeValidation.summary,
    },
    after: afterValidation,
    delta,
    resolvedConflicts,
    introducedConflicts,
    deficitSlots,
    absorbedSlots,
  };
}
