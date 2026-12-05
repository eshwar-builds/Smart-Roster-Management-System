import { generateMonthlyRoster } from '../engine/generator.js';
import { toIsoDate, toUtcDate } from '../utils/dateUtils.js';
import { AppError } from '../utils/errors.js';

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

  return {
    id: runRow.id,
    year: runRow.year,
    month: runRow.month,
    label: runRow.label,
    status: runRow.status,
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
      coverageRate:
        operatingCoverages.length > 0
          ? Math.round((coveredSlotCount / operatingCoverages.length) * 1000) / 10
          : 100,
    },
  };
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

  return {
    async list() {
      const runs = await prisma.rosterRun.findMany({
        include: {
          coverages: {
            select: { isOperatingDay: true, coverageStatus: true },
          },
          conflicts: {
            select: { severity: true },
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

        if (generated.coverages.length > 0) {
          await tx.rosterCoverage.createMany({
            data: generated.coverages.map((c) => ({
              rosterRunId: targetRunId,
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

        if (generated.conflicts.length > 0) {
          await tx.rosterConflict.createMany({
            data: generated.conflicts.map((cf) => ({
              rosterRunId: targetRunId,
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

        return targetRunId;
      },
      { maxWait: 5000, timeout: 15000 });

      return hydrateRosterRun(runId);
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
