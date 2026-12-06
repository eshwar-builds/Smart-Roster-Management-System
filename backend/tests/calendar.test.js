import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  areShiftsIncompatible,
  doShiftWindowsOverlap,
  evaluateBrandProcessDay,
  findEmployeeAbsenceOnDate,
  isEmployeeActiveOnDate,
  resolveCalendarConfig,
} from '../src/engine/calendar.js';
import { AppError } from '../src/utils/errors.js';

function createPhase4TestServices() {
  let seq = 1;
  const nextId = (prefix) => `${prefix}_${seq++}`;

  const employees = new Map();
  const shifts = new Map([
    [
      'shift_day',
      {
        id: 'shift_day',
        name: 'Day Shift',
        startTime: '09:00',
        endTime: '18:00',
        startMinutes: 540,
        durationHours: 9,
        isActive: true,
        usageCount: 0,
      },
    ],
  ]);
  const processes = new Map([
    ['proc_cs', { id: 'proc_cs', name: 'Customer Support', code: 'CS', isActive: true }],
    ['proc_ndr', { id: 'proc_ndr', name: 'NDR', code: 'NDR', isActive: true }],
  ]);
  const brands = new Map();
  const brandProcesses = new Map();
  const overrides = new Map();
  const holidays = new Map();
  const leaves = new Map();

  const buildBrand = (id) => {
    const b = brands.get(id);
    const bps = [...brandProcesses.values()]
      .filter((bp) => bp.brandId === id)
      .map((bp) => ({
        ...bp,
        process: processes.get(bp.processId),
        shift: shifts.get(bp.shiftId),
        staffingOverrides: [...overrides.values()].filter(
          (o) => o.brandProcessId === bp.id,
        ),
        assignments: [],
      }));
    return {
      ...b,
      teamStructure: 'UNASSIGNED',
      assignedEmployeeCount: 0,
      processCount: bps.length,
      brandProcesses: bps,
    };
  };

  return {
    pods: { list: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => {} },
    shifts: { list: async () => [...shifts.values()], create: async () => ({}), update: async () => ({}), remove: async () => {} },
    processes: { list: async () => [...processes.values()], create: async () => ({}), update: async () => ({}), remove: async () => {} },
    assignments: { list: async () => [], create: async () => ({}), bulkAssignBrand: async () => ({}), update: async () => ({}), remove: async () => {} },
    employees: {
      list: async () => [...employees.values()],
      create: async (input) => {
        const id = nextId('emp');
        const created = {
          id,
          ...input,
          pod: null,
          activeAssignmentCount: 0,
          activeBrandCount: 0,
          assignments: [],
        };
        employees.set(id, created);
        return created;
      },
      update: async (id, input) => {
        const existing = employees.get(id);
        if (!existing) throw new AppError(404, 'Employee not found.');
        const updated = { ...existing, ...input };
        employees.set(id, updated);
        return updated;
      },
      remove: async (id) => {
        if (!employees.delete(id)) throw new AppError(404, 'Employee not found.');
      },
    },
    brands: {
      list: async () => [...brands.keys()].map(buildBrand),
      create: async (input) => {
        const id = nextId('brand');
        brands.set(id, { id, name: input.name, code: input.code ?? null, isActive: true, notes: null });
        for (const p of input.processes) {
          const bpId = nextId('bp');
          const cal = resolveCalendarConfig({
            calendarType: p.calendarType ?? 'ALWAYS_365',
            operatingWeekdays: p.operatingWeekdays,
            obeysPublicHolidays: p.obeysPublicHolidays,
          });
          brandProcesses.set(bpId, {
            id: bpId,
            brandId: id,
            processId: p.processId,
            shiftId: p.shiftId,
            ...cal,
            defaultMinStaff: p.defaultMinStaff ?? 1,
            isActive: true,
          });
        }
        return buildBrand(id);
      },
      update: async () => ({}),
      remove: async () => {},
      addProcess: async () => ({}),
      updateProcess: async (brandId, bpId, input) => {
        const existing = brandProcesses.get(bpId);
        if (!existing || existing.brandId !== brandId) {
          throw new AppError(404, 'Brand process link not found.');
        }
        const nextType = input.calendarType ?? existing.calendarType;
        const resolved = resolveCalendarConfig({
          calendarType: nextType,
          operatingWeekdays: input.operatingWeekdays ?? existing.operatingWeekdays,
          obeysPublicHolidays:
            input.obeysPublicHolidays ?? existing.obeysPublicHolidays,
        });
        brandProcesses.set(bpId, {
          ...existing,
          ...resolved,
          ...(input.defaultMinStaff !== undefined
            ? { defaultMinStaff: input.defaultMinStaff }
            : {}),
        });
        return buildBrand(brandId);
      },
      removeProcess: async () => ({}),
      addStaffingOverride: async (brandId, bpId, input) => {
        const bp = brandProcesses.get(bpId);
        if (!bp || bp.brandId !== brandId) throw new AppError(404, 'Not found');
        const dup = [...overrides.values()].some(
          (o) =>
            o.brandProcessId === bpId &&
            ((input.overrideType === 'WEEKDAY' && o.weekday === input.weekday) ||
              (input.overrideType === 'SPECIFIC_DATE' &&
                o.specificDate === input.specificDate)),
        );
        if (dup) throw new AppError(409, 'Override already exists.');
        const id = nextId('ov');
        overrides.set(id, { id, brandProcessId: bpId, ...input });
        return buildBrand(brandId);
      },
      removeStaffingOverride: async (brandId, bpId, ovId) => {
        if (!overrides.delete(ovId)) throw new AppError(404, 'Not found');
        return buildBrand(brandId);
      },
      previewCalendarDay: async (brandId, bpId, date) => {
        const bp = brandProcesses.get(bpId);
        if (!bp || bp.brandId !== brandId) throw new AppError(404, 'Not found');
        const bpOverrides = [...overrides.values()].filter(
          (o) => o.brandProcessId === bpId,
        );
        return {
          brandProcessId: bpId,
          ...evaluateBrandProcessDay({
            brandProcess: { ...bp, staffingOverrides: bpOverrides },
            date,
            holidays: [...holidays.values()],
          }),
        };
      },
    },
    holidays: {
      list: async () => [...holidays.values()],
      create: async (input) => {
        const dup = [...holidays.values()].some(
          (h) =>
            h.date === input.date &&
            (h.brandId ?? null) === (input.brandId ?? null) &&
            h.name.toLowerCase() === input.name.toLowerCase(),
        );
        if (dup) throw new AppError(409, 'Holiday already exists.');
        const id = nextId('hol');
        const row = {
          id,
          date: input.date,
          name: input.name,
          brandId: input.brandId ?? null,
          scope: input.brandId ? 'Brand' : 'Company-Wide',
        };
        holidays.set(id, row);
        return row;
      },
      update: async (id, input) => {
        const existing = holidays.get(id);
        if (!existing) throw new AppError(404, 'Holiday not found.');
        const updated = { ...existing, ...input };
        holidays.set(id, updated);
        return updated;
      },
      remove: async (id) => {
        if (!holidays.delete(id)) throw new AppError(404, 'Holiday not found.');
      },
    },
    leaves: {
      list: async () => [...leaves.values()],
      create: async (input) => {
        if (!employees.has(input.employeeId)) {
          throw new AppError(404, 'Selected employee does not exist.');
        }
        if (input.status !== 'CANCELLED' && input.status !== 'REJECTED') {
          const overlap = [...leaves.values()].some(
            (l) =>
              l.employeeId === input.employeeId &&
              (l.status === 'APPROVED' || l.status === 'PENDING') &&
              l.startDate <= input.endDate &&
              input.startDate <= l.endDate,
          );
          if (overlap) throw new AppError(409, 'Overlapping leave exists.');
        }
        const id = nextId('lv');
        const emp = employees.get(input.employeeId);
        const row = {
          id,
          ...input,
          employee: {
            id: emp.id,
            employeeCode: emp.employeeCode,
            fullName: emp.fullName,
          },
        };
        leaves.set(id, row);
        return row;
      },
      update: async (id, input) => {
        const existing = leaves.get(id);
        if (!existing) throw new AppError(404, 'Leave record not found.');
        const updated = { ...existing, ...input };
        leaves.set(id, updated);
        return updated;
      },
      remove: async (id) => {
        if (!leaves.delete(id)) throw new AppError(404, 'Leave record not found.');
      },
    },
  };
}

describe('Phase 4 calendar rules, overrides, holidays, and leaves', () => {
  it('evaluates operating calendar types, holiday scopes, and override precedence accurately', () => {
    const holidays = [
      { id: 'h1', date: '2026-12-25', name: 'Christmas', brandId: null },
      { id: 'h2', date: '2026-12-12', name: 'Brand B Anniversary', brandId: 'b2' },
    ];

    const cs365 = {
      id: 'bp1',
      brandId: 'b1',
      isActive: true,
      ...resolveCalendarConfig({ calendarType: 'ALWAYS_365' }),
      defaultMinStaff: 1,
      staffingOverrides: [
        { overrideType: 'WEEKDAY', weekday: 1, minStaff: 2, reason: 'Monday peak' },
        {
          overrideType: 'SPECIFIC_DATE',
          specificDate: '2026-12-21',
          minStaff: 3,
          reason: 'Winter sale peak',
        },
      ],
    };

    const ndrSundaysHolidaysOff = {
      id: 'bp2',
      brandId: 'b1',
      isActive: true,
      ...resolveCalendarConfig({ calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF' }),
      defaultMinStaff: 1,
      staffingOverrides: [],
    };

    const dailyExceptHolidaysB1 = {
      id: 'bp3',
      brandId: 'b1',
      isActive: true,
      ...resolveCalendarConfig({ calendarType: 'DAILY_EXCEPT_HOLIDAYS' }),
      defaultMinStaff: 1,
      staffingOverrides: [],
    };

    // 2026-12-20 is Sunday; 2026-12-21 is Monday; 2026-12-25 is Friday (Christmas)
    expect(evaluateBrandProcessDay({ brandProcess: cs365, date: '2026-12-20', holidays })).toMatchObject({
      isOperatingDay: true,
      requiredStaff: 1,
    });
    expect(evaluateBrandProcessDay({ brandProcess: cs365, date: '2026-12-25', holidays })).toMatchObject({
      isOperatingDay: true,
      requiredStaff: 1,
    });
    // Specific date override beats Monday weekday override on 2026-12-21
    expect(evaluateBrandProcessDay({ brandProcess: cs365, date: '2026-12-21', holidays })).toMatchObject({
      isOperatingDay: true,
      requiredStaff: 3,
      reason: 'Winter sale peak',
    });
    // Normal Monday 2026-12-14 uses weekday override
    expect(evaluateBrandProcessDay({ brandProcess: cs365, date: '2026-12-14', holidays })).toMatchObject({
      isOperatingDay: true,
      requiredStaff: 2,
      reason: 'Monday peak',
    });

    // NDR on same brand closes on Sunday and Christmas
    expect(evaluateBrandProcessDay({ brandProcess: ndrSundaysHolidaysOff, date: '2026-12-20', holidays })).toMatchObject({
      isOperatingDay: false,
      requiredStaff: 0,
    });
    expect(evaluateBrandProcessDay({ brandProcess: ndrSundaysHolidaysOff, date: '2026-12-25', holidays })).toMatchObject({
      isOperatingDay: false,
      requiredStaff: 0,
      holidayName: 'Christmas',
    });
    // Brand B anniversary (2026-12-12 Saturday) does NOT close Brand A
    expect(evaluateBrandProcessDay({ brandProcess: dailyExceptHolidaysB1, date: '2026-12-12', holidays })).toMatchObject({
      isOperatingDay: true,
      requiredStaff: 1,
    });
    // Daily except holidays stays open on Sunday 2026-12-20
    expect(evaluateBrandProcessDay({ brandProcess: dailyExceptHolidaysB1, date: '2026-12-20', holidays })).toMatchObject({
      isOperatingDay: true,
      requiredStaff: 1,
    });
  });

  it('matches only approved employee absences within inclusive date bounds', () => {
    const records = [
      {
        id: 'l1',
        employeeId: 'e1',
        type: 'APPROVED_COMP_OFF',
        status: 'APPROVED',
        startDate: '2026-12-10',
        endDate: '2026-12-11',
      },
      {
        id: 'l2',
        employeeId: 'e1',
        type: 'PLANNED_LEAVE',
        status: 'PENDING',
        startDate: '2026-12-15',
        endDate: '2026-12-16',
      },
    ];

    expect(findEmployeeAbsenceOnDate({ employeeId: 'e1', date: '2026-12-10', leavesAndCompOffs: records })?.type).toBe('APPROVED_COMP_OFF');
    expect(findEmployeeAbsenceOnDate({ employeeId: 'e1', date: '2026-12-12', leavesAndCompOffs: records })).toBeNull();
    expect(findEmployeeAbsenceOnDate({ employeeId: 'e1', date: '2026-12-15', leavesAndCompOffs: records })).toBeNull();
  });

  it('supports Phase 4 REST endpoints for per-process rules, overrides, holidays, leaves, and weekly offs', async () => {
    const app = createApp({
      frontendUrl: 'http://localhost:5173',
      checkDatabase: async () => true,
      services: createPhase4TestServices(),
    });

    // 1. Two employees with different weekly-off patterns
    const badFixedRes = await request(app).post('/api/employees').send({
      employeeCode: 'EMP-BAD-FIX',
      fullName: 'Bad Fixed',
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0, 1, 2],
    });
    expect(badFixedRes.status).toBe(400);

    const emp1Res = await request(app).post('/api/employees').send({
      employeeCode: 'EMP-01',
      fullName: 'Neha',
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    });
    expect(emp1Res.status).toBe(201);
    expect(emp1Res.body.data.weeklyOffMode).toBe('FIXED');
    expect(emp1Res.body.data.preferredOffDays).toEqual([0]);

    const emp2Res = await request(app).post('/api/employees').send({
      employeeCode: 'EMP-02',
      fullName: 'Arjun',
      weeklyOffMode: 'ROTATING',
      weeklyOffCount: 1,
      preferredOffDays: [3],
    });
    expect(emp2Res.status).toBe(201);
    expect(emp2Res.body.data.weeklyOffMode).toBe('ROTATING');

    // 2. Same brand with 2 processes using different working calendars
    const brandRes = await request(app).post('/api/brands').send({
      name: 'PureTea',
      processes: [
        { processId: 'proc_cs', shiftId: 'shift_day', calendarType: 'ALWAYS_365', defaultMinStaff: 1 },
        { processId: 'proc_ndr', shiftId: 'shift_day', calendarType: 'SUNDAYS_AND_HOLIDAYS_OFF', defaultMinStaff: 1 },
      ],
    });
    expect(brandRes.status).toBe(201);
    const brandId = brandRes.body.data.id;
    const csBp = brandRes.body.data.brandProcesses.find((p) => p.processId === 'proc_cs');
    const ndrBp = brandRes.body.data.brandProcesses.find((p) => p.processId === 'proc_ndr');

    // Update CS defaultMinStaff & add weekday override
    const updRes = await request(app)
      .patch(`/api/brands/${brandId}/processes/${csBp.id}`)
      .send({ defaultMinStaff: 2 });
    expect(updRes.status).toBe(200);

    const badOv = await request(app)
      .post(`/api/brands/${brandId}/processes/${csBp.id}/overrides`)
      .send({ overrideType: 'WEEKDAY', minStaff: 3 });
    expect(badOv.status).toBe(400);

    const ovRes = await request(app)
      .post(`/api/brands/${brandId}/processes/${csBp.id}/overrides`)
      .send({ overrideType: 'WEEKDAY', weekday: 1, minStaff: 3, reason: 'Monday rush' });
    expect(ovRes.status).toBe(201);

    // Duplicate weekday override rejected with 409
    const dupOv = await request(app)
      .post(`/api/brands/${brandId}/processes/${csBp.id}/overrides`)
      .send({ overrideType: 'WEEKDAY', weekday: 1, minStaff: 4 });
    expect(dupOv.status).toBe(409);

    // 3. Public Holiday + Calendar Preview check
    const holRes = await request(app).post('/api/holidays').send({
      date: '2026-12-25',
      name: 'Christmas',
    });
    expect(holRes.status).toBe(201);

    const csChristmas = await request(app).get(
      `/api/brands/${brandId}/processes/${csBp.id}/calendar-preview?date=2026-12-25`,
    );
    expect(csChristmas.status).toBe(200);
    expect(csChristmas.body.data.isOperatingDay).toBe(true);
    expect(csChristmas.body.data.requiredStaff).toBe(2);

    const ndrChristmas = await request(app).get(
      `/api/brands/${brandId}/processes/${ndrBp.id}/calendar-preview?date=2026-12-25`,
    );
    expect(ndrChristmas.status).toBe(200);
    expect(ndrChristmas.body.data.isOperatingDay).toBe(false);
    expect(ndrChristmas.body.data.requiredStaff).toBe(0);

    // 4. Planned Leaves & Comp-Offs
    const badLeave = await request(app).post('/api/leaves').send({
      employeeId: emp1Res.body.data.id,
      type: 'PLANNED_LEAVE',
      startDate: '2026-12-12',
      endDate: '2026-12-10',
    });
    expect(badLeave.status).toBe(400);

    const leaveRes = await request(app).post('/api/leaves').send({
      employeeId: emp1Res.body.data.id,
      type: 'APPROVED_COMP_OFF',
      status: 'APPROVED',
      startDate: '2026-12-10',
      endDate: '2026-12-11',
      reason: 'Worked holiday',
    });
    expect(leaveRes.status).toBe(201);

    const overlapLeave = await request(app).post('/api/leaves').send({
      employeeId: emp1Res.body.data.id,
      type: 'PLANNED_LEAVE',
      startDate: '2026-12-11',
      endDate: '2026-12-12',
    });
    expect(overlapLeave.status).toBe(409);
  });

  it('checks employee inactiveFrom date and compatible vs conflicting shift windows', () => {
    expect(isEmployeeActiveOnDate({ isActive: true, inactiveFrom: null }, '2027-04-01')).toBe(
      true,
    );
    expect(isEmployeeActiveOnDate({ isActive: false, inactiveFrom: null }, '2027-03-31')).toBe(
      false,
    );
    expect(
      isEmployeeActiveOnDate({ isActive: false, inactiveFrom: '2027-04-01' }, '2027-03-31'),
    ).toBe(true);
    expect(
      isEmployeeActiveOnDate({ isActive: false, inactiveFrom: '2027-04-01' }, '2027-04-01'),
    ).toBe(false);

    const day = { id: 's1', name: 'Day Shift', startTime: '09:00', endTime: '18:00' };
    const morning = { id: 's2', name: 'Morning Shift', startTime: '06:00', endTime: '15:00' };
    const evening = { id: 's3', name: 'Evening Shift', startTime: '14:00', endTime: '23:00' };
    const night = { id: 's4', name: 'Night Shift', startTime: '22:00', endTime: '06:00' };

    expect(areShiftsIncompatible(day, null)).toBe(false);
    expect(areShiftsIncompatible(day, day)).toBe(false);
    expect(areShiftsIncompatible(morning, evening)).toBe(true);
    expect(doShiftWindowsOverlap(morning, evening)).toBe(true);
    expect(areShiftsIncompatible(day, night)).toBe(true);
    expect(doShiftWindowsOverlap(day, night)).toBe(false);
    expect(doShiftWindowsOverlap(night, { id: 's5', startTime: '05:00', endTime: '14:00' })).toBe(
      true,
    );
  });
});
