import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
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

function CompanyLevelView({ company, dates, showCharts, onSelectDay, onEditCell }) {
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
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

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 tabular-nums">
          <span>
            <strong className="font-semibold text-zinc-900">{totals.employeeCount ?? 0}</strong> staff
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            <strong className="font-semibold text-emerald-700">{totals.workingDays ?? 0}</strong> working shifts
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            <strong className="font-semibold text-zinc-800">{totals.weeklyOffDays ?? 0}</strong> weekly offs
          </span>
          <span className="text-zinc-300">·</span>
          <span>
            <strong className="font-semibold text-teal-800">
              {(totals.publicHolidayDays ?? 0) +
                (totals.plannedLeaveDays ?? 0) +
                (totals.compOffDays ?? 0)}
            </strong>{' '}
            holidays/leaves
          </span>
        </div>
      </div>

      <EmployeeMonthMatrixTable
        dates={dates}
        rows={filteredEmployees}
        showPod
        onSelectDay={onSelectDay}
        onEditCell={onEditCell}
      />

      {showCharts && (
        <CoverageBarChart
          data={company?.dailyChart ?? []}
          mode="slots"
          title="Company-Wide Daily Coverage Health"
          subtitle="Covered vs. gap operating process-slots across the month"
        />
      )}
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
        <p className="text-xs text-zinc-500">
          Employees grouped by operational Pod and Pod Lead.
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
                  <h4 className="text-sm font-semibold text-zinc-900">
                    {group.name}
                  </h4>
                  <Badge tone={group.isUnassignedGroup ? 'amber' : 'slate'}>
                    {group.memberCount} member(s)
                  </Badge>
                  {group.podLead ? (
                    <Badge tone="teal">
                      Pod Lead: {group.podLead.fullName} ({group.podLead.employeeCode})
                    </Badge>
                  ) : (
                    !group.isUnassignedGroup && (
                      <Badge tone="slate">No Pod Lead Assigned</Badge>
                    )
                  )}
                </div>
                {group.description && (
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {group.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-600 tabular-nums">
                <span>
                  Working: <strong>{group.totals.workingDays}</strong>
                </span>
                <span className="text-zinc-300">·</span>
                <span>
                  Off/Leave: <strong>{group.totals.offAndLeaveDays}</strong>
                </span>
              </div>
            </div>

            {group.members.length === 0 ? (
              <p className="rounded-lg bg-zinc-50 px-3 py-4 text-center text-xs text-zinc-500">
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

function BrandLevelView({ brand, dates, showCharts, onSelectDay, onEditCell }) {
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
      <Card className="p-6 text-center text-xs text-zinc-500">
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
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBrandId(b.id)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  selected
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                {b.name}{' '}
                <span className="font-mono text-[11px] opacity-75">
                  ({b.totals.coverageRate}%)
                </span>
              </button>
            );
          })}
        </div>

        <select
          aria-label="Select brand"
          value={activeBrand.id}
          onChange={(e) => setSelectedBrandId(e.target.value)}
          className={`${inputClassName} w-full sm:w-52`}
        >
          {brandList.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.totals.coverageRate}%)
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">
            Brand Coverage
          </p>
          <p className="mt-0.5 text-lg font-semibold text-zinc-900 tabular-nums">
            {activeBrand.totals.coverageRate}%
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">Processes</p>
          <p className="mt-0.5 text-lg font-semibold text-zinc-900 tabular-nums">
            {activeBrand.totals.processCount}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">
            Assigned Staff
          </p>
          <p className="mt-0.5 text-lg font-semibold text-emerald-700 tabular-nums">
            {activeBrand.totals.assignedEmployeeCount}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">Gap Days</p>
          <p className="mt-0.5 text-lg font-semibold text-rose-700 tabular-nums">
            {activeBrand.totals.gapSlots}
          </p>
        </div>
      </div>

      {showCharts && (
        <CoverageBarChart
          data={activeBrand.dailyChart ?? []}
          mode="staff"
          title={`${activeBrand.name} — Daily Required vs. Assigned Staff`}
          subtitle="Compares total daily process staffing demand against scheduled employees"
        />
      )}

      <div className="space-y-2">
        <h4 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase">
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
                <Badge tone="teal" className="font-mono">
                  {row.processCode}
                </Badge>
                <span className="font-medium text-zinc-900">
                  {row.processName}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                {row.shiftName} · Min {row.defaultMinStaff}/day
              </div>
            </div>
          )}
        />
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase">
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

function ProcessLevelView({ processData, dates, showCharts, onSelectDay }) {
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
      <Card className="p-6 text-center text-xs text-zinc-500">
        No processes configured yet.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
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
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">
            Process Coverage
          </p>
          <p className="mt-0.5 text-lg font-semibold text-zinc-900 tabular-nums">
            {activeProcess.totals.coverageRate}%
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">
            Brands Using {activeProcess.code}
          </p>
          <p className="mt-0.5 text-lg font-semibold text-zinc-900 tabular-nums">
            {activeProcess.totals.brandCount}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">
            Covered Days
          </p>
          <p className="mt-0.5 text-lg font-semibold text-emerald-700 tabular-nums">
            {activeProcess.totals.coveredSlots} /{' '}
            {activeProcess.totals.operatingSlots}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-zinc-500">Gap Days</p>
          <p className="mt-0.5 text-lg font-semibold text-rose-700 tabular-nums">
            {activeProcess.totals.gapSlots}
          </p>
        </div>
      </div>

      {showCharts && (
        <CoverageBarChart
          data={activeProcess.dailyChart ?? []}
          mode="staff"
          title={`${activeProcess.code} (${activeProcess.name}) — Cross-Brand Daily Staffing`}
          subtitle="Required vs. scheduled staff summed across every brand running this process"
        />
      )}

      <CoverageStripTable
        dates={dates}
        rows={activeProcess.brandProcesses ?? []}
        rowLabelTitle="Brand & Assigned Workers"
        rowKeyPrefix={activeProcess.code}
        onSelectDay={onSelectDay}
        renderRowLabel={(row) => (
          <div>
            <div className="font-semibold text-zinc-900">{row.brandName}</div>
            <div className="text-[11px] text-zinc-500">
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
      <Card className="p-6 text-center text-xs text-zinc-500">
        No employees found for this roster.
      </Card>
    );
  }

  const leadingEmptyDays = activeEmp.calendarDays?.[0]?.weekday ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-medium text-zinc-500">
            {activeEmp.employeeCode}
          </span>
          <h4 className="text-base font-semibold text-zinc-900">
            {activeEmp.fullName}
          </h4>
          <Badge tone="slate">{activeEmp.podName}</Badge>
          <Badge tone="teal">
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
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5 text-center">
          <p className="text-[11px] text-zinc-500">Working</p>
          <p className="text-lg font-semibold text-emerald-700 tabular-nums">
            {activeEmp.totals.working}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5 text-center">
          <p className="text-[11px] text-zinc-500">Weekly Off</p>
          <p className="text-lg font-semibold text-zinc-700 tabular-nums">
            {activeEmp.totals.weeklyOff}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5 text-center">
          <p className="text-[11px] text-zinc-500">Holidays</p>
          <p className="text-lg font-semibold text-teal-700 tabular-nums">
            {activeEmp.totals.publicHoliday}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5 text-center">
          <p className="text-[11px] text-zinc-500">Planned Leave</p>
          <p className="text-lg font-semibold text-amber-700 tabular-nums">
            {activeEmp.totals.plannedLeave}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5 text-center">
          <p className="text-[11px] text-zinc-500">Comp-Off</p>
          <p className="text-lg font-semibold text-sky-700 tabular-nums">
            {activeEmp.totals.compOff}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-2.5 text-center">
          <p className="text-[11px] text-zinc-500">Unavailable</p>
          <p className="text-lg font-semibold text-rose-700 tabular-nums">
            {activeEmp.totals.unavailable}
          </p>
        </div>
      </div>

      {activeEmp.assignedProcesses?.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-zinc-600">Assigned Scope:</span>
          {activeEmp.assignedProcesses.map((ap) => (
            <Badge key={ap.assignmentId} tone="slate">
              {ap.brandName} · {ap.processCode} ({ap.assignmentRole})
            </Badge>
          ))}
        </div>
      )}

      <div>
        <div className="mb-1.5 hidden grid-cols-7 gap-2 text-center text-xs font-medium text-zinc-500 md:grid">
          {WEEKDAY_HEADERS.map((wd) => (
            <div key={wd}>{wd}</div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
          {Array.from({ length: leadingEmptyDays }).map((_, idx) => (
            <div
              key={`pad-${idx}`}
              className="hidden min-h-[88px] rounded-lg border border-dashed border-zinc-200 bg-zinc-50/70 md:block"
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
                className={`flex min-h-[88px] cursor-pointer flex-col justify-between rounded-lg border p-2 text-left transition hover:border-zinc-400 ${
                  cell.conflictCount > 0
                    ? 'border-rose-300 bg-rose-50/60'
                    : 'border-zinc-200 bg-white'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-mono text-xs font-semibold text-zinc-800">
                    {String(cell.dayOfMonth).padStart(2, '0')} ·{' '}
                    <span className="font-normal text-zinc-500">
                      {cell.weekdayLabel}
                    </span>
                  </span>
                  <div className="flex items-center gap-1">
                    {cell.isManualOverride && (
                      <Badge tone="slate" className="text-[10px]">
                        Manual
                      </Badge>
                    )}
                    <Badge tone={meta.badgeTone}>{meta.short}</Badge>
                  </div>
                </div>

                <div className="mt-1 space-y-0.5">
                  <div className="text-[11px] font-medium text-zinc-700">
                    {meta.label}
                  </div>
                  {cell.assignedItems?.length > 0 && (
                    <div className="line-clamp-2 text-[10px] text-emerald-800">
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
  const [showCharts, setShowCharts] = useState(true);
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

  const supportsChart =
    activeLevel === 'company' ||
    activeLevel === 'brand' ||
    activeLevel === 'process';

  return (
    <Card className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
          {VIEW_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeLevel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveLevel(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  isSelected
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {supportsChart && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowCharts((v) => !v)}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {showCharts ? 'Hide Chart' : 'Show Chart'}
            </Button>
          )}
        </div>
      </div>

      <RosterLegend includeCoverage={activeLevel !== 'employee'} />

      {loadingViews || !viewsData ? (
        <p className="py-10 text-center text-xs text-zinc-500">
          Loading schedule matrices &amp; charts...
        </p>
      ) : activeLevel === 'company' ? (
        <CompanyLevelView
          company={viewsData.company}
          dates={viewsData.dates}
          showCharts={showCharts}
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
          showCharts={showCharts}
          onSelectDay={onSelectDay}
          onEditCell={onEditCell}
        />
      ) : activeLevel === 'process' ? (
        <ProcessLevelView
          processData={viewsData.process}
          dates={viewsData.dates}
          showCharts={showCharts}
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
