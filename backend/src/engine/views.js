import { ROSTER_VIEW_LEVELS } from './constants.js';
import { buildMonthDates } from './dateHelpers.js';

function createStatusTotals() {
  return {
    working: 0,
    weeklyOff: 0,
    publicHoliday: 0,
    plannedLeave: 0,
    compOff: 0,
    unavailable: 0,
    assignedProcessDays: 0,
  };
}

function accumulateStatusTotal(totals, dayStatus, assignedCount) {
  switch (dayStatus) {
    case 'WORKING':
      totals.working += 1;
      break;
    case 'WEEKLY_OFF':
      totals.weeklyOff += 1;
      break;
    case 'PUBLIC_HOLIDAY':
      totals.publicHoliday += 1;
      break;
    case 'PLANNED_LEAVE':
      totals.plannedLeave += 1;
      break;
    case 'COMP_OFF':
      totals.compOff += 1;
      break;
    default:
      totals.unavailable += 1;
      break;
  }
  totals.assignedProcessDays += assignedCount;
}

function buildEmployeeScheduleRow({
  employee,
  podName,
  monthDates,
  entryMap,
  bpMetaById,
  empConflictCountByKey,
}) {
  const totals = createStatusTotals();
  const days = monthDates.map((d) => {
    const entry = entryMap.get(`${employee.id}:${d.date}`);
    const dayStatus = entry?.dayStatus ?? 'UNAVAILABLE';
    const bpIds = entry?.assignedBrandProcessIds ?? [];
    const assignedItems = bpIds.map((bpId) => {
      const meta = bpMetaById.get(bpId);
      return meta
        ? {
            brandProcessId: bpId,
            brandId: meta.brandId,
            brandName: meta.brandName,
            processCode: meta.processCode,
            processName: meta.processName,
          }
        : {
            brandProcessId: bpId,
            brandId: null,
            brandName: bpId,
            processCode: '',
            processName: '',
          };
    });

    if (entry) {
      accumulateStatusTotal(totals, dayStatus, bpIds.length);
    }

    return {
      date: d.date,
      dayOfMonth: d.dayOfMonth,
      weekday: d.weekday,
      weekdayLabel: d.weekdayLabel,
      dayStatus,
      assignedBrandProcessIds: bpIds,
      assignedItems,
      isManualOverride: Boolean(entry?.isManualOverride),
      notes: entry?.notes ?? null,
      conflictCount: empConflictCountByKey.get(`${employee.id}:${d.date}`) ?? 0,
    };
  });

  return {
    id: employee.id,
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    role: employee.role ?? 'AGENT',
    podId: employee.podId ?? null,
    podName: podName ?? 'Unassigned',
    weeklyOffMode: employee.weeklyOffMode ?? 'PREFERRED',
    weeklyOffCount: employee.weeklyOffCount ?? 1,
    preferredOffDays: employee.preferredOffDays ?? [],
    maxConsecutiveWorkDays: employee.maxConsecutiveWorkDays ?? 6,
    totals,
    days,
  };
}

function buildCoverageStrip({ monthDates, bpCovMap, employeeById }) {
  let operatingDays = 0;
  let coveredDays = 0;
  let understaffedDays = 0;
  let uncoveredDays = 0;
  let closedDays = 0;
  let requiredStaffTotal = 0;
  let assignedStaffTotal = 0;

  const days = monthDates.map((d) => {
    const cov = bpCovMap.get(d.date);
    if (!cov || !cov.isOperatingDay) {
      closedDays += 1;
      return {
        date: d.date,
        dayOfMonth: d.dayOfMonth,
        weekdayLabel: d.weekdayLabel,
        isOperatingDay: false,
        requiredStaff: 0,
        assignedStaff: 0,
        coverageStatus: 'NOT_REQUIRED',
        assignedEmployeeIds: [],
        assignedEmployeeNames: [],
      };
    }

    operatingDays += 1;
    requiredStaffTotal += cov.requiredStaff;
    assignedStaffTotal += cov.assignedStaff;

    if (cov.coverageStatus === 'COVERED') {
      coveredDays += 1;
    } else if (cov.coverageStatus === 'UNDERSTAFFED') {
      understaffedDays += 1;
    } else if (cov.coverageStatus === 'UNCOVERED') {
      uncoveredDays += 1;
    }

    const assignedEmployeeIds = cov.assignedEmployeeIds ?? [];
    const assignedEmployeeNames = assignedEmployeeIds.map((id) => {
      const emp = employeeById.get(id);
      return emp ? `${emp.fullName} (${emp.employeeCode})` : id;
    });

    return {
      date: d.date,
      dayOfMonth: d.dayOfMonth,
      weekdayLabel: d.weekdayLabel,
      isOperatingDay: true,
      requiredStaff: cov.requiredStaff,
      assignedStaff: cov.assignedStaff,
      coverageStatus: cov.coverageStatus,
      assignedEmployeeIds,
      assignedEmployeeNames,
    };
  });

  return {
    totals: {
      operatingDays,
      coveredDays,
      understaffedDays,
      uncoveredDays,
      closedDays,
      gapDays: understaffedDays + uncoveredDays,
      requiredStaffTotal,
      assignedStaffTotal,
      coverageRate:
        operatingDays > 0
          ? Math.round((coveredDays / operatingDays) * 1000) / 10
          : 100,
    },
    days,
  };
}

function buildDailyChartSeries({ monthDates, coverages = [], entries = [] }) {
  const covByDate = new Map();
  for (const cov of coverages) {
    if (!covByDate.has(cov.date)) covByDate.set(cov.date, []);
    covByDate.get(cov.date).push(cov);
  }

  const entByDate = new Map();
  for (const ent of entries) {
    if (!entByDate.has(ent.date)) entByDate.set(ent.date, []);
    entByDate.get(ent.date).push(ent);
  }

  return monthDates.map((d) => {
    const dayCovs = covByDate.get(d.date) ?? [];
    const operating = dayCovs.filter((c) => c.isOperatingDay);
    const coveredSlots = operating.filter(
      (c) => c.coverageStatus === 'COVERED',
    ).length;
    const gapSlots = operating.filter(
      (c) =>
        c.coverageStatus === 'UNDERSTAFFED' ||
        c.coverageStatus === 'UNCOVERED',
    ).length;
    const requiredStaff = operating.reduce((sum, c) => sum + c.requiredStaff, 0);
    const assignedStaff = operating.reduce((sum, c) => sum + c.assignedStaff, 0);

    const dayEntries = entByDate.get(d.date) ?? [];
    const workingCount = dayEntries.filter(
      (e) => e.dayStatus === 'WORKING',
    ).length;
    const nonWorkingCount = dayEntries.length - workingCount;

    return {
      date: d.date,
      dayOfMonth: d.dayOfMonth,
      label: String(d.dayOfMonth),
      weekdayLabel: d.weekdayLabel,
      operatingSlots: operating.length,
      coveredSlots,
      gapSlots,
      requiredStaff,
      assignedStaff,
      workingCount,
      nonWorkingCount,
    };
  });
}

function collectNormalizedInputs({
  roster,
  pods = [],
  employees = [],
  brands = [],
  processes = [],
  assignments = [],
}) {
  const monthDates = buildMonthDates(roster.year, roster.month);

  const podById = new Map(pods.map((p) => [p.id, p]));
  const employeeMap = new Map();
  for (const emp of employees) {
    employeeMap.set(emp.id, emp);
  }
  for (const ent of roster.entries ?? []) {
    if (ent.employee && !employeeMap.has(ent.employeeId)) {
      employeeMap.set(ent.employeeId, ent.employee);
    }
  }
  const sortedEmployees = [...employeeMap.values()].sort((a, b) =>
    (a.employeeCode ?? '').localeCompare(b.employeeCode ?? ''),
  );
  const employeeById = new Map(sortedEmployees.map((e) => [e.id, e]));

  const bpMetaById = new Map();
  for (const brand of brands) {
    for (const bp of brand.brandProcesses ?? []) {
      bpMetaById.set(bp.id, {
        id: bp.id,
        brandId: bp.brandId ?? brand.id,
        brandName: brand.name,
        processId: bp.processId ?? bp.process?.id ?? null,
        processCode: bp.process?.code ?? '',
        processName: bp.process?.name ?? '',
        shiftName: bp.shift?.name ?? 'Flexible (Daily)',
        calendarType: bp.calendarType,
        defaultMinStaff: bp.defaultMinStaff ?? 1,
      });
    }
  }
  for (const cov of roster.coverages ?? []) {
    if (!bpMetaById.has(cov.brandProcessId)) {
      bpMetaById.set(cov.brandProcessId, {
        id: cov.brandProcessId,
        brandId: cov.brandId,
        brandName: cov.brandName ?? cov.brandId,
        processId: cov.processId ?? null,
        processCode: cov.processCode ?? '',
        processName: cov.processName ?? '',
        shiftName: cov.shiftName ?? 'Flexible (Daily)',
        calendarType: null,
        defaultMinStaff: cov.requiredStaff ?? 1,
      });
    }
  }

  const entryMap = new Map();
  for (const e of roster.entries ?? []) {
    entryMap.set(`${e.employeeId}:${e.date}`, e);
  }

  const covByBp = new Map();
  for (const cov of roster.coverages ?? []) {
    if (!covByBp.has(cov.brandProcessId)) covByBp.set(cov.brandProcessId, new Map());
    covByBp.get(cov.brandProcessId).set(cov.date, cov);
  }

  const empConflictCountByKey = new Map();
  const conflictCountByEmp = new Map();
  const conflictCountByBrand = new Map();
  for (const cf of roster.conflicts ?? []) {
    if (cf.employeeId && cf.date) {
      const k = `${cf.employeeId}:${cf.date}`;
      empConflictCountByKey.set(k, (empConflictCountByKey.get(k) ?? 0) + 1);
    }
    if (cf.employeeId) {
      conflictCountByEmp.set(
        cf.employeeId,
        (conflictCountByEmp.get(cf.employeeId) ?? 0) + 1,
      );
    }
    if (cf.brandId) {
      conflictCountByBrand.set(
        cf.brandId,
        (conflictCountByBrand.get(cf.brandId) ?? 0) + 1,
      );
    }
  }

  return {
    monthDates,
    podById,
    sortedEmployees,
    employeeById,
    bpMetaById,
    entryMap,
    covByBp,
    empConflictCountByKey,
    conflictCountByEmp,
    conflictCountByBrand,
    pods,
    brands,
    processes,
    assignments,
  };
}

function buildEmployeeScheduleRows(ctx) {
  return ctx.sortedEmployees.map((emp) => {
    const podName =
      emp.pod?.name ?? ctx.podById.get(emp.podId)?.name ?? 'Unassigned to Pod';
    return buildEmployeeScheduleRow({
      employee: emp,
      podName,
      monthDates: ctx.monthDates,
      entryMap: ctx.entryMap,
      bpMetaById: ctx.bpMetaById,
      empConflictCountByKey: ctx.empConflictCountByKey,
    });
  });
}

function buildCompanyView(ctx, roster, employeeRows) {
  const dailyChart = buildDailyChartSeries({
    monthDates: ctx.monthDates,
    coverages: roster.coverages ?? [],
    entries: roster.entries ?? [],
  });

  const totals = employeeRows.reduce(
    (acc, row) => {
      acc.workingDays += row.totals.working;
      acc.weeklyOffDays += row.totals.weeklyOff;
      acc.publicHolidayDays += row.totals.publicHoliday;
      acc.plannedLeaveDays += row.totals.plannedLeave;
      acc.compOffDays += row.totals.compOff;
      acc.unavailableDays += row.totals.unavailable;
      return acc;
    },
    {
      employeeCount: employeeRows.length,
      workingDays: 0,
      weeklyOffDays: 0,
      publicHolidayDays: 0,
      plannedLeaveDays: 0,
      compOffDays: 0,
      unavailableDays: 0,
    },
  );

  return {
    totals,
    dailyChart,
    employees: employeeRows,
  };
}

function buildPodView(ctx, employeeRows) {
  const sortedPods = [...ctx.pods].sort((a, b) => a.name.localeCompare(b.name));
  const groups = [];

  for (const pod of sortedPods) {
    const members = employeeRows.filter((row) => row.podId === pod.id);
    groups.push(formatPodGroup({ pod, members, monthDates: ctx.monthDates }));
  }

  const knownPodIds = new Set(sortedPods.map((p) => p.id));
  const unassignedMembers = employeeRows.filter(
    (row) => !row.podId || !knownPodIds.has(row.podId),
  );
  if (unassignedMembers.length > 0 || groups.length === 0) {
    groups.push(
      formatPodGroup({
        pod: {
          id: '__UNASSIGNED__',
          name: 'Unassigned to Pod',
          description: 'Employees not assigned to an operational pod yet.',
          podLead: null,
          isUnassignedGroup: true,
        },
        members: unassignedMembers,
        monthDates: ctx.monthDates,
      }),
    );
  }

  return { groups };
}

function formatPodGroup({ pod, members, monthDates }) {
  const dailySummary = monthDates.map((d, idx) => {
    let workingCount = 0;
    let offOrLeaveCount = 0;
    for (const m of members) {
      if (m.days[idx]?.dayStatus === 'WORKING') {
        workingCount += 1;
      } else {
        offOrLeaveCount += 1;
      }
    }
    return {
      date: d.date,
      dayOfMonth: d.dayOfMonth,
      workingCount,
      offOrLeaveCount,
    };
  });

  const workingDays = members.reduce((sum, m) => sum + m.totals.working, 0);
  const offAndLeaveDays = members.reduce(
    (sum, m) =>
      sum +
      m.totals.weeklyOff +
      m.totals.publicHoliday +
      m.totals.plannedLeave +
      m.totals.compOff +
      m.totals.unavailable,
    0,
  );

  return {
    id: pod.id,
    name: pod.name,
    description: pod.description ?? null,
    isUnassignedGroup: Boolean(pod.isUnassignedGroup),
    podLead: pod.podLead ?? null,
    memberCount: members.length,
    totals: {
      workingDays,
      offAndLeaveDays,
    },
    dailySummary,
    members,
  };
}

function buildBrandView(ctx, roster, employeeRows) {
  const rowByEmpId = new Map(employeeRows.map((r) => [r.id, r]));
  const sortedBrands = [...ctx.brands].sort((a, b) => a.name.localeCompare(b.name));

  const brandItems = sortedBrands.map((brand) => {
    const bps = [...(brand.brandProcesses ?? [])].sort((a, b) =>
      (a.process?.code ?? '').localeCompare(b.process?.code ?? ''),
    );

    const processRows = bps.map((bp) => {
      const strip = buildCoverageStrip({
        monthDates: ctx.monthDates,
        bpCovMap: ctx.covByBp.get(bp.id) ?? new Map(),
        employeeById: ctx.employeeById,
      });
      return {
        brandProcessId: bp.id,
        processId: bp.processId ?? bp.process?.id ?? null,
        processCode: bp.process?.code ?? '',
        processName: bp.process?.name ?? '',
        shiftName: bp.shift?.name ?? 'Flexible (Daily)',
        calendarType: bp.calendarType,
        defaultMinStaff: bp.defaultMinStaff ?? 1,
        ...strip,
      };
    });

    const bpIdSet = new Set(bps.map((bp) => bp.id));
    const brandCoverages = (roster.coverages ?? []).filter((c) =>
      bpIdSet.has(c.brandProcessId),
    );
    const dailyChart = buildDailyChartSeries({
      monthDates: ctx.monthDates,
      coverages: brandCoverages,
      entries: [],
    });

    // Assigned employees on this brand
    const empRolesMap = new Map();
    for (const asg of ctx.assignments) {
      if (!asg.isActive || !bpIdSet.has(asg.brandProcessId)) continue;
      const meta = ctx.bpMetaById.get(asg.brandProcessId);
      if (!empRolesMap.has(asg.employeeId)) {
        empRolesMap.set(asg.employeeId, []);
      }
      empRolesMap.get(asg.employeeId).push({
        brandProcessId: asg.brandProcessId,
        processCode: meta?.processCode ?? '',
        assignmentRole: asg.assignmentRole ?? 'PRIMARY',
        shiftName: asg.shift?.name ?? meta?.shiftName ?? 'Flexible (Daily)',
      });
    }

    const assignedEmployees = [...empRolesMap.entries()]
      .map(([empId, roleList]) => {
        const empRow = rowByEmpId.get(empId);
        if (!empRow) return null;
        return {
          ...empRow,
          assignments: roleList,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));

    const operatingSlots = processRows.reduce(
      (sum, p) => sum + p.totals.operatingDays,
      0,
    );
    const coveredSlots = processRows.reduce(
      (sum, p) => sum + p.totals.coveredDays,
      0,
    );
    const gapSlots = processRows.reduce((sum, p) => sum + p.totals.gapDays, 0);

    return {
      id: brand.id,
      name: brand.name,
      teamStructure: brand.teamStructure,
      totals: {
        processCount: processRows.length,
        assignedEmployeeCount: assignedEmployees.length,
        operatingSlots,
        coveredSlots,
        gapSlots,
        conflictCount: ctx.conflictCountByBrand.get(brand.id) ?? 0,
        coverageRate:
          operatingSlots > 0
            ? Math.round((coveredSlots / operatingSlots) * 1000) / 10
            : 100,
      },
      dailyChart,
      processes: processRows,
      assignedEmployees,
    };
  });

  return { brands: brandItems };
}

function buildProcessView(ctx, roster) {
  const processCatalogMap = new Map();
  for (const proc of ctx.processes) {
    processCatalogMap.set(proc.code, {
      id: proc.id,
      code: proc.code,
      name: proc.name,
    });
  }
  for (const meta of ctx.bpMetaById.values()) {
    if (meta.processCode && !processCatalogMap.has(meta.processCode)) {
      processCatalogMap.set(meta.processCode, {
        id: meta.processId ?? meta.processCode,
        code: meta.processCode,
        name: meta.processName || meta.processCode,
      });
    }
  }

  const sortedProcesses = [...processCatalogMap.values()].sort((a, b) =>
    a.code.localeCompare(b.code),
  );

  const processItems = sortedProcesses.map((proc) => {
    const matchingBps = [...ctx.bpMetaById.values()]
      .filter((meta) => meta.processCode === proc.code)
      .sort((a, b) => a.brandName.localeCompare(b.brandName));

    const brandProcesses = matchingBps.map((meta) => {
      const strip = buildCoverageStrip({
        monthDates: ctx.monthDates,
        bpCovMap: ctx.covByBp.get(meta.id) ?? new Map(),
        employeeById: ctx.employeeById,
      });

      const assignedWorkers = ctx.assignments
        .filter((a) => a.isActive && a.brandProcessId === meta.id)
        .map((a) => {
          const emp = ctx.employeeById.get(a.employeeId);
          return emp ? `${emp.fullName} (${a.assignmentRole ?? 'PRIMARY'})` : null;
        })
        .filter(Boolean);

      return {
        brandProcessId: meta.id,
        brandId: meta.brandId,
        brandName: meta.brandName,
        shiftName: meta.shiftName,
        defaultMinStaff: meta.defaultMinStaff,
        assignedWorkers,
        ...strip,
      };
    });

    const bpIdSet = new Set(matchingBps.map((m) => m.id));
    const procCoverages = (roster.coverages ?? []).filter((c) =>
      bpIdSet.has(c.brandProcessId),
    );
    const dailyChart = buildDailyChartSeries({
      monthDates: ctx.monthDates,
      coverages: procCoverages,
      entries: [],
    });

    const operatingSlots = brandProcesses.reduce(
      (sum, bp) => sum + bp.totals.operatingDays,
      0,
    );
    const coveredSlots = brandProcesses.reduce(
      (sum, bp) => sum + bp.totals.coveredDays,
      0,
    );
    const gapSlots = brandProcesses.reduce(
      (sum, bp) => sum + bp.totals.gapDays,
      0,
    );

    return {
      id: proc.id,
      code: proc.code,
      name: proc.name,
      totals: {
        brandCount: brandProcesses.length,
        operatingSlots,
        coveredSlots,
        gapSlots,
        coverageRate:
          operatingSlots > 0
            ? Math.round((coveredSlots / operatingSlots) * 1000) / 10
            : 100,
      },
      dailyChart,
      brandProcesses,
    };
  });

  return { processes: processItems };
}

function buildEmployeeView(ctx, employeeRows) {
  const items = employeeRows.map((row) => {
    const assignedProcesses = ctx.assignments
      .filter((a) => a.isActive && a.employeeId === row.id)
      .map((a) => {
        const meta = ctx.bpMetaById.get(a.brandProcessId);
        return {
          assignmentId: a.id,
          brandProcessId: a.brandProcessId,
          brandName: meta?.brandName ?? '',
          processCode: meta?.processCode ?? '',
          processName: meta?.processName ?? '',
          assignmentRole: a.assignmentRole ?? 'PRIMARY',
          shiftName: a.shift?.name ?? meta?.shiftName ?? 'Flexible (Daily)',
        };
      })
      .sort((a, b) =>
        `${a.brandName}:${a.processCode}`.localeCompare(
          `${b.brandName}:${b.processCode}`,
        ),
      );

    return {
      ...row,
      conflictCount: ctx.conflictCountByEmp.get(row.id) ?? 0,
      assignedProcesses,
      calendarDays: row.days,
    };
  });

  return { employees: items };
}

/**
 * Computes all five stakeholder roster views (Company, Pod, Brand, Process, Employee)
 * deterministically from a roster run + operational snapshot.
 * Strictly pure: no Express, Prisma, or frontend dependencies.
 */
export function buildRosterViews({
  roster,
  pods = [],
  employees = [],
  brands = [],
  processes = [],
  assignments = [],
  level = null,
}) {
  if (!roster || !Number.isInteger(roster.year) || !Number.isInteger(roster.month)) {
    throw new Error('A valid roster run with year and month is required.');
  }
  if (level && !ROSTER_VIEW_LEVELS.includes(level)) {
    throw new Error(`Invalid roster view level: ${level}`);
  }

  const ctx = collectNormalizedInputs({
    roster,
    pods,
    employees,
    brands,
    processes,
    assignments,
  });
  const employeeRows = buildEmployeeScheduleRows(ctx);

  const base = {
    rosterMeta: {
      id: roster.id,
      year: roster.year,
      month: roster.month,
      label: roster.label,
      status: roster.status,
      isPublishable: roster.isPublishable,
      version: roster.version,
      summary: roster.summary ?? {},
    },
    dates: ctx.monthDates,
  };

  const builders = {
    company: () => buildCompanyView(ctx, roster, employeeRows),
    pod: () => buildPodView(ctx, employeeRows),
    brand: () => buildBrandView(ctx, roster, employeeRows),
    process: () => buildProcessView(ctx, roster),
    employee: () => buildEmployeeView(ctx, employeeRows),
  };

  if (level) {
    return {
      ...base,
      level,
      [level]: builders[level](),
    };
  }

  return {
    ...base,
    company: builders.company(),
    pod: builders.pod(),
    brand: builders.brand(),
    process: builders.process(),
    employee: builders.employee(),
  };
}
