import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  GitCompareArrows,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserX,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName } from '../ui/primitives';

const CHANGE_STATUS_OPTIONS = [
  { value: 'PLANNED_LEAVE', label: 'Planned Leave' },
  { value: 'COMP_OFF', label: 'Approved Comp-Off' },
  { value: 'UNAVAILABLE', label: 'Unavailable' },
  { value: 'WEEKLY_OFF', label: 'Weekly Off' },
];

const CANDIDATE_TIER_META = {
  TRAINED_BACKUP: { label: 'Trained Backup', tone: 'emerald' },
  BENCH_AVAILABLE: { label: 'Bench / Free Today', tone: 'emerald' },
  COMPATIBLE_SHIFT: { label: 'Compatible Shift', tone: 'teal' },
  FLEXIBLE_OFF_SWAP: { label: 'Flexible Off Swap', tone: 'amber' },
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function ChangeResolutionPanel({
  roster,
  employees = [],
  brands = [],
  mode = 'both',
  selectedGapTarget = null,
  onAssignCover,
  onRosterUpdated,
  onNotify,
}) {
  const panelRef = useRef(null);
  const [activeSubTab, setActiveSubTab] = useState(
    mode === 'resolver' ? 'resolver' : 'changes',
  );

  useEffect(() => {
    if (mode === 'resolver') setActiveSubTab('resolver');
    if (mode === 'simulator') setActiveSubTab('changes');
  }, [mode]);

  const monthMinDate = roster
    ? `${roster.year}-${pad2(roster.month)}-01`
    : '';
  const monthMaxDate = useMemo(() => {
    if (!roster) return '';
    const lastDay = new Date(
      Date.UTC(roster.year, roster.month, 0),
    ).getUTCDate();
    return `${roster.year}-${pad2(roster.month)}-${pad2(lastDay)}`;
  }, [roster]);

  const sortedEmployees = useMemo(
    () =>
      [...employees].sort((a, b) =>
        (a.employeeCode ?? '').localeCompare(b.employeeCode ?? ''),
      ),
    [employees],
  );

  const [simScenario, setSimScenario] = useState('EMPLOYEE_ABSENCE');
  const [employeeId, setEmployeeId] = useState('');
  const [dayStatus, setDayStatus] = useState('PLANNED_LEAVE');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [createLeaveRecord, setCreateLeaveRecord] = useState(false);

  const allBrandProcesses = useMemo(() => {
    const items = [];
    for (const brand of brands) {
      for (const bp of brand.brandProcesses ?? []) {
        if (!bp.isActive) continue;
        items.push({
          id: bp.id,
          brandName: brand.name,
          processCode: bp.process?.code ?? '',
          processName: bp.process?.name ?? '',
          defaultMinStaff: bp.defaultMinStaff ?? 1,
          calendarType: bp.calendarType,
          label: `${brand.name} · ${bp.process?.code ?? ''} (${bp.defaultMinStaff ?? 1} min staff)`,
        });
      }
    }
    return items.sort((a, b) => a.label.localeCompare(b.label));
  }, [brands]);

  const [brandProcessId, setBrandProcessId] = useState('');
  const [ruleScope, setRuleScope] = useState('SPECIFIC_DATE');
  const [specificDate, setSpecificDate] = useState('');
  const [minStaff, setMinStaff] = useState(2);
  const [calendarType, setCalendarType] = useState('');
  const [brandReason, setBrandReason] = useState('');

  const [checkingImpact, setCheckingImpact] = useState(false);
  const [applyingChange, setApplyingChange] = useState(false);
  const [impactReport, setImpactReport] = useState(null);

  const gapSlots = useMemo(() => {
    return (roster?.coverages ?? [])
      .filter(
        (c) =>
          c.isOperatingDay &&
          (c.coverageStatus === 'UNCOVERED' ||
            c.coverageStatus === 'UNDERSTAFFED'),
      )
      .sort((a, b) =>
        a.date === b.date
          ? `${a.brandName}:${a.processCode}`.localeCompare(
              `${b.brandName}:${b.processCode}`,
            )
          : a.date.localeCompare(b.date),
      );
  }, [roster?.coverages]);

  const [selectedGapKey, setSelectedGapKey] = useState('');
  const [coverOptions, setCoverOptions] = useState(null);
  const [loadingCover, setLoadingCover] = useState(false);
  const [showExcluded, setShowExcluded] = useState(false);

  useEffect(() => {
    if (sortedEmployees.length > 0 && !employeeId) {
      setEmployeeId(sortedEmployees[0].id);
    }
  }, [sortedEmployees, employeeId]);

  useEffect(() => {
    if (allBrandProcesses.length > 0 && !brandProcessId) {
      const first = allBrandProcesses[0];
      setBrandProcessId(first.id);
      setMinStaff(Math.min(20, (first.defaultMinStaff ?? 1) + 1));
    }
  }, [allBrandProcesses, brandProcessId]);

  useEffect(() => {
    if (!roster?.id) return;
    setImpactReport(null);
    const defaultDay = `${roster.year}-${pad2(roster.month)}-10`;
    setStartDate(defaultDay);
    setEndDate(defaultDay);
    setSpecificDate(defaultDay);
  }, [roster?.id, roster?.year, roster?.month]);

  useEffect(() => {
    if (!selectedGapTarget?.brandProcessId || !selectedGapTarget?.date) return;
    setActiveSubTab('resolver');
    setSelectedGapKey(
      `${selectedGapTarget.brandProcessId}:${selectedGapTarget.date}`,
    );
    if (mode === 'both') {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedGapTarget, mode]);

  useEffect(() => {
    if (gapSlots.length === 0) {
      setSelectedGapKey('');
      setCoverOptions(null);
      return;
    }
    const stillValid = gapSlots.some(
      (g) => `${g.brandProcessId}:${g.date}` === selectedGapKey,
    );
    if (!selectedGapKey || !stillValid) {
      setSelectedGapKey(`${gapSlots[0].brandProcessId}:${gapSlots[0].date}`);
    }
  }, [gapSlots, selectedGapKey]);

  useEffect(() => {
    let cancelled = false;
    if (!roster?.id || !selectedGapKey) {
      setCoverOptions(null);
      return;
    }
    const [bpId, date] = selectedGapKey.split(':');
    if (!bpId || !date) return;

    async function fetchOptions() {
      setLoadingCover(true);
      try {
        const res = await api.rosters.getCoverOptions(roster.id, bpId, date);
        if (!cancelled) {
          setCoverOptions(res);
          setShowExcluded(false);
        }
      } catch (err) {
        if (!cancelled) {
          onNotify?.(
            err instanceof Error
              ? err.message
              : 'Failed to load replacement candidates',
            'error',
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingCover(false);
        }
      }
    }

    void fetchOptions();
    return () => {
      cancelled = true;
    };
  }, [
    roster?.id,
    roster?.updatedAt,
    roster?.summary?.errorCount,
    selectedGapKey,
    onNotify,
  ]);

  function buildChangePayload(isPreview) {
    if (simScenario === 'BRAND_REQUIREMENT') {
      return {
        changeType: 'BRAND_REQUIREMENT',
        brandProcessId,
        ruleScope,
        ...(ruleScope === 'SPECIFIC_DATE' ? { specificDate } : {}),
        minStaff: Number(minStaff),
        ...(ruleScope === 'WHOLE_MONTH' && calendarType ? { calendarType } : {}),
        reason: brandReason.trim() || null,
      };
    }
    return {
      changeType: 'EMPLOYEE_ABSENCE',
      employeeId,
      startDate,
      endDate,
      dayStatus,
      reason: reason.trim() || null,
      createLeaveRecord: isPreview ? false : createLeaveRecord,
    };
  }

  async function handleCheckImpact(e) {
    e.preventDefault();
    if (!roster?.id) return;
    if (simScenario === 'EMPLOYEE_ABSENCE' && (!employeeId || !startDate || !endDate)) return;
    if (simScenario === 'BRAND_REQUIREMENT' && !brandProcessId) return;
    setCheckingImpact(true);
    try {
      const report = await api.rosters.previewChangeImpact(
        roster.id,
        buildChangePayload(true),
      );
      setImpactReport(report);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Failed to analyze change impact',
        'error',
      );
    } finally {
      setCheckingImpact(false);
    }
  }

  async function handleApplyChange() {
    if (!roster?.id) return;
    if (simScenario === 'EMPLOYEE_ABSENCE' && (!employeeId || !startDate || !endDate)) return;
    if (simScenario === 'BRAND_REQUIREMENT' && !brandProcessId) return;
    setApplyingChange(true);
    try {
      const result = await api.rosters.applyChange(
        roster.id,
        buildChangePayload(false),
      );
      setImpactReport(null);
      await onRosterUpdated?.(result.roster, result.changeReport);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Failed to apply roster change',
        'error',
      );
    } finally {
      setApplyingChange(false);
    }
  }

  const effectiveTab =
    mode === 'resolver'
      ? 'resolver'
      : mode === 'simulator'
        ? 'changes'
        : activeSubTab;

  return (
    <div ref={panelRef}>
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              {effectiveTab === 'resolver' ? (
                <Sparkles className="h-4 w-4 text-teal-700" />
              ) : (
                <GitCompareArrows className="h-4 w-4 text-zinc-700" />
              )}
              {effectiveTab === 'resolver'
                ? `Coverage Gap Resolver (${gapSlots.length})`
                : 'Mid-Month Change Simulator'}
            </h3>
            <p className="text-xs text-zinc-500">
              {effectiveTab === 'resolver'
                ? 'Ranked conflict-free candidates for any uncovered or short process slot.'
                : 'Test sudden leaves or unavailability on one employee without rebuilding teammates.'}
            </p>
          </div>

          {mode === 'both' && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
              <button
                type="button"
                onClick={() => setActiveSubTab('changes')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                  activeSubTab === 'changes'
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                Change Simulator
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('resolver')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                  activeSubTab === 'resolver'
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Gap Resolver ({gapSlots.length})
              </button>
            </div>
          )}
        </div>

        {effectiveTab === 'changes' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setSimScenario('EMPLOYEE_ABSENCE');
                  setImpactReport(null);
                }}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-xs transition ${
                  simScenario === 'EMPLOYEE_ABSENCE'
                    ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-900/10'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <UserX className="h-4 w-4 shrink-0 text-teal-700" />
                <div>
                  <div className="font-semibold">Employee Leave / Unavailability</div>
                  <div className="text-[11px] text-zinc-500">
                    Test sudden leave across single-resource vs. multi-employee brands
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSimScenario('BRAND_REQUIREMENT');
                  setImpactReport(null);
                }}
                className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-xs transition ${
                  simScenario === 'BRAND_REQUIREMENT'
                    ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-900/10'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Briefcase className="h-4 w-4 shrink-0 text-teal-700" />
                <div>
                  <div className="font-semibold">Brand Requirement / Peak Rule</div>
                  <div className="text-[11px] text-zinc-500">
                    Test higher minimum staffing or calendar changes mid-month
                  </div>
                </div>
              </button>
            </div>

            {simScenario === 'EMPLOYEE_ABSENCE' ? (
            <form
              onSubmit={(e) => void handleCheckImpact(e)}
              className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Employee Affected
                </label>
                <select
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                >
                  {sortedEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employeeCode} · {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Change Status
                </label>
                <select
                  value={dayStatus}
                  onChange={(e) => {
                    setDayStatus(e.target.value);
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                >
                  {CHANGE_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Start Date
                </label>
                <input
                  type="date"
                  min={monthMinDate}
                  max={monthMaxDate}
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate < nextStart) setEndDate(nextStart);
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  End Date
                </label>
                <input
                  type="date"
                  min={startDate || monthMinDate}
                  max={monthMaxDate}
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                  required
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={300}
                  placeholder="Reason / context (e.g. Sudden medical leave)"
                  className={inputClassName}
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  id="createLeaveRecordCheckbox"
                  type="checkbox"
                  checked={createLeaveRecord}
                  onChange={(e) => setCreateLeaveRecord(e.target.checked)}
                />
                <label htmlFor="createLeaveRecordCheckbox">
                  Save to Leaves ledger too
                </label>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={checkingImpact || !employeeId}>
                  <GitCompareArrows className="h-4 w-4" />
                  {checkingImpact ? 'Analyzing...' : 'Check Change Impact'}
                </Button>
              </div>
            </form>
            ) : (
            <form
              onSubmit={(e) => void handleCheckImpact(e)}
              className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Brand &amp; Process
                </label>
                <select
                  aria-label="Brand process for rule change"
                  value={brandProcessId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setBrandProcessId(nextId);
                    const found = allBrandProcesses.find((b) => b.id === nextId);
                    if (found) {
                      setMinStaff(Math.min(20, (found.defaultMinStaff ?? 1) + 1));
                    }
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                >
                  {allBrandProcesses.map((bp) => (
                    <option key={bp.id} value={bp.id}>
                      {bp.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Rule Scope
                </label>
                <select
                  aria-label="Rule scope"
                  value={ruleScope}
                  onChange={(e) => {
                    setRuleScope(e.target.value);
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                >
                  <option value="SPECIFIC_DATE">Peak Date Override</option>
                  <option value="WHOLE_MONTH">Whole Month Rule</option>
                </select>
              </div>

              {ruleScope === 'SPECIFIC_DATE' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Peak Date
                  </label>
                  <input
                    type="date"
                    min={monthMinDate}
                    max={monthMaxDate}
                    value={specificDate}
                    onChange={(e) => {
                      setSpecificDate(e.target.value);
                      setImpactReport(null);
                    }}
                    className={inputClassName}
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Operating Calendar
                  </label>
                  <select
                    aria-label="Operating calendar override"
                    value={calendarType}
                    onChange={(e) => {
                      setCalendarType(e.target.value);
                      setImpactReport(null);
                    }}
                    className={inputClassName}
                  >
                    <option value="">Keep current calendar</option>
                    <option value="ALWAYS_365">365 Days (Incl. Sundays &amp; Holidays)</option>
                    <option value="DAILY_EXCEPT_HOLIDAYS">Daily Except Public Holidays</option>
                    <option value="SUNDAYS_AND_HOLIDAYS_OFF">Sundays &amp; Holidays Off</option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Required Staff
                </label>
                <input
                  type="number"
                  aria-label="Required staff count"
                  min={1}
                  max={20}
                  value={minStaff}
                  onChange={(e) => {
                    setMinStaff(Number(e.target.value));
                    setImpactReport(null);
                  }}
                  className={inputClassName}
                  required
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <input
                  type="text"
                  value={brandReason}
                  onChange={(e) => setBrandReason(e.target.value)}
                  maxLength={300}
                  placeholder="Reason (e.g. Weekend sale spike / new client 365-day SLA)"
                  className={inputClassName}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={checkingImpact || !brandProcessId}>
                  <GitCompareArrows className="h-4 w-4" />
                  {checkingImpact ? 'Analyzing...' : 'Check Rule Impact'}
                </Button>
              </div>
            </form>
            )}

            {impactReport && (
              <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-zinc-900">
                      Impact for{' '}
                      {impactReport.affectedEmployee?.fullName ??
                        (impactReport.affectedBrandProcess
                          ? `${impactReport.affectedBrandProcess.brandName} · ${impactReport.affectedBrandProcess.processCode}`
                          : 'selection')}{' '}
                      ({impactReport.affectedDates.length} day(s))
                    </span>
                    <Badge tone="teal">
                      {impactReport.untouchedEmployeesCount} unaffected employees
                      preserved
                    </Badge>
                    <Badge tone="slate">
                      Coverage: {impactReport.before.summary.coverageRate}%
                      <ArrowRight className="h-3 w-3" />
                      {impactReport.after.summary.coverageRate}%
                    </Badge>
                    <Badge
                      tone={
                        impactReport.delta.errorCountDiff > 0
                          ? 'rose'
                          : impactReport.delta.errorCountDiff < 0
                            ? 'emerald'
                            : 'slate'
                      }
                    >
                      Errors: {impactReport.before.summary.errorCount}
                      <ArrowRight className="h-3 w-3" />
                      {impactReport.after.summary.errorCount} (
                      {impactReport.delta.errorCountDiff > 0
                        ? `+${impactReport.delta.errorCountDiff}`
                        : impactReport.delta.errorCountDiff}
                      )
                    </Badge>
                  </div>

                  <Button
                    size="sm"
                    variant="primary"
                    disabled={applyingChange}
                    onClick={() => void handleApplyChange()}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {applyingChange
                      ? 'Applying Change...'
                      : simScenario === 'BRAND_REQUIREMENT'
                        ? 'Apply Rule Change to Brand & Roster'
                        : 'Apply Change to Roster'}
                  </Button>
                </div>

                {impactReport.absorbedSlots.length > 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" />
                      Covered by Remaining Team (
                      {impactReport.absorbedSlots.length} slot(s) absorbed cleanly)
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {impactReport.absorbedSlots.map((slot, idx) => (
                        <Badge
                          key={`${slot.brandProcessId}:${slot.date}:${idx}`}
                          tone="emerald"
                        >
                          {slot.date} · {slot.brandName} ({slot.processCode}):{' '}
                          {slot.remainingStaff}/{slot.requiredStaff} still
                          covered
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {impactReport.deficitSlots.length === 0 ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
                    No brand or process falls below minimum staffing across these
                    dates.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                      <AlertTriangle className="h-4 w-4 text-rose-600" />
                      Deficit Dates &amp; Affected Processes (
                      {impactReport.deficitSlots.length})
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                      {impactReport.deficitSlots.map((slot, idx) => (
                        <div
                          key={`${slot.brandProcessId}:${slot.date}:${idx}`}
                          className="rounded-lg border border-zinc-200 border-l-[3px] border-l-rose-500 bg-white px-3 py-2 text-xs text-zinc-900"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                              <Badge tone="rose">{slot.coverageStatus}</Badge>
                              <span className="font-mono text-[11px] text-zinc-600">
                                {slot.date}
                              </span>
                              <span>
                                {slot.brandName} · {slot.processCode}
                              </span>
                              <Badge
                                tone={
                                  slot.isSingleResourceBrand ? 'amber' : 'slate'
                                }
                              >
                                {slot.isSingleResourceBrand
                                  ? 'Single-Resource Brand'
                                  : 'Multi-Employee Brand'}
                              </Badge>
                            </div>
                            <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-700">
                              {slot.remainingStaff} / {slot.requiredStaff} staff
                              (need +{slot.deficit})
                            </span>
                          </div>

                          <div className="mt-1.5 text-[11px] text-zinc-600">
                            {slot.topCandidates.length > 0 ? (
                              <span>
                                Top backup options after applying:{' '}
                                <strong className="text-zinc-900">
                                  {slot.topCandidates
                                    .map(
                                      (c) =>
                                        `${c.fullName} (${c.employeeCode})`,
                                    )
                                    .join(', ')}
                                </strong>
                              </span>
                            ) : (
                              <span>
                                No idle backup without shift/off clash found
                                automatically.
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : gapSlots.length === 0 ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-4 text-center text-xs text-emerald-900">
            All operating brand processes are fully covered across {roster.label}
            — zero open coverage gaps to resolve.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Target Coverage Gap ({gapSlots.length} open slot(s))
                </label>
                <select
                  aria-label="Select coverage gap slot"
                  value={selectedGapKey}
                  onChange={(e) => setSelectedGapKey(e.target.value)}
                  className={inputClassName}
                >
                  {gapSlots.map((slot) => {
                    const key = `${slot.brandProcessId}:${slot.date}`;
                    return (
                      <option key={key} value={key}>
                        {slot.date} · {slot.brandName} ({slot.processCode}) —{' '}
                        {slot.assignedStaff}/{slot.requiredStaff} (
                        {slot.coverageStatus})
                      </option>
                    );
                  })}
                </select>
              </div>

              {coverOptions?.target && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge tone="slate">
                    Shift: {coverOptions.target.shiftName}
                    {coverOptions.target.shiftWindow
                      ? ` (${coverOptions.target.shiftWindow})`
                      : ''}
                  </Badge>
                  <Badge tone="rose">
                    Need +{coverOptions.target.deficit} cover
                  </Badge>
                  <Badge tone="emerald">
                    {coverOptions.eligible.length} eligible
                  </Badge>
                </div>
              )}
            </div>

            {loadingCover || !coverOptions ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                Finding conflict-free cover candidates...
              </p>
            ) : (
              <div className="space-y-3">
                {coverOptions.eligible.length === 0 ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-900">
                    No active employee is available on {coverOptions.target.date}{' '}
                    without violating a Fixed weekly off, Leave, or overlapping
                    shift window.
                  </p>
                ) : (
                  <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                    {coverOptions.eligible.map((cand) => {
                      const tier = CANDIDATE_TIER_META[cand.category] ?? {
                        label: cand.category,
                        tone: 'slate',
                      };
                      return (
                        <div
                          key={cand.employeeId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs hover:border-zinc-400 sm:flex-nowrap"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-medium text-zinc-500">
                                {cand.employeeCode}
                              </span>
                              <span className="font-semibold text-zinc-900">
                                {cand.fullName}
                              </span>
                              <Badge tone={tier.tone}>{tier.label}</Badge>
                            </div>
                            <p className="text-[11px] text-zinc-500">
                              {cand.fitLabel}
                            </p>
                          </div>

                          <Button
                            size="sm"
                            variant="secondary"
                            className="shrink-0"
                            onClick={() =>
                              onAssignCover?.({
                                employeeId: cand.employeeId,
                                date: coverOptions.target.date,
                                brandProcessId:
                                  coverOptions.target.brandProcessId,
                              })
                            }
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Preview &amp; Assign
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {coverOptions.excludedCount > 0 && (
                  <div className="text-xs">
                    <button
                      type="button"
                      onClick={() => setShowExcluded((v) => !v)}
                      className="cursor-pointer font-medium text-zinc-500 underline hover:text-zinc-800"
                    >
                      {showExcluded
                        ? 'Hide unavailable / conflicting staff'
                        : `Show why ${coverOptions.excludedCount} other employee(s) were skipped`}
                    </button>
                    {showExcluded && (
                      <div className="mt-2 grid grid-cols-1 gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5">
                        {coverOptions.excludedSample.map((ex) => (
                          <div
                            key={ex.employeeId}
                            className="text-[11px] text-zinc-600"
                          >
                            <span className="font-mono font-semibold text-zinc-800">
                              {ex.employeeCode}
                            </span>{' '}
                            {ex.fullName}: {ex.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
