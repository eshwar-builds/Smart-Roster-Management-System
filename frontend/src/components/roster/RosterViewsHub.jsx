import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Layers,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName } from '../ui/primitives';
import {
  CoverageBarChart,
  CoverageStripTable,
  DAY_STATUS_META,
  EmployeeMonthMatrixTable,
  RosterLegend,
} from './rosterDisplayHelpers';

const VIEW_TABS = [
  { id: 'company', label: 'Company-Wide', icon: Building2 },
  { id: 'pod', label: 'Pod-Wise', icon: Users },
  { id: 'brand', label: 'Brand-Wise', icon: Briefcase },
  { id: 'process', label: 'Process-Wise', icon: Layers },
  { id: 'employee', label: 'Employee-Wise', icon: UserCheck },
];

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function CompanyLevelView({ company, dates, onSelectDay, onEditCell }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [conflictOnly, setConflictOnly] = useState(false);

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (company?.employees ?? []).filter((emp) => {
      if (conflictOnly && !emp.days.some((d) => d.conflictCount > 0)) {
        return false;
      }
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.podName.toLowerCase().includes(q)
      );
    });
  }, [company, searchTerm, conflictOnly]);

  const totals = company?.totals ?? {};

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">Employees</p>
          <p className="mt-0.5 text-xl font-bold text-slate-900">
            {totals.employeeCount ?? 0}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Total Working Shifts
          </p>
          <p className="mt-0.5 text-xl font-bold text-emerald-700">
            {totals.workingDays ?? 0}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">Weekly Offs</p>
          <p className="mt-0.5 text-xl font-bold text-sky-700">
            {totals.weeklyOffDays ?? 0}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Holidays &amp; Leaves
          </p>
          <p className="mt-0.5 text-xl font-bold text-indigo-700">
            {(totals.publicHolidayDays ?? 0) +
              (totals.plannedLeaveDays ?? 0) +
              (totals.compOffDays ?? 0)}
          </p>
        </Card>
      </div>

      <CoverageBarChart
        data={company?.dailyChart ?? []}
        mode="slots"
        title="Company-Wide Daily Coverage Health"
        subtitle="Covered vs. gap operating process-slots across every day of the month"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search employee code, name, or pod..."
            className={`${inputClassName} pl-9`}
          />
        </div>
        <Button
          size="sm"
          variant={conflictOnly ? 'primary' : 'secondary'}
          onClick={() => setConflictOnly((v) => !v)}
        >
          {conflictOnly ? 'Showing Conflict Employees' : 'Filter: Conflict Days Only'}
        </Button>
      </div>

      <EmployeeMonthMatrixTable
        dates={dates}
        rows={filteredEmployees}
        showPod
        onSelectDay={onSelectDay}
        onEditCell={onEditCell}
      />
    </div>
  );
}

function PodLevelView({ pod, dates, onSelectDay, onEditCell }) {
  const [selectedPodId, setSelectedPodId] = useState('ALL');
  const groups = pod?.groups ?? [];

  const visibleGroups = useMemo(() => {
    if (selectedPodId === 'ALL') return groups;
    return groups.filter((g) => g.id === selectedPodId);
  }, [groups, selectedPodId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          Employees grouped by operational Pod and Pod Lead. Any employees not
          yet placed in a pod appear clearly under Unassigned to Pod.
        </p>
        <select
          aria-label="Filter by pod"
          value={selectedPodId}
          onChange={(e) => setSelectedPodId(e.target.value)}
          className={`${inputClassName} w-full sm:w-64`}
        >
          <option value="ALL">All Pods ({groups.length})</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.memberCount})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-4">
        {visibleGroups.map((group) => (
          <Card key={group.id} className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    {group.name}
                  </h4>
                  <Badge tone={group.isUnassignedGroup ? 'amber' : 'indigo'}>
                    {group.memberCount} member(s)
                  </Badge>
                  {group.podLead ? (
                    <Badge tone="emerald">
                      Pod Lead: {group.podLead.fullName} ({group.podLead.employeeCode})
                    </Badge>
                  ) : (
                    !group.isUnassignedGroup && (
                      <Badge tone="slate">No Pod Lead Assigned</Badge>
                    )
                  )}
                </div>
                {group.description && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {group.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>
                  Working shifts: <strong>{group.totals.workingDays}</strong>
                </span>
                <span>·</span>
                <span>
                  Off/Leave days: <strong>{group.totals.offAndLeaveDays}</strong>
                </span>
              </div>
            </div>

            {group.members.length === 0 ? (
              <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                No employees are assigned to {group.name} yet.
              </p>
            ) : (
              <EmployeeMonthMatrixTable
                dates={dates}
                rows={group.members}
                onSelectDay={onSelectDay}
                onEditCell={onEditCell}
              />
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

function BrandLevelView({ brand, dates, onSelectDay, onEditCell }) {
  const brandList = brand?.brands ?? [];
  const [selectedBrandId, setSelectedBrandId] = useState('');

  useEffect(() => {
    if (brandList.length === 0) {
      setSelectedBrandId('');
      return;
    }
    if (!selectedBrandId || !brandList.some((b) => b.id === selectedBrandId)) {
      setSelectedBrandId(brandList[0].id);
    }
  }, [brandList, selectedBrandId]);

  const activeBrand =
    brandList.find((b) => b.id === selectedBrandId) ?? brandList[0] ?? null;

  if (!activeBrand) {
    return (
      <Card className="p-6 text-center text-xs text-slate-500">
        No brands configured yet.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {brandList.map((b) => {
            const selected = b.id === activeBrand.id;
            return (
              <Button
                key={b.id}
                size="sm"
                variant={selected ? 'primary' : 'secondary'}
                onClick={() => setSelectedBrandId(b.id)}
              >
                {b.name}{' '}
                <span className="opacity-80">({b.totals.coverageRate}%)</span>
              </Button>
            );
          })}
        </div>

        <select
          aria-label="Select brand"
          value={activeBrand.id}
          onChange={(e) => setSelectedBrandId(e.target.value)}
          className={`${inputClassName} w-full sm:w-56`}
        >
          {brandList.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.totals.coverageRate}%)
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Brand Coverage
          </p>
          <p className="mt-0.5 text-xl font-bold text-slate-900">
            {activeBrand.totals.coverageRate}%
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">Processes</p>
          <p className="mt-0.5 text-xl font-bold text-indigo-700">
            {activeBrand.totals.processCount}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Assigned Staff
          </p>
          <p className="mt-0.5 text-xl font-bold text-emerald-700">
            {activeBrand.totals.assignedEmployeeCount}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">Gap Days</p>
          <p className="mt-0.5 text-xl font-bold text-rose-700">
            {activeBrand.totals.gapSlots}
          </p>
        </Card>
      </div>

      <CoverageBarChart
        data={activeBrand.dailyChart ?? []}
        mode="staff"
        title={`${activeBrand.name} — Daily Required vs. Assigned Staff`}
        subtitle="Compares total daily process staffing demand against scheduled employees"
      />

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-slate-900">
          Process Coverage Across the Month
        </h4>
        <CoverageStripTable
          dates={dates}
          rows={activeBrand.processes ?? []}
          rowLabelTitle="Brand Process & Shift"
          rowKeyPrefix={activeBrand.id}
          onSelectDay={onSelectDay}
          renderRowLabel={(row) => (
            <div>
              <div className="flex items-center gap-1.5">
                <Badge tone="indigo" className="font-mono">
                  {row.processCode}
                </Badge>
                <span className="font-medium text-slate-900">
                  {row.processName}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {row.shiftName} · Min {row.defaultMinStaff}/day
              </div>
            </div>
          )}
        />
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-slate-900">
          Assigned Team Schedule ({activeBrand.assignedEmployees?.length ?? 0})
        </h4>
        <EmployeeMonthMatrixTable
          dates={dates}
          rows={activeBrand.assignedEmployees ?? []}
          showPod
          onSelectDay={onSelectDay}
          onEditCell={onEditCell}
        />
      </div>
    </div>
  );
}

function ProcessLevelView({ processData, dates, onSelectDay }) {
  const procList = processData?.processes ?? [];
  const [selectedCode, setSelectedCode] = useState('');

  useEffect(() => {
    if (procList.length === 0) {
      setSelectedCode('');
      return;
    }
    if (!selectedCode || !procList.some((p) => p.code === selectedCode)) {
      setSelectedCode(procList[0].code);
    }
  }, [procList, selectedCode]);

  const activeProcess =
    procList.find((p) => p.code === selectedCode) ?? procList[0] ?? null;

  if (!activeProcess) {
    return (
      <Card className="p-6 text-center text-xs text-slate-500">
        No processes configured yet.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {procList.map((proc) => (
          <Button
            key={proc.code}
            size="sm"
            variant={proc.code === activeProcess.code ? 'primary' : 'secondary'}
            onClick={() => setSelectedCode(proc.code)}
          >
            {proc.code} · {proc.name} ({proc.totals.coverageRate}%)
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Process Coverage
          </p>
          <p className="mt-0.5 text-xl font-bold text-slate-900">
            {activeProcess.totals.coverageRate}%
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Brands Using {activeProcess.code}
          </p>
          <p className="mt-0.5 text-xl font-bold text-indigo-700">
            {activeProcess.totals.brandCount}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Covered Days
          </p>
          <p className="mt-0.5 text-xl font-bold text-emerald-700">
            {activeProcess.totals.coveredSlots} /{' '}
            {activeProcess.totals.operatingSlots}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-slate-500">Gap Days</p>
          <p className="mt-0.5 text-xl font-bold text-rose-700">
            {activeProcess.totals.gapSlots}
          </p>
        </Card>
      </div>

      <CoverageBarChart
        data={activeProcess.dailyChart ?? []}
        mode="staff"
        title={`${activeProcess.code} (${activeProcess.name}) — Cross-Brand Daily Staffing`}
        subtitle="Required vs. scheduled staff summed across every brand running this process"
      />

      <CoverageStripTable
        dates={dates}
        rows={activeProcess.brandProcesses ?? []}
        rowLabelTitle="Brand & Assigned Workers"
        rowKeyPrefix={activeProcess.code}
        onSelectDay={onSelectDay}
        renderRowLabel={(row) => (
          <div>
            <div className="font-semibold text-slate-900">{row.brandName}</div>
            <div className="text-[11px] text-slate-500">
              {row.shiftName} ·{' '}
              {row.assignedWorkers.length > 0
                ? row.assignedWorkers.join(', ')
                : 'No employee assigned'}
            </div>
          </div>
        )}
      />
    </div>
  );
}

function EmployeeLevelView({ employeeData, onSelectDay, onEditCell }) {
  const empList = employeeData?.employees ?? [];
  const [selectedEmpId, setSelectedEmpId] = useState('');

  useEffect(() => {
    if (empList.length === 0) {
      setSelectedEmpId('');
      return;
    }
    if (!selectedEmpId || !empList.some((e) => e.id === selectedEmpId)) {
      setSelectedEmpId(empList[0].id);
    }
  }, [empList, selectedEmpId]);

  const activeEmp =
    empList.find((e) => e.id === selectedEmpId) ?? empList[0] ?? null;

  if (!activeEmp) {
    return (
      <Card className="p-6 text-center text-xs text-slate-500">
        No employees found for this roster.
      </Card>
    );
  }

  const leadingEmptyDays = activeEmp.calendarDays?.[0]?.weekday ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-indigo-700">
            {activeEmp.employeeCode}
          </span>
          <h4 className="text-base font-semibold text-slate-900">
            {activeEmp.fullName}
          </h4>
          <Badge tone="slate">{activeEmp.podName}</Badge>
          <Badge tone="sky">
            Off Rule: {activeEmp.weeklyOffMode} ({activeEmp.weeklyOffCount}/wk)
          </Badge>
          {activeEmp.conflictCount > 0 && (
            <Badge tone="rose">{activeEmp.conflictCount} conflict alert(s)</Badge>
          )}
        </div>

        <select
          aria-label="Select employee"
          value={activeEmp.id}
          onChange={(e) => setSelectedEmpId(e.target.value)}
          className={`${inputClassName} w-full sm:w-64`}
        >
          {empList.map((e) => (
            <option key={e.id} value={e.id}>
              {e.employeeCode} · {e.fullName}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        <Card className="p-2.5 text-center">
          <p className="text-[11px] text-slate-500">Working</p>
          <p className="text-lg font-bold text-emerald-700">
            {activeEmp.totals.working}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[11px] text-slate-500">Weekly Off</p>
          <p className="text-lg font-bold text-sky-700">
            {activeEmp.totals.weeklyOff}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[11px] text-slate-500">Holidays</p>
          <p className="text-lg font-bold text-indigo-700">
            {activeEmp.totals.publicHoliday}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[11px] text-slate-500">Planned Leave</p>
          <p className="text-lg font-bold text-amber-700">
            {activeEmp.totals.plannedLeave}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[11px] text-slate-500">Comp-Off</p>
          <p className="text-lg font-bold text-violet-700">
            {activeEmp.totals.compOff}
          </p>
        </Card>
        <Card className="p-2.5 text-center">
          <p className="text-[11px] text-slate-500">Unavailable</p>
          <p className="text-lg font-bold text-rose-700">
            {activeEmp.totals.unavailable}
          </p>
        </Card>
      </div>

      {activeEmp.assignedProcesses?.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-slate-600">Assigned Scope:</span>
          {activeEmp.assignedProcesses.map((ap) => (
            <Badge key={ap.assignmentId} tone="emerald">
              {ap.brandName} · {ap.processCode} ({ap.assignmentRole})
            </Badge>
          ))}
        </div>
      )}

      <div>
        <div className="mb-1.5 hidden grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500 md:grid">
          {WEEKDAY_HEADERS.map((wd) => (
            <div key={wd}>{wd}</div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
          {Array.from({ length: leadingEmptyDays }).map((_, idx) => (
            <div
              key={`pad-${idx}`}
              className="hidden min-h-[92px] rounded-lg border border-dashed border-slate-200 bg-slate-50/70 md:block"
            />
          ))}

          {(activeEmp.calendarDays ?? []).map((cell) => {
            const meta =
              DAY_STATUS_META[cell.dayStatus] ?? DAY_STATUS_META.UNAVAILABLE;
            return (
              <button
                key={cell.date}
                type="button"
                onClick={() =>
                  onEditCell
                    ? onEditCell({ employeeId: activeEmp.id, date: cell.date })
                    : onSelectDay?.(cell.date, 'employees')
                }
                className={`flex min-h-[92px] cursor-pointer flex-col justify-between rounded-lg border p-2 text-left transition hover:shadow-sm ${
                  cell.conflictCount > 0
                    ? 'border-rose-300 bg-rose-50/70'
                    : 'border-slate-200 bg-white hover:border-indigo-300'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-mono text-xs font-bold text-slate-800">
                    {String(cell.dayOfMonth).padStart(2, '0')} ·{' '}
                    <span className="font-normal text-slate-500">
                      {cell.weekdayLabel}
                    </span>
                  </span>
                  <div className="flex items-center gap-1">
                    {cell.isManualOverride && (
                      <Badge tone="indigo" className="text-[10px]">
                        Manual
                      </Badge>
                    )}
                    <Badge tone={meta.badgeTone}>{meta.short}</Badge>
                  </div>
                </div>

                <div className="mt-1 space-y-0.5">
                  <div className="text-[11px] font-medium text-slate-700">
                    {meta.label}
                  </div>
                  {cell.assignedItems?.length > 0 && (
                    <div className="text-[10px] text-emerald-800 line-clamp-2">
                      {cell.assignedItems
                        .map((it) => `${it.brandName} (${it.processCode})`)
                        .join(', ')}
                    </div>
                  )}
                  {cell.conflictCount > 0 && (
                    <div className="text-[10px] font-semibold text-rose-700">
                      {cell.conflictCount} conflict alert
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function RosterViewsHub({
  activeRoster,
  onSelectDay,
  onEditCell,
  onNotify,
}) {
  const [activeLevel, setActiveLevel] = useState('company');
  const [viewsData, setViewsData] = useState(null);
  const [loadingViews, setLoadingViews] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!activeRoster?.id) {
      setViewsData(null);
      return;
    }

    async function fetchViews() {
      setLoadingViews(true);
      try {
        const res = await api.rosters.getViews(activeRoster.id);
        if (!cancelled) {
          setViewsData(res);
        }
      } catch (err) {
        if (!cancelled) {
          onNotify?.(
            err instanceof Error
              ? err.message
              : 'Failed to load multi-level roster views',
            'error',
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingViews(false);
        }
      }
    }

    void fetchViews();
    return () => {
      cancelled = true;
    };
  }, [
    activeRoster?.id,
    activeRoster?.version,
    activeRoster?.updatedAt,
    activeRoster?.status,
    activeRoster?.summary?.errorCount,
    activeRoster?.summary?.warningCount,
    activeRoster?.summary?.coveredSlotCount,
    onNotify,
  ]);

  return (
    <Card className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Multi-Level Monthly Views ({activeRoster.label})
          </h3>
          <p className="text-xs text-slate-500">
            Click any employee schedule cell to edit and preview real-time impact,
            or click a brand/process coverage cell to inspect that day below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {VIEW_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <Button
                key={tab.id}
                size="sm"
                variant={activeLevel === tab.id ? 'primary' : 'secondary'}
                onClick={() => setActiveLevel(tab.id)}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </Button>
            );
          })}
        </div>
      </div>

      <RosterLegend includeCoverage={activeLevel !== 'employee'} />

      {loadingViews || !viewsData ? (
        <p className="py-8 text-center text-xs text-slate-500">
          Loading multi-level schedule matrices &amp; charts...
        </p>
      ) : activeLevel === 'company' ? (
        <CompanyLevelView
          company={viewsData.company}
          dates={viewsData.dates}
          onSelectDay={onSelectDay}
          onEditCell={onEditCell}
        />
      ) : activeLevel === 'pod' ? (
        <PodLevelView
          pod={viewsData.pod}
          dates={viewsData.dates}
          onSelectDay={onSelectDay}
          onEditCell={onEditCell}
        />
      ) : activeLevel === 'brand' ? (
        <BrandLevelView
          brand={viewsData.brand}
          dates={viewsData.dates}
          onSelectDay={onSelectDay}
          onEditCell={onEditCell}
        />
      ) : activeLevel === 'process' ? (
        <ProcessLevelView
          processData={viewsData.process}
          dates={viewsData.dates}
          onSelectDay={onSelectDay}
        />
      ) : (
        <EmployeeLevelView
          employeeData={viewsData.employee}
          onSelectDay={onSelectDay}
          onEditCell={onEditCell}
        />
      )}
    </Card>
  );
}
