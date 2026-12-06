import { resolveCalendarConfig } from '../engine/calendar.js';
import {
  analyzeRosterChangeImpact,
  findCoverCandidatesForSlot,
} from '../engine/changes.js';
import { CONFLICT_CATEGORIES, ROSTER_VIEW_LEVELS } from '../engine/constants.js';
import { previewRosterEntryEdit } from '../engine/editor.js';
import { generateMonthlyRoster } from '../engine/generator.js';
import { validateRoster } from '../engine/validator.js';
import { buildRosterViews } from '../engine/views.js';
import { toIsoDate, toUtcDate } from '../utils/dateUtils.js';
import { AppError } from '../utils/errors.js';

function buildCategoryCounts(conflicts = []) {
  const counts = Object.fromEntries(CONFLICT_CATEGORIES.map((cat) => [cat, 0]));
  for (const cf of conflicts) {
    if (counts[cf.category] !== undefined) {
      counts[cf.category] += 1;
    }
  }
  return counts;
}

function summarizeRun(runRow, coverages = [], conflicts = []) {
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

  return {
    id: runRow.id,
    year: runRow.year,
    month: runRow.month,
    label: runRow.label,
    status: runRow.status,
    isPublishable,
    version: runRow.version,
    generatedAt: runRow.generatedAt,
    updatedAt: runRow.updatedAt,
    summary: {
      operatingSlotCount: operatingCoverages.length,
      coveredSlotCount,
      understaffedSlotCount,
      uncoveredSlotCount,
      errorCount,
      warningCount,
      byCategory: buildCategoryCounts(conflicts),
      coverageRate:
        operatingCoverages.length > 0
          ? Math.round((coveredSlotCount / operatingCoverages.length) * 1000) / 10
          : 100,
    },
  };
}

async function persistValidationOutputs(tx, rosterRunId, { coverages = [], conflicts = [] }) {
  if (coverages.length > 0) {
    await tx.rosterCoverage.createMany({
      data: coverages.map((c) => ({
        rosterRunId,
        brandId: c.brandId,
        brandProcessId: c.brandProcessId,
        date: toUtcDate(c.date),
        isOperatingDay: c.isOperatingDay,
        requiredStaff: c.requiredStaff,
        assignedStaff: c.assignedStaff,
        coverageStatus: c.coverageStatus,
        assignedEmployeeIds: c.assignedEmployeeIds,
      })),
    });
  }

  if (conflicts.length > 0) {
    await tx.rosterConflict.createMany({
      data: conflicts.map((cf) => ({
        rosterRunId,
        severity: cf.severity,
        category: cf.category,
        date: cf.date ? toUtcDate(cf.date) : null,
        brandId: cf.brandId ?? null,
        brandProcessId: cf.brandProcessId ?? null,
        employeeId: cf.employeeId ?? null,
        title: cf.title,
        explanation: cf.explanation,
        suggestedAction: cf.suggestedAction ?? null,
      })),
    });
  }
}

/**
 * Loads normalized operational snapshot, executes the deterministic roster generator,
 * and persists RosterRun, RosterEntry, RosterCoverage, and RosterConflict records.
 */
export function createRostersService(prisma) {
  async function loadOperationalSnapshot() {
    const [employees, brands, assignments, holidays, leaves] = await Promise.all([
      prisma.employee.findMany({
        include: { pod: { select: { id: true, name: true } } },
        orderBy: [{ employeeCode: 'asc' }],
      }),
      prisma.brand.findMany({
        include: {
          brandProcesses: {
            include: {
              process: { select: { id: true, code: true, name: true } },
              shift: {
                select: {
                  id: true,
                  name: true,
                  startTime: true,
                  endTime: true,
                  durationHours: true,
                },
              },
              staffingOverrides: true,
            },
            orderBy: { process: { code: 'asc' } },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.assignment.findMany({
        include: {
          shift: {
            select: {
              id: true,
              name: true,
              startTime: true,
              endTime: true,
              durationHours: true,
            },
          },
          brandProcess: {
            include: {
              shift: {
                select: {
                  id: true,
                  name: true,
                  startTime: true,
                  endTime: true,
                  durationHours: true,
                },
              },
            },
          },
        },
      }),
      prisma.publicHoliday.findMany({ orderBy: { date: 'asc' } }),
      prisma.leaveOrCompOff.findMany({ orderBy: { startDate: 'asc' } }),
    ]);

    return {
      employees: employees.map((e) => ({
        ...e,
        inactiveFrom: toIsoDate(e.inactiveFrom),
      })),
      brands: brands.map((b) => ({
        ...b,
        brandProcesses: b.brandProcesses.map((bp) => ({
          ...bp,
          staffingOverrides: bp.staffingOverrides.map((o) => ({
            ...o,
            specificDate: toIsoDate(o.specificDate),
          })),
        })),
      })),
      assignments: assignments.map((a) => ({
        ...a,
        startDate: toIsoDate(a.startDate),
        endDate: toIsoDate(a.endDate),
        effectiveShift: a.shift ?? a.brandProcess.shift ?? null,
      })),
      holidays: holidays.map((h) => ({
        ...h,
        date: toIsoDate(h.date),
      })),
      leavesAndCompOffs: leaves.map((l) => ({
        ...l,
        startDate: toIsoDate(l.startDate),
        endDate: toIsoDate(l.endDate),
      })),
    };
  }

  async function hydrateRosterRun(id) {
    const run = await prisma.rosterRun.findUnique({
      where: { id },
      include: {
        entries: {
          include: {
            employee: {
              select: {
                id: true,
                employeeCode: true,
                fullName: true,
                role: true,
                podId: true,
                pod: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: [{ date: 'asc' }, { employee: { employeeCode: 'asc' } }],
        },
        coverages: {
          include: {
            brand: { select: { id: true, name: true } },
            brandProcess: {
              include: {
                process: { select: { id: true, code: true, name: true } },
                shift: {
                  select: {
                    id: true,
                    name: true,
                    startTime: true,
                    endTime: true,
                    durationHours: true,
                  },
                },
              },
            },
          },
          orderBy: [
            { date: 'asc' },
            { brand: { name: 'asc' } },
            { brandProcess: { process: { code: 'asc' } } },
          ],
        },
        conflicts: {
          include: {
            brand: { select: { id: true, name: true } },
            brandProcess: {
              include: {
                process: { select: { code: true, name: true } },
              },
            },
            employee: {
              select: { id: true, employeeCode: true, fullName: true },
            },
          },
          orderBy: [{ severity: 'asc' }, { date: 'asc' }],
        },
      },
    });

    if (!run) {
      throw new AppError(404, 'Roster run not found.');
    }

    const base = summarizeRun(run, run.coverages, run.conflicts);

    return {
      ...base,
      entries: run.entries.map((e) => ({
        id: e.id,
        employeeId: e.employeeId,
        employee: e.employee,
        date: toIsoDate(e.date),
        dayStatus: e.dayStatus,
        assignedBrandProcessIds: e.assignedBrandProcessIds,
        isManualOverride: e.isManualOverride,
        notes: e.notes,
      })),
      coverages: run.coverages.map((c) => ({
        id: c.id,
        brandId: c.brandId,
        brandName: c.brand.name,
        brandProcessId: c.brandProcessId,
        processCode: c.brandProcess.process.code,
        processName: c.brandProcess.process.name,
        shiftName: c.brandProcess.shift?.name ?? 'Flexible (Daily)',
        date: toIsoDate(c.date),
        isOperatingDay: c.isOperatingDay,
        requiredStaff: c.requiredStaff,
        assignedStaff: c.assignedStaff,
        coverageStatus: c.coverageStatus,
        assignedEmployeeIds: c.assignedEmployeeIds,
      })),
      conflicts: run.conflicts.map((cf) => ({
        id: cf.id,
        severity: cf.severity,
        category: cf.category,
        date: toIsoDate(cf.date),
        brandId: cf.brandId,
        brandName: cf.brand?.name ?? null,
        brandProcessId: cf.brandProcessId,
        processCode: cf.brandProcess?.process?.code ?? null,
        employeeId: cf.employeeId,
        employee: cf.employee ?? null,
        title: cf.title,
        explanation: cf.explanation,
        suggestedAction: cf.suggestedAction,
        isResolved: cf.isResolved,
      })),
    };
  }

  async function loadRunValidationContext(id) {
    const existing = await prisma.rosterRun.findUnique({
      where: { id },
      include: { entries: true },
    });
    if (!existing) {
      throw new AppError(404, 'Roster run not found.');
    }

    const snapshot = await loadOperationalSnapshot();
    const entries = existing.entries.map((e) => ({
      employeeId: e.employeeId,
      date: toIsoDate(e.date),
      dayStatus: e.dayStatus,
      assignedBrandProcessIds: e.assignedBrandProcessIds,
      isManualOverride: e.isManualOverride,
      notes: e.notes,
    }));

    return { existing, snapshot, entries };
  }

  function simulateEditContext({ existing, snapshot, entries }, editInput) {
    const validEmployee = snapshot.employees.some(
      (e) => e.id === editInput.employeeId,
    );
    if (!validEmployee) {
      throw new AppError(400, 'Selected employee was not found.');
    }

    const validBpIds = new Set(
      snapshot.brands.flatMap((b) =>
        (b.brandProcesses ?? []).map((bp) => bp.id),
      ),
    );
    for (const bpId of editInput.assignedBrandProcessIds ?? []) {
      if (!validBpIds.has(bpId)) {
        throw new AppError(400, `Unknown brand process id: ${bpId}`);
      }
    }

    try {
      return previewRosterEntryEdit({
        year: existing.year,
        month: existing.month,
        entries,
        ...snapshot,
        edit: {
          ...editInput,
          isManualOverride: true,
        },
      });
    } catch (err) {
      throw new AppError(
        400,
        err instanceof Error ? err.message : 'Invalid roster entry edit.',
      );
    }
  }

  async function replaceValidationInTx(tx, id, validation, existingStatus) {
    const nextStatus =
      existingStatus === 'PUBLISHED' && validation.isPublishable
        ? 'PUBLISHED'
        : validation.status;
    await tx.rosterConflict.deleteMany({ where: { rosterRunId: id } });
    await tx.rosterCoverage.deleteMany({ where: { rosterRunId: id } });
    await persistValidationOutputs(tx, id, validation);
    await tx.rosterRun.update({
      where: { id },
      data: { status: nextStatus },
    });
  }

  async function upsertRosterEntryInTx(tx, rosterRunId, entry) {
    const entryDate = toUtcDate(entry.date);
    await tx.rosterEntry.upsert({
      where: {
        rosterRunId_employeeId_date: {
          rosterRunId,
          employeeId: entry.employeeId,
          date: entryDate,
        },
      },
      update: {
        dayStatus: entry.dayStatus,
        assignedBrandProcessIds: entry.assignedBrandProcessIds,
        isManualOverride: true,
        notes: entry.notes,
      },
      create: {
        rosterRunId,
        employeeId: entry.employeeId,
        date: entryDate,
        dayStatus: entry.dayStatus,
        assignedBrandProcessIds: entry.assignedBrandProcessIds,
        isManualOverride: true,
        notes: entry.notes,
      },
    });
  }

  function runChangeSimulation({ existing, snapshot, entries }, changeInput) {
    try {
      return analyzeRosterChangeImpact({
        year: existing.year,
        month: existing.month,
        entries,
        ...snapshot,
        change: changeInput,
      });
    } catch (err) {
      throw new AppError(
        400,
        err instanceof Error ? err.message : 'Invalid change simulation input.',
      );
    }
  }

  async function runValidation(id) {
    const { existing, snapshot, entries } = await loadRunValidationContext(id);

    const validation = validateRoster({
      year: existing.year,
      month: existing.month,
      entries,
      ...snapshot,
    });

    await prisma.$transaction(
      async (tx) => replaceValidationInTx(tx, id, validation, existing.status),
      { maxWait: 5000, timeout: 15000 },
    );

    return hydrateRosterRun(id);
  }

  return {
    async list() {
      const runs = await prisma.rosterRun.findMany({
        include: {
          coverages: {
            select: { isOperatingDay: true, coverageStatus: true },
          },
          conflicts: {
            select: { severity: true, category: true },
          },
        },
        orderBy: [{ year: 'desc' }, { month: 'desc' }],
      });
      return runs.map((run) =>
        summarizeRun(run, run.coverages, run.conflicts),
      );
    },

    async getById(id) {
      return hydrateRosterRun(id);
    },

    async getViews(id, level = null) {
      if (level && !ROSTER_VIEW_LEVELS.includes(level)) {
        throw new AppError(400, `Invalid roster view level: ${level}`);
      }
      const [roster, snapshot, pods, processes] = await Promise.all([
        hydrateRosterRun(id),
        loadOperationalSnapshot(),
        prisma.pod.findMany({
          include: {
            podLead: {
              select: { id: true, employeeCode: true, fullName: true },
            },
          },
          orderBy: { name: 'asc' },
        }),
        prisma.process.findMany({ orderBy: { code: 'asc' } }),
      ]);
      return buildRosterViews({
        roster,
        pods,
        employees: snapshot.employees,
        brands: snapshot.brands,
        processes,
        assignments: snapshot.assignments,
        level: level ?? null,
      });
    },

    async generate({ year, month }) {
      const snapshot = await loadOperationalSnapshot();
      if (snapshot.employees.length === 0) {
        throw new AppError(
          400,
          'Add at least one employee before generating a monthly roster.',
        );
      }

      const generated = generateMonthlyRoster({
        year,
        month,
        ...snapshot,
      });

      const runId = await prisma.$transaction(async (tx) => {
        const existing = await tx.rosterRun.findUnique({
          where: { year_month: { year, month } },
        });

        let targetRunId;
        if (existing) {
          await tx.rosterConflict.deleteMany({ where: { rosterRunId: existing.id } });
          await tx.rosterCoverage.deleteMany({ where: { rosterRunId: existing.id } });
          await tx.rosterEntry.deleteMany({ where: { rosterRunId: existing.id } });
          const updated = await tx.rosterRun.update({
            where: { id: existing.id },
            data: {
              label: generated.label,
              status: generated.status,
              version: existing.version + 1,
              generatedAt: new Date(),
            },
          });
          targetRunId = updated.id;
        } else {
          const created = await tx.rosterRun.create({
            data: {
              year,
              month,
              label: generated.label,
              status: generated.status,
              version: 1,
            },
          });
          targetRunId = created.id;
        }

        if (generated.entries.length > 0) {
          await tx.rosterEntry.createMany({
            data: generated.entries.map((e) => ({
              rosterRunId: targetRunId,
              employeeId: e.employeeId,
              date: toUtcDate(e.date),
              dayStatus: e.dayStatus,
              assignedBrandProcessIds: e.assignedBrandProcessIds,
              isManualOverride: e.isManualOverride,
              notes: e.notes,
            })),
          });
        }

        await persistValidationOutputs(tx, targetRunId, generated);

        return targetRunId;
      },
      { maxWait: 5000, timeout: 15000 });

      return hydrateRosterRun(runId);
    },

    async validateRun(id) {
      return runValidation(id);
    },

    async previewEdit(id, editInput) {
      const ctx = await loadRunValidationContext(id);
      const sim = simulateEditContext(ctx, editInput);
      return {
        proposedEntry: sim.proposedEntry,
        before: sim.before,
        after: {
          status: sim.after.status,
          isPublishable: sim.after.isPublishable,
          summary: sim.after.summary,
        },
        delta: sim.delta,
        resolvedConflicts: sim.resolvedConflicts,
        introducedConflicts: sim.introducedConflicts,
      };
    },

    async updateEntry(id, editInput) {
      const ctx = await loadRunValidationContext(id);
      const sim = simulateEditContext(ctx, editInput);

      await prisma.$transaction(
        async (tx) => {
          await upsertRosterEntryInTx(tx, id, sim.proposedEntry);
          await replaceValidationInTx(
            tx,
            id,
            sim.after,
            ctx.existing.status,
          );
        },
        { maxWait: 5000, timeout: 15000 },
      );

      return {
        roster: await hydrateRosterRun(id),
        editImpact: {
          proposedEntry: sim.proposedEntry,
          delta: sim.delta,
          resolvedConflicts: sim.resolvedConflicts,
          introducedConflicts: sim.introducedConflicts,
        },
      };
    },

    async previewChangeImpact(id, changeInput) {
      const ctx = await loadRunValidationContext(id);
      const report = runChangeSimulation(ctx, changeInput);
      return {
        changeType: report.changeType,
        affectedEmployee: report.affectedEmployee,
        affectedBrandProcess: report.affectedBrandProcess,
        affectedDates: report.affectedDates,
        untouchedEmployeesCount: report.untouchedEmployeesCount,
        before: report.before,
        after: {
          status: report.after.status,
          isPublishable: report.after.isPublishable,
          summary: report.after.summary,
        },
        delta: report.delta,
        resolvedConflicts: report.resolvedConflicts,
        introducedConflicts: report.introducedConflicts,
        deficitSlots: report.deficitSlots,
        absorbedSlots: report.absorbedSlots,
      };
    },

    async applyChangeImpact(id, changeInput) {
      const ctx = await loadRunValidationContext(id);
      const report = runChangeSimulation(ctx, changeInput);

      await prisma.$transaction(
        async (tx) => {
          if (
            changeInput.createLeaveRecord &&
            changeInput.changeType === 'EMPLOYEE_ABSENCE' &&
            changeInput.employeeId &&
            changeInput.startDate &&
            changeInput.endDate &&
            changeInput.dayStatus !== 'WEEKLY_OFF'
          ) {
            const absenceType =
              changeInput.dayStatus === 'COMP_OFF'
                ? 'APPROVED_COMP_OFF'
                : changeInput.dayStatus === 'UNAVAILABLE'
                  ? 'UNAVAILABLE'
                  : 'PLANNED_LEAVE';
            await tx.leaveOrCompOff.create({
              data: {
                employeeId: changeInput.employeeId,
                type: absenceType,
                status: 'APPROVED',
                startDate: toUtcDate(changeInput.startDate),
                endDate: toUtcDate(changeInput.endDate),
                reason:
                  changeInput.reason?.trim() || 'Recorded via Change Impact workflow',
              },
            });
          }

          if (changeInput.changeType === 'BRAND_REQUIREMENT' && changeInput.brandProcessId) {
            if (changeInput.ruleScope === 'SPECIFIC_DATE' && changeInput.specificDate) {
              const overrideDate = toUtcDate(changeInput.specificDate);
              await tx.staffingOverride.deleteMany({
                where: {
                  brandProcessId: changeInput.brandProcessId,
                  overrideType: 'SPECIFIC_DATE',
                  specificDate: overrideDate,
                },
              });
              await tx.staffingOverride.create({
                data: {
                  brandProcessId: changeInput.brandProcessId,
                  overrideType: 'SPECIFIC_DATE',
                  specificDate: overrideDate,
                  minStaff: Number(changeInput.minStaff),
                  reason:
                    changeInput.reason?.trim() || 'Peak requirement added via Mid-Month Change',
                },
              });
            } else {
              const targetBp = ctx.snapshot.brands
                .flatMap((b) => b.brandProcesses ?? [])
                .find((bp) => bp.id === changeInput.brandProcessId);
              const calPatch = changeInput.calendarType
                ? resolveCalendarConfig({
                    calendarType: changeInput.calendarType,
                    operatingWeekdays:
                      changeInput.operatingWeekdays ?? targetBp?.operatingWeekdays,
                    obeysPublicHolidays:
                      changeInput.obeysPublicHolidays !== undefined
                        ? changeInput.obeysPublicHolidays
                        : targetBp?.obeysPublicHolidays,
                  })
                : {};
              await tx.brandProcess.update({
                where: { id: changeInput.brandProcessId },
                data: {
                  ...(changeInput.minStaff !== undefined
                    ? { defaultMinStaff: Number(changeInput.minStaff) }
                    : {}),
                  ...calPatch,
                },
              });
            }
          }

          for (const entry of report.changedEntries) {
            await upsertRosterEntryInTx(tx, id, entry);
          }

          await replaceValidationInTx(
            tx,
            id,
            report.after,
            ctx.existing.status,
          );
        },
        { maxWait: 5000, timeout: 15000 },
      );

      return {
        roster: await hydrateRosterRun(id),
        changeReport: {
          changeType: report.changeType,
          affectedEmployee: report.affectedEmployee,
          affectedBrandProcess: report.affectedBrandProcess,
          affectedDates: report.affectedDates,
          untouchedEmployeesCount: report.untouchedEmployeesCount,
          delta: report.delta,
          resolvedConflicts: report.resolvedConflicts,
          introducedConflicts: report.introducedConflicts,
          deficitSlots: report.deficitSlots,
          absorbedSlots: report.absorbedSlots,
        },
      };
    },

    async getCoverOptions(id, { brandProcessId, date }) {
      const { existing, snapshot, entries } = await loadRunValidationContext(id);
      try {
        return findCoverCandidatesForSlot({
          year: existing.year,
          month: existing.month,
          entries,
          ...snapshot,
          brandProcessId,
          date,
        });
      } catch (err) {
        throw new AppError(
          400,
          err instanceof Error ? err.message : 'Unable to resolve cover options.',
        );
      }
    },

    async publishRun(id) {
      const validated = await runValidation(id);
      if (!validated.isPublishable || validated.summary.errorCount > 0) {
        throw new AppError(
          409,
          `Cannot publish ${validated.label}: ${validated.summary.errorCount} mandatory error(s) still remain.`,
          {
            errorCount: validated.summary.errorCount,
            byCategory: validated.summary.byCategory,
          },
        );
      }

      await prisma.rosterRun.update({
        where: { id },
        data: { status: 'PUBLISHED' },
      });

      return hydrateRosterRun(id);
    },

    async remove(id) {
      const existing = await prisma.rosterRun.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'Roster run not found.');
      }
      await prisma.rosterRun.delete({ where: { id } });
    },
  };
}
