import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { buildMonthDates, generateMonthlyRoster } from '../src/engine/generator.js';
import { validateRoster } from '../src/engine/validator.js';
import { AppError } from '../src/utils/errors.js';

function makeWorkingMonthEntries(employeeId, year, month, assignedBrandProcessIds = []) {
  return buildMonthDates(year, month).map((d) => ({
    employeeId,
    date: d.date,
    dayStatus: 'WORKING',
    assignedBrandProcessIds,
    isManualOverride: false,
    notes: null,
  }));
}

function makeBrand({
  brandId = 'b1',
  brandName = 'AuraBotanics',
  bpId = 'bp1',
  code = 'CS',
  name = 'Customer Support',
  shift = null,
  defaultMinStaff = 1,
}) {
  return {
    id: brandId,
    name: brandName,
    brandProcesses: [
      {
        id: bpId,
        brandId,
        process: { code, name },
        shift,
        calendarType: 'ALWAYS_365',
        operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
        obeysPublicHolidays: false,
        defaultMinStaff,
        isActive: true,
        staffingOverrides: [],
      },
    ],
  };
}

describe('Phase 6 mandatory constraint validation & conflict detection engine', () => {
  it('flags UNCOVERED_PROCESS, UNDERSTAFFED_PROCESS, OFF_LEAVE_CONFLICT, and MULTI_BRAND_CASCADE', () => {
    const emp1 = {
      id: 'e1',
      employeeCode: 'EMP-001',
      fullName: 'Riya Sharma',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    };
    const emp2 = {
      id: 'e2',
      employeeCode: 'EMP-002',
      fullName: 'Karan Mehta',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [6],
      maxConsecutiveWorkDays: 6,
    };

    const brandA = makeBrand({
      brandId: 'b1',
      brandName: 'Aura',
      bpId: 'bp1',
      code: 'CS',
      defaultMinStaff: 1,
    });
    const brandB = makeBrand({
      brandId: 'b2',
      brandName: 'VoltGear',
      bpId: 'bp2',
      code: 'NDR',
      defaultMinStaff: 2,
    });

    const entries = [
      ...makeWorkingMonthEntries('e1', 2026, 12, ['bp1', 'bp2']).map((e) =>
        e.date === '2026-12-10'
          ? { ...e, dayStatus: 'PLANNED_LEAVE', assignedBrandProcessIds: [] }
          : e,
      ),
      ...makeWorkingMonthEntries('e2', 2026, 12, ['bp2']),
    ];

    const result = validateRoster({
      year: 2026,
      month: 12,
      entries,
      employees: [emp1, emp2],
      brands: [brandA, brandB],
      assignments: [
        { id: 'a1', employeeId: 'e1', brandProcessId: 'bp1', isActive: true },
        { id: 'a2', employeeId: 'e1', brandProcessId: 'bp2', isActive: true },
        { id: 'a3', employeeId: 'e2', brandProcessId: 'bp2', isActive: true },
      ],
      holidays: [],
      leavesAndCompOffs: [
        {
          id: 'l1',
          employeeId: 'e1',
          type: 'PLANNED_LEAVE',
          status: 'APPROVED',
          startDate: '2026-12-10',
          endDate: '2026-12-10',
        },
      ],
    });

    expect(result.status).toBe('HAS_CONFLICTS');
    expect(result.isPublishable).toBe(false);
    expect(
      result.conflicts.some(
        (c) =>
          c.category === 'UNCOVERED_PROCESS' &&
          c.brandProcessId === 'bp1' &&
          c.date === '2026-12-10',
      ),
    ).toBe(true);
    expect(
      result.conflicts.some(
        (c) =>
          c.category === 'UNDERSTAFFED_PROCESS' &&
          c.brandProcessId === 'bp2' &&
          c.date === '2026-12-10',
      ),
    ).toBe(true);
    expect(
      result.conflicts.some(
        (c) =>
          c.category === 'OFF_LEAVE_CONFLICT' &&
          c.employeeId === 'e1' &&
          c.date === '2026-12-10',
      ),
    ).toBe(true);
    expect(
      result.conflicts.some(
        (c) =>
          c.category === 'MULTI_BRAND_CASCADE' &&
          c.employeeId === 'e1' &&
          c.date === '2026-12-10',
      ),
    ).toBe(true);
    expect(result.summary.byCategory.UNCOVERED_PROCESS).toBeGreaterThanOrEqual(1);
    expect(result.summary.byCategory.UNDERSTAFFED_PROCESS).toBeGreaterThanOrEqual(1);
    expect(result.summary.byCategory.MULTI_BRAND_CASCADE).toBeGreaterThanOrEqual(1);
  });

  it('flags WORKLOAD_OVERLOAD (inactiveFrom & approved leave), OFF_LEAVE_CONFLICT (Fixed day worked), and INCOMPATIBLE_SHIFT', () => {
    const emp = {
      id: 'e1',
      employeeCode: 'EMP-001',
      fullName: 'Vikram Singh',
      isActive: false,
      inactiveFrom: '2026-12-20',
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0], // Sunday fixed
      maxConsecutiveWorkDays: 6,
    };

    const brandA = makeBrand({
      brandId: 'b1',
      brandName: 'BrandA',
      bpId: 'bp1',
      code: 'CS',
      shift: { id: 's1', name: 'Day', startTime: '09:00', endTime: '18:00' },
      defaultMinStaff: 1,
    });
    const brandB = makeBrand({
      brandId: 'b2',
      brandName: 'BrandB',
      bpId: 'bp2',
      code: 'NDR',
      shift: { id: 's2', name: 'Afternoon', startTime: '14:00', endTime: '23:00' },
      defaultMinStaff: 1,
    });

    // Deliberately mark EVERY day WORKING even on Sunday fixed off, Dec 10 leave, and Dec 20+ inactive
    const entries = makeWorkingMonthEntries('e1', 2026, 12, ['bp1', 'bp2']);

    const result = validateRoster({
      year: 2026,
      month: 12,
      entries,
      employees: [emp],
      brands: [brandA, brandB],
      assignments: [
        { id: 'a1', employeeId: 'e1', brandProcessId: 'bp1', isActive: true },
        { id: 'a2', employeeId: 'e1', brandProcessId: 'bp2', isActive: true },
      ],
      holidays: [],
      leavesAndCompOffs: [
        {
          id: 'l1',
          employeeId: 'e1',
          type: 'PLANNED_LEAVE',
          status: 'APPROVED',
          startDate: '2026-12-10',
          endDate: '2026-12-10',
        },
      ],
    });

    expect(result.isPublishable).toBe(false);
    // Worked during inactiveFrom >= 2026-12-20
    expect(
      result.conflicts.some(
        (c) => c.category === 'WORKLOAD_OVERLOAD' && c.date === '2026-12-20',
      ),
    ).toBe(true);
    // Worked during approved leave on 2026-12-10
    expect(
      result.conflicts.some(
        (c) => c.category === 'WORKLOAD_OVERLOAD' && c.date === '2026-12-10',
      ),
    ).toBe(true);
    // Worked on mandatory Fixed Sunday (e.g., 2026-12-06)
    expect(
      result.conflicts.some(
        (c) => c.category === 'OFF_LEAVE_CONFLICT' && c.date === '2026-12-06',
      ),
    ).toBe(true);
    // Overlapping Day + Afternoon shifts
    expect(result.summary.byCategory.INCOMPATIBLE_SHIFT).toBeGreaterThanOrEqual(1);
    // Worked all 31 days -> streak & weekly off warnings also detected
    expect(result.summary.byCategory.CONSECUTIVE_DAYS_EXCEEDED).toBeGreaterThanOrEqual(1);
    expect(result.summary.byCategory.PREFERENCE_OVERRIDDEN).toBeGreaterThanOrEqual(1);
  });

  it('allows publishing with soft WARNINGs when errorCount === 0, and blocks publishing with 409 when ERRORs exist', async () => {
    const empFlex = {
      id: 'emp_flex',
      employeeCode: 'EMP-001',
      fullName: 'Vikram',
      isActive: true,
      inactiveFrom: null,
      weeklyOffMode: 'PREFERRED',
      weeklyOffCount: 1,
      preferredOffDays: [4], // Thursday preferred
      maxConsecutiveWorkDays: 10,
    };
    const empBackup = {
      id: 'emp_bkp',
      employeeCode: 'EMP-002',
      fullName: 'Backup Bob',
      isActive: true,
      inactiveFrom: null,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 10,
    };
    const brand = makeBrand({
      brandId: 'b1',
      brandName: 'Aura',
      bpId: 'bp1',
      code: 'CS',
      defaultMinStaff: 1,
    });
    const assignments = [
      { id: 'a1', employeeId: 'emp_flex', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
      { id: 'a2', employeeId: 'emp_bkp', brandProcessId: 'bp1', assignmentRole: 'BACKUP', isActive: true },
    ];
    const leaves = [];

    let seq = 1;
    const runs = new Map();

    const statefulRosterService = {
      list: async () => [...runs.values()],
      getById: async (id) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        return r;
      },
      generate: async ({ year, month }) => {
        const gen = generateMonthlyRoster({
          year,
          month,
          employees: [empFlex, empBackup],
          brands: [brand],
          assignments,
          holidays: [],
          leavesAndCompOffs: leaves,
        });
        const id = `run_${seq++}`;
        const stored = {
          id,
          year,
          month,
          label: gen.label,
          status: gen.status,
          isPublishable: gen.isPublishable,
          version: 1,
          entries: gen.entries,
          coverages: gen.coverages,
          conflicts: gen.conflicts,
          summary: gen.summary,
        };
        runs.set(id, stored);
        return stored;
      },
      validateRun: async (id) => {
        const existing = runs.get(id);
        if (!existing) throw new AppError(404, 'Roster run not found.');
        const val = validateRoster({
          year: existing.year,
          month: existing.month,
          entries: existing.entries,
          employees: [empFlex, empBackup],
          brands: [brand],
          assignments,
          holidays: [],
          leavesAndCompOffs: leaves,
        });
        existing.coverages = val.coverages;
        existing.conflicts = val.conflicts;
        existing.summary = val.summary;
        existing.isPublishable = val.isPublishable;
        existing.status =
          existing.status === 'PUBLISHED' && val.isPublishable
            ? 'PUBLISHED'
            : val.status;
        return existing;
      },
      publishRun: async (id) => {
        const validated = await statefulRosterService.validateRun(id);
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
        validated.status = 'PUBLISHED';
        return validated;
      },
      remove: async (id) => {
        if (!runs.delete(id)) throw new AppError(404, 'Roster run not found.');
      },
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
        rosters: statefulRosterService,
      },
    });

    // 1. Clean roster -> VALIDATED & publishable (0 errors, even with any soft warnings)
    const genRes = await request(app)
      .post('/api/rosters/generate')
      .send({ year: 2026, month: 12 });
    expect(genRes.status).toBe(201);
    const runId = genRes.body.data.id;
    expect(genRes.body.data.status).toBe('VALIDATED');
    expect(genRes.body.data.isPublishable).toBe(true);

    // 2. Publish succeeds -> status becomes PUBLISHED
    const pubOk = await request(app).post(`/api/rosters/${runId}/publish`);
    expect(pubOk.status).toBe(200);
    expect(pubOk.body.data.status).toBe('PUBLISHED');

    // 3. New post-generation Approved Leave is added for Vikram on 2026-12-15
    leaves.push({
      id: 'late_leave',
      employeeId: 'emp_flex',
      type: 'PLANNED_LEAVE',
      status: 'APPROVED',
      startDate: '2026-12-15',
      endDate: '2026-12-15',
    });

    // Re-validate immediately detects the overlap against live operations data!
    const revalRes = await request(app).post(`/api/rosters/${runId}/validate`);
    expect(revalRes.status).toBe(200);
    expect(revalRes.body.data.status).toBe('HAS_CONFLICTS');
    expect(revalRes.body.data.isPublishable).toBe(false);
    expect(revalRes.body.data.summary.errorCount).toBeGreaterThanOrEqual(1);
    expect(revalRes.body.data.summary.byCategory.WORKLOAD_OVERLOAD).toBe(1);

    // 4. Attempting to publish while errors exist returns 409 conflict
    const pubBlocked = await request(app).post(`/api/rosters/${runId}/publish`);
    expect(pubBlocked.status).toBe(409);
    expect(pubBlocked.body.error).toContain('mandatory error');
    expect(pubBlocked.body.details.errorCount).toBeGreaterThanOrEqual(1);
  });
});
