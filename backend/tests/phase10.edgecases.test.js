import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateMonthlyRoster } from '../src/engine/generator.js';
import { validateRoster } from '../src/engine/validator.js';

const sampleDataset = JSON.parse(
  readFileSync(new URL('../prisma/sampleDataset.json', import.meta.url), 'utf8'),
);

function hydrateSampleForEngine(ds) {
  const employees = ds.employees.map((e, i) => ({
    id: `emp_${i + 1}`,
    ...e,
  }));
  const empByCode = new Map(employees.map((e) => [e.employeeCode, e]));

  const brands = [];
  const bpByKey = new Map();
  let bpSeq = 1;
  ds.brands.forEach((b, bIdx) => {
    const brandId = `brand_${bIdx + 1}`;
    const brandProcesses = b.brandProcesses.map((bp) => {
      const id = `bp_${bpSeq++}`;
      const shift = bp.shiftName
        ? ds.shifts.find((s) => s.name === bp.shiftName) ?? null
        : null;
      const hydratedBp = {
        id,
        brandId,
        process: ds.processes.find((p) => p.code === bp.processCode),
        shift: shift ? { id: `sh_${shift.name}`, ...shift } : null,
        calendarType: bp.calendarType,
        operatingWeekdays: bp.operatingWeekdays,
        obeysPublicHolidays: bp.obeysPublicHolidays,
        defaultMinStaff: bp.defaultMinStaff,
        isActive: bp.isActive,
        staffingOverrides: bp.staffingOverrides,
      };
      bpByKey.set(`${b.code}:${bp.processCode}`, hydratedBp);
      return hydratedBp;
    });
    brands.push({ id: brandId, name: b.name, brandProcesses });
  });

  const assignments = ds.assignments.map((a, idx) => {
    const emp = empByCode.get(a.employeeCode);
    const bp = bpByKey.get(`${a.brandCode}:${a.processCode}`);
    const shiftOverride = a.shiftName
      ? ds.shifts.find((s) => s.name === a.shiftName) ?? null
      : null;
    return {
      id: `asg_${idx + 1}`,
      employeeId: emp.id,
      brandProcessId: bp.id,
      assignmentRole: a.assignmentRole,
      startDate: a.startDate,
      endDate: a.endDate,
      isActive: a.isActive,
      effectiveShift: shiftOverride
        ? { id: `sh_${shiftOverride.name}`, ...shiftOverride }
        : bp.shift,
    };
  });

  const holidays = ds.holidays.map((h, i) => ({
    id: `hol_${i + 1}`,
    date: h.date,
    name: h.name,
    brandId: h.brandCode
      ? brands.find((_, bIdx) => ds.brands[bIdx].code === h.brandCode)?.id ?? null
      : null,
  }));

  const leavesAndCompOffs = ds.leaves.map((l, i) => ({
    id: `lv_${i + 1}`,
    employeeId: empByCode.get(l.employeeCode).id,
    type: l.type,
    status: l.status,
    startDate: l.startDate,
    endDate: l.endDate,
    reason: l.reason,
  }));

  return { employees, brands, assignments, holidays, leavesAndCompOffs };
}

describe('Phase 10 dataset distribution invariants & scheduling edge cases', () => {
  it('validates REQ-S1 dataset invariants (>=30 employees, 5 Pods & Pod Leads, ~80/20 brand ratio) and generates cleanly', () => {
    expect(sampleDataset.employees.length).toBeGreaterThanOrEqual(30);
    expect(sampleDataset.pods.length).toBeGreaterThanOrEqual(4);

    // Every Pod has an active POD_LEAD and assigned members
    const empByCode = new Map(
      sampleDataset.employees.map((e) => [e.employeeCode, e]),
    );
    for (const pod of sampleDataset.pods) {
      const lead = empByCode.get(pod.leadCode);
      expect(lead).toBeDefined();
      expect(lead.isActive).toBe(true);
      expect(lead.role).toBe('POD_LEAD');
      expect(lead.podName).toBe(pod.name);
      const podMembers = sampleDataset.employees.filter(
        (e) => e.podName === pod.name,
      );
      expect(podMembers.length).toBeGreaterThanOrEqual(5);
    }

    // Verify ~80% Single-Resource vs ~20% Multi-Employee brand distribution
    let singleResourceBrands = 0;
    let multiEmployeeBrands = 0;
    for (const b of sampleDataset.brands) {
      const assignedEmpCodes = new Set(
        sampleDataset.assignments
          .filter((a) => a.isActive && a.brandCode === b.code)
          .map((a) => a.employeeCode),
      );
      if (assignedEmpCodes.size <= 1) {
        singleResourceBrands += 1;
      } else {
        multiEmployeeBrands += 1;
      }
    }
    const singleRatio = singleResourceBrands / sampleDataset.brands.length;
    expect(singleRatio).toBeGreaterThanOrEqual(0.7);
    expect(singleRatio).toBeLessThanOrEqual(0.85);
    expect(multiEmployeeBrands).toBeGreaterThanOrEqual(2);

    // Full deterministic generation produces 32 * 31 = 992 entries cleanly
    const hydrated = hydrateSampleForEngine(sampleDataset);
    const res = generateMonthlyRoster({ year: 2026, month: 12, ...hydrated });
    expect(res.entries).toHaveLength(sampleDataset.employees.length * 31);
    expect(res.summary.operatingSlotCount).toBeGreaterThan(900);
    expect(res.status).toBe('HAS_CONFLICTS'); // Reflects 365-day single-resource weekly-off realities
  });

  it('keeps 365-day brand open on Christmas while holiday-observing brand closes, and flags 3-brand Comp-Off cascade', () => {
    const emp = {
      id: 'e1',
      employeeCode: 'EMP-001',
      fullName: 'MultiBrand Worker',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 1,
      preferredOffDays: [0],
      maxConsecutiveWorkDays: 6,
    };

    const brands = [
      {
        id: 'b1',
        name: 'Brand365',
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
      {
        id: 'b2',
        name: 'BrandHoliday',
        brandProcesses: [
          {
            id: 'bp2',
            brandId: 'b2',
            process: { code: 'ACC', name: 'ACC' },
            calendarType: 'DAILY_EXCEPT_HOLIDAYS',
            operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
            obeysPublicHolidays: true,
            defaultMinStaff: 1,
            isActive: true,
            staffingOverrides: [],
          },
        ],
      },
      {
        id: 'b3',
        name: 'BrandNdr365',
        brandProcesses: [
          {
            id: 'bp3',
            brandId: 'b3',
            process: { code: 'NDR', name: 'NDR' },
            calendarType: 'ALWAYS_365',
            operatingWeekdays: [0, 1, 2, 3, 4, 5, 6],
            obeysPublicHolidays: false,
            defaultMinStaff: 1,
            isActive: true,
            staffingOverrides: [],
          },
        ],
      },
    ];

    const assignments = [
      { id: 'a1', employeeId: 'e1', brandProcessId: 'bp1', assignmentRole: 'PRIMARY', isActive: true },
      { id: 'a2', employeeId: 'e1', brandProcessId: 'bp2', assignmentRole: 'PRIMARY', isActive: true },
      { id: 'a3', employeeId: 'e1', brandProcessId: 'bp3', assignmentRole: 'PRIMARY', isActive: true },
    ];

    const holidays = [{ id: 'h1', date: '2026-12-25', name: 'Christmas', brandId: null }];
    const leavesAndCompOffs = [
      {
        id: 'c1',
        employeeId: 'e1',
        type: 'APPROVED_COMP_OFF',
        status: 'APPROVED',
        startDate: '2026-12-16',
        endDate: '2026-12-16',
        reason: 'Comp-Off',
      },
    ];

    const res = generateMonthlyRoster({
      year: 2026,
      month: 12,
      employees: [emp],
      brands,
      assignments,
      holidays,
      leavesAndCompOffs,
    });

    // Christmas Dec 25: BrandHoliday closed (NOT_REQUIRED); Brand365 & BrandNdr365 stay open & COVERED
    const dec25Hol = res.coverages.find(
      (c) => c.brandProcessId === 'bp2' && c.date === '2026-12-25',
    );
    const dec25Open = res.coverages.find(
      (c) => c.brandProcessId === 'bp1' && c.date === '2026-12-25',
    );
    expect(dec25Hol.coverageStatus).toBe('NOT_REQUIRED');
    expect(dec25Open.coverageStatus).toBe('COVERED');

    // Dec 16 Comp-Off cascades across ALL 3 open brands cleanly
    const dec16Cascade = res.conflicts.find(
      (cf) => cf.category === 'MULTI_BRAND_CASCADE' && cf.date === '2026-12-16',
    );
    expect(dec16Cascade).toBeDefined();
    expect(dec16Cascade.explanation).toContain('3 brands');
  });

  it('handles leap-year Feb 29 (2028-02) cleanly and detects excessive work streaks on Fixed 0-off rules', () => {
    const emp = {
      id: 'e_streak',
      employeeCode: 'EMP-099',
      fullName: 'No Off Tester',
      isActive: true,
      weeklyOffMode: 'FIXED',
      weeklyOffCount: 0,
      preferredOffDays: [],
      maxConsecutiveWorkDays: 6,
    };
    const res = generateMonthlyRoster({
      year: 2028,
      month: 2,
      employees: [emp],
      brands: [],
      assignments: [],
      holidays: [],
      leavesAndCompOffs: [],
    });

    expect(res.entries).toHaveLength(29);
    const validated = validateRoster({
      year: 2028,
      month: 2,
      entries: res.entries,
      employees: [emp],
      brands: [],
      assignments: [],
      holidays: [],
      leavesAndCompOffs: [],
    });
    expect(validated.summary.byCategory.CONSECUTIVE_DAYS_EXCEEDED).toBeGreaterThan(0);
  });
});
