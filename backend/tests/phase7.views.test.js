import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ROSTER_VIEW_LEVELS } from '../src/engine/constants.js';
import { generateMonthlyRoster } from '../src/engine/generator.js';
import { buildRosterViews } from '../src/engine/views.js';
import { AppError } from '../src/utils/errors.js';

function createFixtureWorld() {
  const pods = [
    {
      id: 'pod_1',
      name: 'Pod Alpha',
      description: 'Core D2C accounts',
      podLead: { id: 'e1', employeeCode: 'EMP-001', fullName: 'Neha Verma' },
    },
    {
      id: 'pod_empty',
      name: 'Pod Expansion',
      description: 'Empty bench pod',
      podLead: null,
    },
  ];

  const employees = [
    {
      id: 'e1',
      employeeCode: 'EMP-001',
      fullName: 'Neha Verma',
      role: 'POD_LEAD',
      podId: 'pod_1',
      pod: { id: 'pod_1', name: 'Pod Alpha' },
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'e2',
      employeeCode: 'EMP-002',
      fullName: 'Arjun Nair',
      role: 'AGENT',
      podId: 'pod_1',
      pod: { id: 'pod_1', name: 'Pod Alpha' },
      isActive: true,
      weeklyOffMode: 'ROTATING',
      weeklyOffCount: 1,
      preferredOffDays: [],
      maxConsecutiveWorkDays: 6,
    },
    {
      id: 'e3',
      employeeCode: 'EMP-003',
      fullName: 'Mira Das',
      role: 'AGENT',
      podId: null,
      pod: null,
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    },
  ];

  const processes = [
    { id: 'proc_cs', code: 'CS', name: 'Customer Support' },
    { id: 'proc_ndr', code: 'NDR', name: 'NDR Resolution' },
  ];

  const brands = [
    {
      id: 'b1',
      name: 'AuraBotanics',
      teamStructure: 'SINGLE_RESOURCE',
      brandProcesses: [
        {
          id: 'bp1',
          brandId: 'b1',
          processId: 'proc_cs',
          process: processes[0],
          shift: { id: 's1', name: 'Day', startTime: '09:00', endTime: '18:00' },
          calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF',
          operatingWeekdays: [1, 2, 3, 4, 5, 6],
          obeysPublicHolidays: true,
          defaultMinStaff: 1,
          isActive: true,
          staffingOverrides: [],
        },
        {
          id: 'bp2',
          brandId: 'b1',
          processId: 'proc_ndr',
          process: processes[1],
          shift: { id: 's1', name: 'Day', startTime: '09:00', endTime: '18:00' },
          calendarType: 'ALWAYS_365',
          operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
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
      teamStructure: 'MULTI_EMPLOYEE_SHARED',
      brandProcesses: [
        {
          id: 'bp3',
          brandId: 'b2',
          processId: 'proc_cs',
          process: processes[0],
          shift: { id: 's1', name: 'Day', startTime: '09:00', endTime: '18:00' },
          calendarType: 'DAILY_EXCEPT_HOLIDAYS',
          operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
          obeysPublicHolidays: true,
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
      shift: brands[0].brandProcesses[0].shift,
    },
    {
      id: 'a2',
      employeeId: 'e1',
      brandProcessId: 'bp2',
      assignmentRole: 'PRIMARY',
      isActive: true,
      shift: brands[0].brandProcesses[1].shift,
    },
    {
      id: 'a3',
      employeeId: 'e2',
      brandProcessId: 'bp3',
      assignmentRole: 'PRIMARY',
      isActive: true,
      shift: brands[1].brandProcesses[0].shift,
    },
    {
      id: 'a4',
      employeeId: 'e3',
      brandProcessId: 'bp3',
      assignmentRole: 'SHARED',
      isActive: true,
      shift: brands[1].brandProcesses[0].shift,
    },
  ];

  const holidays = [
    { id: 'h1', date: '2026-12-25', name: 'Christmas', brandId: null, isActive: true },
  ];

  const leavesAndCompOffs = [
    {
      id: 'l1',
      employeeId: 'e1',
      type: 'PLANNED_LEAVE',
      status: 'APPROVED',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      reason: 'Personal',
    },
  ];

  const generated = generateMonthlyRoster({
    year: 2026,
    month: 12,
    employees,
    brands,
    assignments,
    holidays,
    leavesAndCompOffs,
  });

  const roster = {
    id: 'run_dec_2026',
    version: 1,
    ...generated,
  };

  return {
    roster,
    pods,
    employees,
    brands,
    processes,
    assignments,
  };
}

describe('Phase 7 multi-level roster views & API query parity', () => {
  it('builds Company, Pod, Brand, Process, and Employee views with unassigned Pod fallback and Recharts series', () => {
    const world = createFixtureWorld();
    const views = buildRosterViews(world);

    expect(views.dates).toHaveLength(31);
    expect(views.company.employees).toHaveLength(3);
    expect(views.company.dailyChart).toHaveLength(31);

    // Company sum equals individual employee totals
    const nehaCompany = views.company.employees.find((e) => e.id === 'e1');
    expect(nehaCompany.totals.plannedLeave).toBe(1);
    expect(nehaCompany.totals.weeklyOff).toBe(4); // 4 Sundays in Dec 2026

    // Pod-wise preserves empty Pod Expansion + groups podless Mira under Unassigned
    const groupNames = views.pod.groups.map((g) => g.name);
    expect(groupNames).toEqual(['Pod Alpha', 'Pod Expansion', 'Unassigned to Pod']);
    const podAlpha = views.pod.groups.find((g) => g.id === 'pod_1');
    expect(podAlpha.podLead.fullName).toBe('Neha Verma');
    expect(podAlpha.members.map((m) => m.id)).toEqual(['e1', 'e2']);
    const emptyPod = views.pod.groups.find((g) => g.id === 'pod_empty');
    expect(emptyPod.memberCount).toBe(0);
    const unassigned = views.pod.groups.find((g) => g.isUnassignedGroup);
    expect(unassigned.members.map((m) => m.id)).toEqual(['e3']);

    // Brand-wise surfaces AuraBotanics (2 processes) and VoltGear (1 process, 100% covered)
    const aura = views.brand.brands.find((b) => b.name === 'AuraBotanics');
    const volt = views.brand.brands.find((b) => b.name === 'VoltGear');
    expect(aura.processes).toHaveLength(2);
    expect(aura.assignedEmployees.map((e) => e.id)).toEqual(['e1']);
    expect(aura.totals.gapSlots).toBeGreaterThan(0); // Neha's Sundays/leave gap 365-day NDR
    expect(volt.totals.coverageRate).toBe(100);
    expect(volt.assignedEmployees.map((e) => e.id)).toEqual(['e2', 'e3']);

    // Process-wise groups CS across BOTH brands and NDR for AuraBotanics
    const procCs = views.process.processes.find((p) => p.code === 'CS');
    const procNdr = views.process.processes.find((p) => p.code === 'NDR');
    expect(procCs.totals.brandCount).toBe(2);
    expect(procNdr.totals.brandCount).toBe(1);
    expect(procCs.dailyChart).toHaveLength(31);

    // Employee-wise exposes personal monthly calendar with leave & conflict badge
    const nehaEmp = views.employee.employees.find((e) => e.id === 'e1');
    expect(nehaEmp.calendarDays).toHaveLength(31);
    const dec10 = nehaEmp.calendarDays.find((d) => d.date === '2026-12-10');
    expect(dec10.dayStatus).toBe('PLANNED_LEAVE');
    expect(nehaEmp.assignedProcesses).toHaveLength(2);
  });

  it('validates ?level query params and keeps API view responses identical across filtered vs. full requests', async () => {
    const world = createFixtureWorld();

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
        rosters: {
          list: async () => [],
          getById: async (id) => {
            if (id !== world.roster.id) throw new AppError(404, 'Roster run not found.');
            return world.roster;
          },
          getViews: async (id, level = null) => {
            if (id !== world.roster.id) throw new AppError(404, 'Roster run not found.');
            return buildRosterViews({ ...world, level });
          },
          generate: async () => world.roster,
          validateRun: async () => world.roster,
          publishRun: async () => world.roster,
          remove: async () => {},
        },
      },
    });

    const badLevel = await request(app).get(
      `/api/rosters/${world.roster.id}/views?level=invalid`,
    );
    expect(badLevel.status).toBe(400);

    const missingRun = await request(app).get('/api/rosters/nonexistent/views');
    expect(missingRun.status).toBe(404);

    const fullRes = await request(app).get(`/api/rosters/${world.roster.id}/views`);
    expect(fullRes.status).toBe(200);
    const fullData = fullRes.body.data;

    for (const level of ROSTER_VIEW_LEVELS) {
      const levelRes = await request(app).get(
        `/api/rosters/${world.roster.id}/views?level=${level}`,
      );
      expect(levelRes.status).toBe(200);
      expect(levelRes.body.data.level).toBe(level);
      expect(levelRes.body.data[level]).toEqual(fullData[level]);
    }
  });
});
