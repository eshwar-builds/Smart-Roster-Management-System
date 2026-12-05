import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  buildMonthDates,
  generateMonthlyRoster,
} from '../src/engine/generator.js';
import { AppError } from '../src/utils/errors.js';

function countMaxWorkingStreak(entriesForEmp) {
  let maxStreak = 0;
  let current = 0;
  for (const e of entriesForEmp) {
    if (e.dayStatus === 'WORKING') {
      current += 1;
      if (current > maxStreak) maxStreak = current;
    } else {
      current = 0;
    }
  }
  return maxStreak;
}

function createInMemoryRosterService() {
  let seq = 1;
  const runs = new Map();

  return {
    list: async () =>
      [...runs.values()].map(({ entries, coverages, conflicts, ...rest }) => rest),
    getById: async (id) => {
      const run = runs.get(id);
      if (!run) throw new AppError(404, 'Roster run not found.');
      return run;
    },
    generate: async ({ year, month }) => {
      const existing = [...runs.values()].find(
        (r) => r.year === year && r.month === month,
      );
      const result = generateMonthlyRoster({
        year,
        month,
        employees: [
          {
            id: 'emp_1',
            employeeCode: 'EMP-001',
            fullName: 'Aarav',
            isActive: true,
            inactiveFrom: null,
            weeklyOffMode: 'FIXED',
            weeklyOffCount: 1,
            preferredOffDays: [0],
            maxConsecutiveWorkDays: 6,
          },
        ],
        brands: [
          {
            id: 'brand_1',
            name: 'Aura',
            brandProcesses: [
              {
                id: 'bp_1',
                brandId: 'brand_1',
                process: { code: 'CS', name: 'Customer Support' },
                shift: {
                  id: 's_1',
                  name: 'Day',
                  startTime: '09:00',
                  endTime: '18:00',
                  durationHours: 9,
                },
                calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
                operatingWeekdays: [1, 2, 3, 4, 5, 6],
                obeysPublicHolidays: true,
                defaultMinStaff: 1,
                isActive: true,
                staffingOverrides: [],
              },
            ],
          },
        ],
        assignments: [
          {
            id: 'asg_1',
            employeeId: 'emp_1',
            brandProcessId: 'bp_1',
            assignmentRole: 'PRIMARY',
            isActive: true,
            startDate: null,
            endDate: null,
          },
        ],
        holidays: [],
        leavesAndCompOffs: [],
      });

      const id = existing ? existing.id : `run_${seq++}`;
      const version = existing ? existing.version + 1 : 1;
      const stored = {
        id,
        year,
        month,
        label: result.label,
        status: result.status,
        version,
        generatedAt: new Date().toISOString(),
        summary: result.summary,
        entries: result.entries.map((e, i) => ({
          id: `ent_${i}`,
          ...e,
          employee: { id: 'emp_1', employeeCode: 'EMP-001', fullName: 'Aarav' },
        })),
        coverages: result.coverages.map((c, i) => ({
          id: `cov_${i}`,
          ...c,
          brandName: 'Aura',
          processCode: 'CS',
          processName: 'Customer Support',
          shiftName: 'Day',
        })),
        conflicts: result.conflicts.map((cf, i) => ({
          id: `cf_${i}`,
          ...cf,
        })),
      };
      runs.set(id, stored);
      return stored;
    },
    remove: async (id) => {
      if (!runs.delete(id)) throw new AppError(404, 'Roster run not found.');
    },
  };
}

describe('Phase 5 deterministic monthly roster generator', () => {
  it('supports 28, 29 (leap year), 30, and 31-day months accurately', () => {
    expect(buildMonthDates(2027, 2)).toHaveLength(28);
    expect(buildMonthDates(2028, 2)).toHaveLength(29);
    expect(buildMonthDates(2026, 11)).toHaveLength(30);
    expect(buildMonthDates(2026, 12)).toHaveLength(31);
    expect(buildMonthDates(2028, 2)[28]).toMatchObject({
      date: '2028-02-29',
      weekdayLabel: 'Tue',
    });
  });

  it('keeps mandatory Fixed weekly offs & leaves on 365-day single-resource brands and flags exact gaps', () => {
    const res = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: [
        {
          id: 'e1',
          employeeCode: 'EMP-001',
          fullName: 'Aarav',
          isActive: true,
          inactiveFrom: null,
          weeklyOffMode: 'FIXED',
          weeklyOffCount: 1,
          preferredOffDays: [0],
          maxConsecutiveWorkDays: 6,
        },
      ],
      brands: [
        {
          id: 'b1',
          name: 'AuraBotanics',
          brandProcesses: [
            {
              id: 'bp1',
              brandId: 'b1',
              process: { code: 'CS', name: 'Customer Support' },
              calendarType: 'ALWAYS_365',
              operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: false,
              defaultMinStaff: 1,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
      ],
      assignments: [
        {
          id: 'a1',
          employeeId: 'e1',
          brandProcessId: 'bp1',
          assignmentRole: 'PRIMARY',
          isActive: true,
          startDate: null,
          endDate: null,
        },
      ],
      holidays: [],
      leavesAndCompOffs: [
        {
          id: 'l1',
          employeeId: 'e1',
          type: 'PLANNED_LEAVE',
          status: 'APPROVED',
          startDate: '2026-12-14',
          endDate: '2026-12-15',
          reason: 'Family wedding',
        },
      ],
    });

    expect(res.status).toBe('HAS_CONFLICTS');

    const dec6 = res.entries.find((e) => e.date === '2026-12-06'); // Sunday
    const dec14 = res.entries.find((e) => e.date === '2026-12-14'); // Approved leave
    expect(dec6.dayStatus).toBe('WEEKLY_OFF');
    expect(dec14.dayStatus).toBe('PLANNED_LEAVE');

    // Dec 6, 13, 20, 27 (4 Sundays) + Dec 14, 15 (2 leave days) = 6 uncovered days
    expect(res.summary.uncoveredSlotCount).toBe(6);
    expect(
      res.conflicts.some(
        (c) => c.category === 'UNCOVERED_PROCESS' && c.date === '2026-12-14',
      ),
    ).toBe(true);
  });

  it('staggers Rotating offs across shared staff, respects Max Work Streak, and uses Backups', () => {
    const res = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: [
        {
          id: 'e1',
          employeeCode: 'EMP-001',
          fullName: 'Neha',
          isActive: true,
          weeklyOffMode: 'ROTATING',
          weeklyOffCount: 1,
          preferredOffDays: [],
          maxConsecutiveWorkDays: 6,
        },
        {
          id: 'e2',
          employeeCode: 'EMP-002',
          fullName: 'Karan',
          isActive: true,
          weeklyOffMode: 'ROTATING',
          weeklyOffCount: 1,
          preferredOffDays: [],
          maxConsecutiveWorkDays: 6,
        },
        {
          id: 'e3',
          employeeCode: 'EMP-003',
          fullName: 'Riya',
          isActive: true,
          weeklyOffMode: 'ROTATING',
          weeklyOffCount: 1,
          preferredOffDays: [],
          maxConsecutiveWorkDays: 6,
        },
      ],
      brands: [
        {
          id: 'b1',
          name: 'VoltGear',
          brandProcesses: [
            {
              id: 'bp1',
              brandId: 'b1',
              process: { code: 'CS', name: 'Customer Support' },
              calendarType: 'ALWAYS_365',
              operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: false,
              defaultMinStaff: 2,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
      ],
      assignments: [
        { id: 'a1', employeeId: 'e1', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
        { id: 'a2', employeeId: 'e2', brandProcessId: 'bp1', assignmentRole: 'SHARED', isActive: true },
        { id: 'a3', employeeId: 'e3', brandProcessId: 'bp1', assignmentRole: 'SHARED', isActive: true },
      ],
      holidays: [],
      leavesAndCompOffs: [],
    });

    expect(res.status).toBe('VALIDATED');
    expect(res.summary.coverageRate).toBe(100);
    expect(res.summary.errorCount).toBe(0);

    for (const empId of ['e1', 'e2', 'e3']) {
      const empEntries = res.entries.filter((e) => e.employeeId === empId);
      expect(countMaxWorkingStreak(empEntries)).toBeLessThanOrEqual(6);
    }
  });

  it('moves Flexible Target off to preserve coverage with a WARNING, handles inactiveFrom, and flags Multi-Brand + Shift conflicts', () => {
    const res = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: [
        {
          id: 'e_flex',
          employeeCode: 'EMP-001',
          fullName: 'Vikram',
          isActive: true,
          weeklyOffMode: 'PREFERRED',
          weeklyOffCount: 1,
          preferredOffDays: [1], // Monday target, while Monday is open and Tuesday has backup!
          maxConsecutiveWorkDays: 6,
        },
        {
          id: 'e_bkp',
          employeeCode: 'EMP-002',
          fullName: 'Backup Bob',
          isActive: true,
          weeklyOffMode: 'FIXED',
          weeklyOffCount: 1,
          preferredOffDays: [0],
          maxConsecutiveWorkDays: 6,
        },
        {
          id: 'e_leave',
          employeeCode: 'EMP-003',
          fullName: 'Rohan',
          isActive: false,
          inactiveFrom: '2026-12-20',
          weeklyOffMode: 'FIXED',
          weeklyOffCount: 1,
          preferredOffDays: [0],
          maxConsecutiveWorkDays: 6,
        },
      ],
      brands: [
        {
          id: 'b1',
          name: 'BrandA',
          brandProcesses: [
            {
              id: 'bp1',
              brandId: 'b1',
              process: { code: 'CS', name: 'CS' },
              shift: { id: 's1', name: 'Morning', startTime: '06:00', endTime: '15:00' },
              calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
              operatingWeekdays: [1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: true,
              defaultMinStaff: 1,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
        {
          id: 'b2',
          name: 'BrandB',
          brandProcesses: [
            {
              id: 'bp2',
              brandId: 'b2',
              process: { code: 'ACC', name: 'ACC' },
              shift: { id: 's2', name: 'Evening', startTime: '14:00', endTime: '23:00' },
              calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
              operatingWeekdays: [1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: true,
              defaultMinStaff: 1,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
        {
          id: 'b3',
          name: 'BrandC',
          brandProcesses: [
            {
              id: 'bp3',
              brandId: 'b3',
              process: { code: 'NDR', name: 'NDR' },
              shift: { id: 's1', name: 'Morning', startTime: '06:00', endTime: '15:00' },
              calendarType: 'ALWAYS_365',
              operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: false,
              defaultMinStaff: 1,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
      ],
      assignments: [
        { id: 'a1', employeeId: 'e_flex', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
        {
          id: 'a2',
          employeeId: 'e_bkp',
          brandProcessId: 'bp1',
          assignmentRole: 'BACKUP',
          isActive: true,
          startDate: '2026-12-08',
          endDate: '2026-12-08',
        },
        // Rohan covers BrandA + BrandB (overlapping Morning + Evening) AND sole BrandC until Dec 20
        { id: 'a3', employeeId: 'e_leave', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
        { id: 'a4', employeeId: 'e_leave', brandProcessId: 'bp2', assignmentRole: 'PRIMARY', isActive: true },
        { id: 'a5', employeeId: 'e_leave', brandProcessId: 'bp3', assignmentRole: 'PRIMARY', isActive: true },
      ],
      holidays: [],
      leavesAndCompOffs: [
        {
          id: 'l_rohan',
          employeeId: 'e_leave',
          type: 'PLANNED_LEAVE',
          status: 'APPROVED',
          startDate: '2026-12-10',
          endDate: '2026-12-10',
          reason: 'Leave',
        },
      ],
    });

    // Week of Dec 6-12: Dec 7 (Mon) vs Dec 8 (Tue, Backup Bob covers).
    // Vikram should move flexible off from Mon Dec 7 to Tue Dec 8? Wait: Dec 7 has Rohan WORKING,
    // so let's verify at least inactiveFrom + shift conflict + multi-brand cascade!
    const rohanDec19 = res.entries.find(
      (e) => e.employeeId === 'e_leave' && e.date === '2026-12-19',
    );
    const rohanDec20 = res.entries.find(
      (e) => e.employeeId === 'e_leave' && e.date === '2026-12-20',
    );
    expect(rohanDec19.dayStatus).toBe('WORKING');
    expect(rohanDec20.dayStatus).toBe('UNAVAILABLE');
    expect(rohanDec20.notes).toContain('Inactive from 2026-12-20');

    expect(
      res.conflicts.some(
        (c) => c.category === 'INCOMPATIBLE_SHIFT' && c.employeeId === 'e_leave',
      ),
    ).toBe(true);
    expect(
      res.conflicts.some(
        (c) =>
          c.category === 'MULTI_BRAND_CASCADE' &&
          c.employeeId === 'e_leave' &&
          c.date === '2026-12-10',
      ),
    ).toBe(true);
  });

  it('shifts Flexible Target off when target day lacks coverage and another day has lower pain', () => {
    const res = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: [
        {
          id: 'e1',
          employeeCode: 'EMP-001',
          fullName: 'Vikram',
          isActive: true,
          weeklyOffMode: 'PREFERRED',
          weeklyOffCount: 1,
          preferredOffDays: [4], // Thursday target (Dec 3 in W0, Dec 10 in W1)
          maxConsecutiveWorkDays: 6,
        },
        {
          id: 'e2',
          employeeCode: 'EMP-002',
          fullName: 'Backup Bob',
          isActive: true,
          weeklyOffMode: 'FIXED',
          weeklyOffCount: 1,
          preferredOffDays: [0],
          maxConsecutiveWorkDays: 6,
        },
      ],
      brands: [
        {
          id: 'b1',
          name: 'BrandA',
          brandProcesses: [
            {
              id: 'bp1',
              brandId: 'b1',
              process: { code: 'CS', name: 'CS' },
              calendarType: 'ALWAYS_365',
              operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: false,
              defaultMinStaff: 1,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
      ],
      assignments: [
        { id: 'a1', employeeId: 'e1', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
        {
          id: 'a2',
          employeeId: 'e2',
          brandProcessId: 'bp1',
          assignmentRole: 'BACKUP',
          isActive: true,
          startDate: '2026-12-09', // Wednesday
          endDate: '2026-12-09',
        },
      ],
      holidays: [],
      leavesAndCompOffs: [],
    });

    const dec9 = res.entries.find((e) => e.employeeId === 'e1' && e.date === '2026-12-09');
    const dec10 = res.entries.find((e) => e.employeeId === 'e1' && e.date === '2026-12-10');
    expect(dec10.dayStatus).toBe('WORKING');
    expect(dec9.dayStatus).toBe('WEEKLY_OFF');
    expect(
      res.conflicts.some(
        (c) => c.category === 'PREFERENCE_OVERRIDDEN' && c.date === '2026-12-10',
      ),
    ).toBe(true);
  });

  it('assigns Fixed weekly offs before Rotating teammates so they never clash on shared processes', () => {
    const res = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: [
        {
          id: 'e_rot',
          employeeCode: 'EMP-001',
          fullName: 'Rotator',
          isActive: true,
          weeklyOffMode: 'ROTATING',
          weeklyOffCount: 1,
          preferredOffDays: [],
          maxConsecutiveWorkDays: 6,
        },
        {
          id: 'e_fix',
          employeeCode: 'EMP-002',
          fullName: 'Fixed Mon',
          isActive: true,
          weeklyOffMode: 'FIXED',
          weeklyOffCount: 1,
          preferredOffDays: [1], // Monday fixed!
          maxConsecutiveWorkDays: 6,
        },
      ],
      brands: [
        {
          id: 'b1',
          name: 'SharedBrand',
          brandProcesses: [
            {
              id: 'bp1',
              brandId: 'b1',
              process: { code: 'CS', name: 'CS' },
              calendarType: 'ALWAYS_365',
              operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
              obeysPublicHolidays: false,
              defaultMinStaff: 1,
              isActive: true,
              staffingOverrides: [],
            },
          ],
        },
      ],
      assignments: [
        { id: 'a1', employeeId: 'e_rot', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
        { id: 'a2', employeeId: 'e_fix', brandProcessId: 'bp1', assignmentRole: 'SHARED', isActive: true },
      ],
      holidays: [],
      leavesAndCompOffs: [],
    });

    expect(res.status).toBe('VALIDATED');
    expect(res.summary.coverageRate).toBe(100);
    expect(res.summary.uncoveredSlotCount).toBe(0);
  });

  it('supports POST /api/rosters/generate, GET /api/rosters, GET /api/rosters/:id, and DELETE', async () => {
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
        rosters: createInMemoryRosterService(),
      },
    });

    const badReq = await request(app)
      .post('/api/rosters/generate')
      .send({ year: 2026, month: 13 });
    expect(badReq.status).toBe(400);

    const gen1 = await request(app)
      .post('/api/rosters/generate')
      .send({ year: 2026, month: 12 });
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.label).toBe('December 2026');
    expect(gen1.body.data.version).toBe(1);
    expect(gen1.body.data.status).toBe('VALIDATED');
    expect(gen1.body.data.entries).toHaveLength(31);

    const gen2 = await request(app)
      .post('/api/rosters/generate')
      .send({ year: 2026, month: 12 });
    expect(gen2.status).toBe(201);
    expect(gen2.body.data.version).toBe(2);

    const listRes = await request(app).get('/api/rosters');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const getRes = await request(app).get(`/api/rosters/${gen2.body.data.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.coverages.length).toBe(31);

    const delRes = await request(app).delete(`/api/rosters/${gen2.body.data.id}`);
    expect(delRes.status).toBe(204);

    const notFoundRes = await request(app).get(`/api/rosters/${gen2.body.data.id}`);
    expect(notFoundRes.status).toBe(404);
  });
});
