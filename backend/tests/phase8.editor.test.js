import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { previewRosterEntryEdit } from '../src/engine/editor.js';
import { generateMonthlyRoster } from '../src/engine/generator.js';
import { AppError } from '../src/utils/errors.js';

function makeWorld() {
  const employees = [
    {
      id: 'e1',
      employeeCode: 'EMP-001',
      fullName: 'Aarav Mehta',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'e2',
      employeeCode: 'EMP-002',
      fullName: 'Priya Sharma',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
  ];

  const brands = [
    {
      id: 'b1',
      name: 'AuraBotanics',
      brandProcesses: [
        {
          id: 'bp1',
          brandId: 'b1',
          process: { id: 'p1', code: 'CS', name: 'Customer Support' },
          shift: {
            id: 's1',
            name: 'Day',
            startTime: '09:00',
            endTime: '18:00',
          },
          calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
          operatingWeekdays: [1, 2, 3, 4, 5, 6],
          obeysPublicHolidays: false,
          defaultMinStaff: 1,
          isActive: true,
          staffingOverrides: [],
        },
      ],
    },
    {
      id: 'b2',
      name: 'VoltGear',
      brandProcesses: [
        {
          id: 'bp2',
          brandId: 'b2',
          process: { id: 'p2', code: 'NDR', name: 'NDR Resolution' },
          shift: {
            id: 's2',
            name: 'Evening',
            startTime: '14:00',
            endTime: '23:00',
          },
          calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
          operatingWeekdays: [1, 2, 3, 4, 5, 6],
          obeysPublicHolidays: false,
          defaultMinStaff: 1,
          isActive: true,
          staffingOverrides: [],
        },
      ],
    },
  ];

  const assignments = [
    {
      id: 'a1',
      employeeId: 'e1',
      brandProcessId: 'bp1',
      assignmentRole: 'PRIMARY',
      isActive: true,
    },
    {
      id: 'a2',
      employeeId: 'e2',
      brandProcessId: 'bp2',
      assignmentRole: 'PRIMARY',
      isActive: true,
    },
  ];

  const generated = generateMonthlyRoster({
    year: 2026,
    month: 12,
    employees,
    brands,
    assignments,
    holidays: [],
    leavesAndCompOffs: [],
  });

  return {
    employees,
    brands,
    assignments,
    generated,
  };
}

describe('Phase 8 manual roster editing & real-time validation', () => {
  it('simulates edits in memory: flags gap on Weekly Off, resolves via cover, and detects overlapping shift cover', () => {
    const world = makeWorld();

    // Baseline Dec 2026 is 100% VALIDATED (both Sundays off, Monday-Saturday covered)
    expect(world.generated.status).toBe('VALIDATED');
    expect(world.generated.summary.errorCount).toBe(0);

    // 1. Switch Aarav (EMP-001) to WEEKLY_OFF on Tuesday 2026-12-08 -> creates AuraBotanics CS gap!
    const offPreview = previewRosterEntryEdit({
      year: 2026,
      month: 12,
      entries: world.generated.entries,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      edit: {
        employeeId: 'e1',
        date: '2026-12-08',
        dayStatus: 'WEEKLY_OFF',
        assignedBrandProcessIds: [],
        notes: 'Requested mid-week off',
      },
    });

    expect(offPreview.after.status).toBe('HAS_CONFLICTS');
    expect(offPreview.after.isPublishable).toBe(false);
    expect(offPreview.delta.errorCountDiff).toBeGreaterThanOrEqual(1);
    expect(offPreview.delta.coverageRateDiff).toBeLessThan(0);
    expect(
      offPreview.introducedConflicts.some(
        (c) =>
          c.category === 'UNCOVERED_PROCESS' &&
          c.brandProcessId === 'bp1' &&
          c.date === '2026-12-08',
      ),
    ).toBe(true);

    // Apply Aarav's Tuesday off into entries
    const entriesWithOff = world.generated.entries.map((e) =>
      e.employeeId === 'e1' && e.date === '2026-12-08'
        ? offPreview.proposedEntry
        : e,
    );

    // 2. Give Priya (EMP-002, who holds bp2 Evening shift) temporary cover on bp1 Day shift ->
    // Resolves UNCOVERED_PROCESS for AuraBotanics, while triggering INCOMPATIBLE_SHIFT overlap warning/error!
    const coverWithOverlapPreview = previewRosterEntryEdit({
      year: 2026,
      month: 12,
      entries: entriesWithOff,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      edit: {
        employeeId: 'e2',
        date: '2026-12-08',
        dayStatus: 'WORKING',
        assignedBrandProcessIds: ['bp2', 'bp1'],
        notes: 'Temporary cover',
      },
    });

    expect(
      coverWithOverlapPreview.resolvedConflicts.some(
        (c) =>
          c.category === 'UNCOVERED_PROCESS' && c.brandProcessId === 'bp1',
      ),
    ).toBe(true);
    expect(
      coverWithOverlapPreview.introducedConflicts.some(
        (c) => c.category === 'INCOMPATIBLE_SHIFT' && c.employeeId === 'e2',
      ),
    ).toBe(true);

    // 3. Reject out-of-month edit date
    expect(() =>
      previewRosterEntryEdit({
        year: 2026,
        month: 12,
        entries: world.generated.entries,
        employees: world.employees,
        brands: world.brands,
        assignments: world.assignments,
        holidays: [],
        leavesAndCompOffs: [],
        edit: {
          employeeId: 'e1',
          date: '2026-11-30',
          dayStatus: 'WORKING',
          assignedBrandProcessIds: ['bp1'],
        },
      }),
    ).toThrow(/does not belong/);
  });

  it('supports POST /preview-edit (non-mutating) and PATCH /entries (live re-validation & publish gate)', async () => {
    const world = makeWorld();
    // Give VoltGear same shift as AuraBotanics so backup cover cleanly heals 100% with 0 errors
    world.brands[1].brandProcesses[0].shift = world.brands[0].brandProcesses[0].shift;

    const runs = new Map();
    const runId = 'run_1';
    runs.set(runId, {
      id: runId,
      year: 2026,
      month: 12,
      label: world.generated.label,
      status: world.generated.status,
      isPublishable: world.generated.isPublishable,
      version: 1,
      entries: world.generated.entries.map((e, i) => ({
        id: `ent_${i}`,
        ...e,
        employee: world.employees.find((emp) => emp.id === e.employeeId),
      })),
      coverages: world.generated.coverages,
      conflicts: world.generated.conflicts,
      summary: world.generated.summary,
    });

    const rostersService = {
      list: async () => [...runs.values()],
      getById: async (id) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        return r;
      },
      generate: async () => runs.get(runId),
      validateRun: async (id) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        return r;
      },
      previewEdit: async (id, editInput) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        return previewRosterEntryEdit({
          year: r.year,
          month: r.month,
          entries: r.entries,
          employees: world.employees,
          brands: world.brands,
          assignments: world.assignments,
          holidays: [],
          leavesAndCompOffs: [],
          edit: { ...editInput, isManualOverride: true },
        });
      },
      updateEntry: async (id, editInput) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        const sim = previewRosterEntryEdit({
          year: r.year,
          month: r.month,
          entries: r.entries,
          employees: world.employees,
          brands: world.brands,
          assignments: world.assignments,
          holidays: [],
          leavesAndCompOffs: [],
          edit: { ...editInput, isManualOverride: true },
        });
        r.entries = r.entries.map((e) =>
          e.employeeId === editInput.employeeId && e.date === editInput.date
            ? { ...e, ...sim.proposedEntry }
            : e,
        );
        r.coverages = sim.after.coverages;
        r.conflicts = sim.after.conflicts;
        r.summary = sim.after.summary;
        r.isPublishable = sim.after.isPublishable;
        r.status = sim.after.status;
        return {
          roster: r,
          editImpact: {
            proposedEntry: sim.proposedEntry,
            delta: sim.delta,
            resolvedConflicts: sim.resolvedConflicts,
            introducedConflicts: sim.introducedConflicts,
          },
        };
      },
      publishRun: async (id) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        if (!r.isPublishable) {
          throw new AppError(409, 'Cannot publish while mandatory errors remain.');
        }
        r.status = 'PUBLISHED';
        return r;
      },
      remove: async () => {},
    };

    const app = createApp({
      frontendUrl: 'http://localhost:5173',
      checkDatabase: async () => true,
      services: {
        pods: { list: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => {} },
        employees: { list: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => {} },
        shifts: { list: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => {} },
        processes: { list: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => {} },
        brands: { list: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => {} },
        assignments: { list: async () => [], create: async () => ({}), bulkAssignBrand: async () => ({}), update: async () => ({}), remove: async () => {} },
        rosters: rostersService,
      },
    });

    // 1. Preview turning Aarav off on 2026-12-08 -> returns errors, stored run stays untouched!
    const previewRes = await request(app)
      .post(`/api/rosters/${runId}/preview-edit`)
      .send({
        employeeId: 'e1',
        date: '2026-12-08',
        dayStatus: 'WEEKLY_OFF',
        assignedBrandProcessIds: [],
      });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.delta.errorCountDiff).toBeGreaterThanOrEqual(1);
    expect(runs.get(runId).status).toBe('VALIDATED'); // Unchanged!

    // 2. Save Aarav's WEEKLY_OFF -> persisted & status becomes HAS_CONFLICTS; publish is 409 blocked
    const saveGap = await request(app)
      .patch(`/api/rosters/${runId}/entries`)
      .send({
        employeeId: 'e1',
        date: '2026-12-08',
        dayStatus: 'WEEKLY_OFF',
        assignedBrandProcessIds: [],
        notes: 'Sick leave swap',
      });
    expect(saveGap.status).toBe(200);
    expect(saveGap.body.data.roster.status).toBe('HAS_CONFLICTS');
    expect(saveGap.body.data.editImpact.introducedConflicts.length).toBeGreaterThanOrEqual(1);

    const blockedPub = await request(app).post(`/api/rosters/${runId}/publish`);
    expect(blockedPub.status).toBe(409);

    // 3. Assign Priya (e2) temporary cover on bp1 on 2026-12-08 -> fixes gap, 0 errors, publish succeeds!
    const saveFix = await request(app)
      .patch(`/api/rosters/${runId}/entries`)
      .send({
        employeeId: 'e2',
        date: '2026-12-08',
        dayStatus: 'WORKING',
        assignedBrandProcessIds: ['bp2', 'bp1'],
        notes: 'Covering Aarav off day',
      });
    expect(saveFix.status).toBe(200);
    expect(saveFix.body.data.roster.status).toBe('VALIDATED');
    expect(saveFix.body.data.roster.summary.errorCount).toBe(0);
    expect(
      saveFix.body.data.editImpact.resolvedConflicts.some(
        (c) => c.category === 'UNCOVERED_PROCESS' && c.date === '2026-12-08',
      ),
    ).toBe(true);

    const okPub = await request(app).post(`/api/rosters/${runId}/publish`);
    expect(okPub.status).toBe(200);
    expect(okPub.body.data.status).toBe('PUBLISHED');
  });
});
