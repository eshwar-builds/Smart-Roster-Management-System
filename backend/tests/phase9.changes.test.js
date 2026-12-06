import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  analyzeRosterChangeImpact,
  findCoverCandidatesForSlot,
} from '../src/engine/changes.js';
import { generateMonthlyRoster } from '../src/engine/generator.js';
import { AppError } from '../src/utils/errors.js';

function createChangeWorld() {
  const employees = [
    {
      id: 'emp_sole',
      employeeCode: 'EMP-001',
      fullName: 'Aarav Sole',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'emp_multi_a',
      employeeCode: 'EMP-002',
      fullName: 'Neha MultiA',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'emp_multi_b',
      employeeCode: 'EMP-003',
      fullName: 'Karan MultiB',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'emp_bench',
      employeeCode: 'EMP-004',
      fullName: 'Riya Bench',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'emp_clash',
      employeeCode: 'EMP-005',
      fullName: 'Vikram ClashShift',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'emp_flex_off',
      employeeCode: 'EMP-006',
      fullName: 'Tina FlexOff',
      isActive: true,
      weeklyOffMode: 'PREFERRED',
      weeklyOffCount: 1,
      preferredOffDays: [5], // Friday off (2026-12-11)
      maxConsecutiveWorkDays: 6,
    },
  ];

  const dayShift = {
    id: 'shift_day',
    name: 'Day',
    startTime: '09:00',
    endTime: '18:00',
  };
  const eveningShift = {
    id: 'shift_eve',
    name: 'Evening',
    startTime: '14:00',
    endTime: '23:00',
  };

  const brands = [
    {
      id: 'b_single',
      name: 'AuraBotanics',
      teamStructure: 'SINGLE_RESOURCE',
      brandProcesses: [
        {
          id: 'bp_single_cs',
          brandId: 'b_single',
          process: { id: 'p_cs', code: 'CS', name: 'Customer Support' },
          shift: dayShift,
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
      id: 'b_multi',
      name: 'VoltGear',
      teamStructure: 'MULTI_EMPLOYEE_SHARED',
      brandProcesses: [
        {
          id: 'bp_multi_cs',
          brandId: 'b_multi',
          process: { id: 'p_cs', code: 'CS', name: 'Customer Support' },
          shift: dayShift,
          calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
          operatingWeekdays: [1, 2, 3, 4, 5, 6],
          obeysPublicHolidays: false,
          defaultMinStaff: 1,
          isActive: true,
          staffingOverrides: [
            {
              id: 'ov_sat',
              overrideType: 'WEEKDAY',
              weekday: 6, // Saturday requires 2 staff
              specificDate: null,
              minStaff: 2,
              reason: 'Saturday peak',
            },
          ],
        },
      ],
    },
    {
      id: 'b_clash',
      name: 'NightBrand',
      teamStructure: 'SINGLE_RESOURCE',
      brandProcesses: [
        {
          id: 'bp_clash_ndr',
          brandId: 'b_clash',
          process: { id: 'p_ndr', code: 'NDR', name: 'NDR' },
          shift: eveningShift,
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
      employeeId: 'emp_sole',
      brandProcessId: 'bp_single_cs',
      assignmentRole: 'PRIMARY',
      isActive: true,
    },
    {
      id: 'a2',
      employeeId: 'emp_multi_a',
      brandProcessId: 'bp_multi_cs',
      assignmentRole: 'PRIMARY',
      isActive: true,
    },
    {
      id: 'a3',
      employeeId: 'emp_multi_b',
      brandProcessId: 'bp_multi_cs',
      assignmentRole: 'SHARED',
      isActive: true,
    },
    {
      id: 'a4',
      employeeId: 'emp_clash',
      brandProcessId: 'bp_clash_ndr',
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

describe('Phase 9 incremental change handling & coverage gap resolution', () => {
  it('flags exact single-resource gaps and evaluates multi-employee capacity (absorbed Friday vs. deficit Saturday)', () => {
    const world = createChangeWorld();
    expect(world.generated.status).toBe('VALIDATED');

    // Scenario A (REQ-F2): Single-resource Aarav (EMP-001) goes on PLANNED_LEAVE Dec 10–11
    const singleReport = analyzeRosterChangeImpact({
      year: 2026,
      month: 12,
      entries: world.generated.entries,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      change: {
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId: 'emp_sole',
        startDate: '2026-12-10',
        endDate: '2026-12-11',
        dayStatus: 'PLANNED_LEAVE',
        reason: 'Medical appointment',
      },
    });

    expect(singleReport.untouchedEmployeesCount).toBe(5);
    expect(singleReport.changedEntries).toHaveLength(2);
    expect(singleReport.absorbedSlots).toHaveLength(0);
    expect(singleReport.deficitSlots).toHaveLength(2);
    expect(singleReport.deficitSlots[0]).toMatchObject({
      date: '2026-12-10',
      brandName: 'AuraBotanics',
      processCode: 'CS',
      isSingleResourceBrand: true,
      coverageStatus: 'UNCOVERED',
    });
    // Top suggested candidates prioritize bench/free Riya Bench cleanly, excluding Vikram ClashShift
    expect(
      singleReport.deficitSlots[0].topCandidates.some(
        (c) => c.employeeId === 'emp_bench' && c.category === 'BENCH_AVAILABLE',
      ),
    ).toBe(true);
    expect(
      singleReport.deficitSlots[0].topCandidates.some(
        (c) => c.employeeId === 'emp_clash',
      ),
    ).toBe(false);

    // Scenario B (REQ-F3): Multi-employee Neha (EMP-002) leaves Fri Dec 11 (minStaff=1) + Sat Dec 12 (peak minStaff=2)
    const multiReport = analyzeRosterChangeImpact({
      year: 2026,
      month: 12,
      entries: world.generated.entries,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      change: {
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId: 'emp_multi_a',
        startDate: '2026-12-11',
        endDate: '2026-12-12',
        dayStatus: 'UNAVAILABLE',
        reason: 'Emergency absence',
      },
    });

    expect(multiReport.absorbedSlots).toHaveLength(1);
    expect(multiReport.absorbedSlots[0]).toMatchObject({
      date: '2026-12-11',
      brandName: 'VoltGear',
      requiredStaff: 1,
      remainingStaff: 1,
      status: 'ABSORBED_BY_TEAM',
    });
    expect(multiReport.deficitSlots).toHaveLength(1);
    expect(multiReport.deficitSlots[0]).toMatchObject({
      date: '2026-12-12',
      brandName: 'VoltGear',
      requiredStaff: 2,
      remainingStaff: 1,
      deficit: 1,
      coverageStatus: 'UNDERSTAFFED',
    });
  });

  it('ranks eligible cover candidates and excludes leave, fixed-off, and overlapping-shift employees', () => {
    const world = createChangeWorld();

    // Remove Aarav from Dec 11 manually to test findCoverCandidatesForSlot on Dec 11 (Friday)
    const editedEntries = world.generated.entries.map((e) =>
      e.employeeId === 'emp_sole' && e.date === '2026-12-11'
        ? { ...e, dayStatus: 'PLANNED_LEAVE', assignedBrandProcessIds: [] }
        : e,
    );

    const options = findCoverCandidatesForSlot({
      year: 2026,
      month: 12,
      entries: editedEntries,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      brandProcessId: 'bp_single_cs',
      date: '2026-12-11',
    });

    expect(options.target.deficit).toBe(1);
    // Riya Bench (BENCH_AVAILABLE) ranks ahead of compatible working staff and Flexible Off Swap (Tina)
    const eligibleIds = options.eligible.map((c) => c.employeeId);
    expect(eligibleIds[0]).toBe('emp_bench');
    expect(eligibleIds).toContain('emp_flex_off');
    const flexCand = options.eligible.find((c) => c.employeeId === 'emp_flex_off');
    expect(flexCand.category).toBe('FLEXIBLE_OFF_SWAP');

    // Vikram ClashShift and Aarav (PLANNED_LEAVE) are excluded with exact reasons
    expect(
      options.excludedSample.some(
        (ex) =>
          ex.employeeId === 'emp_clash' && ex.reason.includes('overlaps'),
      ),
    ).toBe(true);
    expect(
      options.excludedSample.some(
        (ex) =>
          ex.employeeId === 'emp_sole' && ex.reason.includes('PLANNED LEAVE'),
      ),
    ).toBe(true);
  });

  it('supports POST /change-impact, POST /apply-change, and GET /cover-options APIs without disturbing unaffected employees', async () => {
    const world = createChangeWorld();
    const runs = new Map();
    const leaves = [];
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
      previewChangeImpact: async (id, changeInput) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        return analyzeRosterChangeImpact({
          year: r.year,
          month: r.month,
          entries: r.entries,
          employees: world.employees,
          brands: world.brands,
          assignments: world.assignments,
          holidays: [],
          leavesAndCompOffs: leaves,
          change: changeInput,
        });
      },
      applyChangeImpact: async (id, changeInput) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        const report = analyzeRosterChangeImpact({
          year: r.year,
          month: r.month,
          entries: r.entries,
          employees: world.employees,
          brands: world.brands,
          assignments: world.assignments,
          holidays: [],
          leavesAndCompOffs: leaves,
          change: changeInput,
        });
        if (changeInput.createLeaveRecord) {
          leaves.push({
            id: 'leave_created',
            employeeId: changeInput.employeeId,
            type: 'PLANNED_LEAVE',
            status: 'APPROVED',
            startDate: changeInput.startDate,
            endDate: changeInput.endDate,
          });
        }
        const changedByKey = new Map(
          report.changedEntries.map((ce) => [`${ce.employeeId}:${ce.date}`, ce]),
        );
        r.entries = r.entries.map((e) => {
          const updated = changedByKey.get(`${e.employeeId}:${e.date}`);
          return updated ? { ...e, ...updated } : e;
        });
        r.coverages = report.after.coverages;
        r.conflicts = report.after.conflicts;
        r.summary = report.after.summary;
        r.isPublishable = report.after.isPublishable;
        r.status = report.after.status;
        return { roster: r, changeReport: report };
      },
      getCoverOptions: async (id, { brandProcessId, date }) => {
        const r = runs.get(id);
        if (!r) throw new AppError(404, 'Roster run not found.');
        return findCoverCandidatesForSlot({
          year: r.year,
          month: r.month,
          entries: r.entries,
          employees: world.employees,
          brands: world.brands,
          assignments: world.assignments,
          holidays: [],
          leavesAndCompOffs: leaves,
          brandProcessId,
          date,
        });
      },
      generate: async () => runs.get(runId),
      validateRun: async () => runs.get(runId),
      previewEdit: async () => ({}),
      updateEntry: async () => ({}),
      publishRun: async () => runs.get(runId),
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

    // Invalid date range -> 400
    const badRange = await request(app)
      .post(`/api/rosters/${runId}/change-impact`)
      .send({
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId: 'emp_sole',
        startDate: '2026-12-15',
        endDate: '2026-12-10',
        dayStatus: 'PLANNED_LEAVE',
      });
    expect(badRange.status).toBe(400);

    // Simulate non-mutating change impact for Neha Dec 11-12
    const impactRes = await request(app)
      .post(`/api/rosters/${runId}/change-impact`)
      .send({
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId: 'emp_multi_a',
        startDate: '2026-12-11',
        endDate: '2026-12-12',
        dayStatus: 'PLANNED_LEAVE',
      });
    expect(impactRes.status).toBe(200);
    expect(impactRes.body.data.absorbedSlots).toHaveLength(1);
    expect(impactRes.body.data.deficitSlots).toHaveLength(1);
    expect(runs.get(runId).status).toBe('VALIDATED'); // Untouched!

    // Apply change -> updates only Neha's Dec 11-12 and preserves Karan's entries untouched
    const karanBefore = runs
      .get(runId)
      .entries.find((e) => e.employeeId === 'emp_multi_b' && e.date === '2026-12-11');

    const applyRes = await request(app)
      .post(`/api/rosters/${runId}/apply-change`)
      .send({
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId: 'emp_multi_a',
        startDate: '2026-12-11',
        endDate: '2026-12-12',
        dayStatus: 'PLANNED_LEAVE',
        createLeaveRecord: true,
      });
    expect(applyRes.status).toBe(200);
    expect(applyRes.body.data.roster.status).toBe('HAS_CONFLICTS');
    expect(leaves).toHaveLength(1);

    const karanAfter = runs
      .get(runId)
      .entries.find((e) => e.employeeId === 'emp_multi_b' && e.date === '2026-12-11');
    expect(karanAfter.dayStatus).toBe(karanBefore.dayStatus);
    expect(karanAfter.isManualOverride).toBe(false); // Unaffected teammate!

    // Query cover options for the new Dec 12 Saturday gap
    const coverRes = await request(app).get(
      `/api/rosters/${runId}/cover-options?brandProcessId=bp_multi_cs&date=2026-12-12`,
    );
    expect(coverRes.status).toBe(200);
    expect(coverRes.body.data.eligible[0].employeeId).toBe('emp_bench');

    // Simulate non-mutating Brand Requirement change (peak staffing override on bp_single_cs)
    const brandImpactRes = await request(app)
      .post(`/api/rosters/${runId}/change-impact`)
      .send({
        changeType: 'BRAND_REQUIREMENT',
        brandProcessId: 'bp_single_cs',
        ruleScope: 'SPECIFIC_DATE',
        specificDate: '2026-12-11',
        minStaff: 2,
        reason: 'Flash sale peak',
      });
    expect(brandImpactRes.status).toBe(200);
    expect(brandImpactRes.body.data.affectedBrandProcess.brandName).toBe('AuraBotanics');
    expect(brandImpactRes.body.data.untouchedEmployeesCount).toBe(6);
    expect(brandImpactRes.body.data.deficitSlots).toHaveLength(1);
    expect(brandImpactRes.body.data.deficitSlots[0].deficit).toBe(1);
    expect(brandImpactRes.body.data.deficitSlots[0].topCandidates.length).toBeGreaterThan(0);
  });

  it('simulates BRAND_REQUIREMENT peak-day and whole-month rule changes without rebuilding unaffected employees', () => {
    const world = createChangeWorld();
    const roster = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
    });

    // Peak-day override on multi-employee process already staffed by 2 workers on Dec 11 -> absorbed cleanly!
    const multiAbsorbed = analyzeRosterChangeImpact({
      year: 2026,
      month: 12,
      entries: roster.entries,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      change: {
        changeType: 'BRAND_REQUIREMENT',
        brandProcessId: 'bp_multi_cs',
        ruleScope: 'SPECIFIC_DATE',
        specificDate: '2026-12-11',
        minStaff: 2,
        reason: 'Holiday sale check',
      },
    });
    expect(multiAbsorbed.untouchedEmployeesCount).toBe(6);
    expect(multiAbsorbed.deficitSlots).toHaveLength(0);
    expect(multiAbsorbed.absorbedSlots).toHaveLength(1);

    // Switching single-resource brand from Sundays-off to ALWAYS_365 flags the 4 Sundays in Dec 2026
    const always365Impact = analyzeRosterChangeImpact({
      year: 2026,
      month: 12,
      entries: roster.entries,
      employees: world.employees,
      brands: world.brands,
      assignments: world.assignments,
      holidays: [],
      leavesAndCompOffs: [],
      change: {
        changeType: 'BRAND_REQUIREMENT',
        brandProcessId: 'bp_single_cs',
        ruleScope: 'WHOLE_MONTH',
        minStaff: 1,
        calendarType: 'ALWAYS_365',
      },
    });
    expect(always365Impact.untouchedEmployeesCount).toBe(6);
    expect(always365Impact.deficitSlots).toHaveLength(4);
    expect(always365Impact.deficitSlots.map((s) => s.date)).toEqual([
      '2026-12-06',
      '2026-12-13',
      '2026-12-20',
      '2026-12-27',
    ]);
  });
});
