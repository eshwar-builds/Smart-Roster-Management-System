import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  ShieldCheck,
  Sparkles,
  UserPlus,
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
  COMPATIBLE_SHIFT: { label: 'Compatible Shift', tone: 'sky' },
  FLEXIBLE_OFF_SWAP: { label: 'Flexible Off Swap', tone: 'amber' },
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function ChangeResolutionPanel({
  roster,
  employees = [],
  selectedGapTarget = null,
  onAssignCover,
  onRosterUpdated,
  onNotify,
}) {
  const panelRef = useRef(null);
  const [activeSubTab, setActiveSubTab] = useState('changes');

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

  // Tab 1: Incremental Mid-Month Change Simulator state
  const [employeeId, setEmployeeId] = useState('');
  const [dayStatus, setDayStatus] = useState('PLANNED_LEAVE');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [createLeaveRecord, setCreateLeaveRecord] = useState(false);

  const [checkingImpact, setCheckingImpact] = useState(false);
  const [applyingChange, setApplyingChange] = useState(false);
  const [impactReport, setImpactReport] = useState(null);

  // Tab 2: Coverage Gap Resolver state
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
    if (!roster?.id) return;
    setImpactReport(null);
    const defaultDay = `${roster.year}-${pad2(roster.month)}-10`;
    setStartDate(defaultDay);
    setEndDate(defaultDay);
  }, [roster?.id, roster?.year, roster?.month]);

  useEffect(() => {
    if (!selectedGapTarget?.brandProcessId || !selectedGapTarget?.date) return;
    setActiveSubTab('resolver');
    setSelectedGapKey(
      `${selectedGapTarget.brandProcessId}:${selectedGapTarget.date}`,
    );
    panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selectedGapTarget]);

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

  async function handleCheckImpact(e) {
    e.preventDefault();
    if (!roster?.id || !employeeId || !startDate || !endDate) return;
    setCheckingImpact(true);
    try {
      const report = await api.rosters.previewChangeImpact(roster.id, {
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId,
        startDate,
        endDate,
        dayStatus,
        reason: reason.trim() || null,
        createLeaveRecord: false,
      });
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
    if (!roster?.id || !employeeId || !startDate || !endDate) return;
    setApplyingChange(true);
    try {
      const result = await api.rosters.applyChange(roster.id, {
        changeType: 'EMPLOYEE_ABSENCE',
        employeeId,
        startDate,
        endDate,
        dayStatus,
        reason: reason.trim() || null,
        createLeaveRecord,
      });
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

  return (
    <div ref={panelRef}>
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <GitCompareArrows className="h-4 w-4 text-indigo-600" />
              Mid-Month Changes &amp; Coverage Gap Resolution
            </h3>
            <p className="text-xs text-slate-500">
              Evaluate sudden leaves or availability drops without rebuilding
              other teammates, and find eligible replacement staff for any gap.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={activeSubTab === 'changes' ? 'primary' : 'secondary'}
              onClick={() => setActiveSubTab('changes')}
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              Mid-Month Change Simulator
            </Button>
            <Button
              size="sm"
              variant={activeSubTab === 'resolver' ? 'primary' : 'secondary'}
              onClick={() => setActiveSubTab('resolver')}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Coverage Gap Resolver ({gapSlots.length})
            </Button>
          </div>
        </div>

        {activeSubTab === 'changes' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => void handleCheckImpact(e)}
              className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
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

              <div className="flex items-center gap-2 text-xs text-slate-700">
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

            {impactReport && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      Impact for {impactReport.affectedEmployee?.fullName} (
                      {impactReport.affectedDates.length} day(s))
                    </span>
                    <Badge tone="indigo">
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
                      : 'Apply Change to Roster'}
                  </Button>
                </div>

                {impactReport.absorbedSlots.length > 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-950">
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
                    dates!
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
                          className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-950"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                              <Badge tone="rose">{slot.coverageStatus}</Badge>
                              <Badge tone="slate" className="font-mono">
                                {slot.date}
                              </Badge>
                              <span>
                                {slot.brandName} · {slot.processCode}
                              </span>
                              <Badge
                                tone={
                                  slot.isSingleResourceBrand ? 'amber' : 'sky'
                                }
                              >
                                {slot.isSingleResourceBrand
                                  ? 'Single-Resource Brand'
                                  : 'Multi-Employee Brand'}
                              </Badge>
                            </div>
                            <span className="font-mono text-[11px] font-semibold">
                              {slot.remainingStaff} / {slot.requiredStaff} staff
                              (need +{slot.deficit})
                            </span>
                          </div>

                          <div className="mt-1.5 text-[11px] text-slate-700">
                            {slot.topCandidates.length > 0 ? (
                              <span>
                                Top backup options after applying:{' '}
                                <strong>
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
            — zero open coverage gaps to resolve!
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="w-full sm:w-[430px]">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Select Coverage Gap ({gapSlots.length} open slot(s))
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
                  <Badge tone="indigo">
                    Shift: {coverOptions.target.shiftName}
                    {coverOptions.target.shiftWindow
                      ? ` (${coverOptions.target.shiftWindow})`
                      : ''}
                  </Badge>
                  <Badge tone="rose">
                    Need +{coverOptions.target.deficit} cover
                  </Badge>
                  <Badge tone="emerald">
                    {coverOptions.eligible.length} eligible candidate(s)
                  </Badge>
                </div>
              )}
            </div>

            {loadingCover || !coverOptions ? (
              <p className="py-6 text-center text-xs text-slate-500">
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
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {coverOptions.eligible.map((cand) => {
                      const tier = CANDIDATE_TIER_META[cand.category] ?? {
                        label: cand.category,
                        tone: 'slate',
                      };
                      return (
                        <div
                          key={cand.employeeId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:border-indigo-300"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-indigo-700">
                                {cand.employeeCode}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {cand.fullName}
                              </span>
                              <Badge tone={tier.tone}>{tier.label}</Badge>
                            </div>
                            <p className="text-[11px] text-slate-600">
                              {cand.fitLabel}
                            </p>
                          </div>

                          <Button
                            size="sm"
                            variant="secondary"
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
                      className="cursor-pointer font-medium text-slate-500 underline hover:text-slate-800"
                    >
                      {showExcluded
                        ? 'Hide unavailable / conflicting staff'
                        : `Show why ${coverOptions.excludedCount} other employee(s) were skipped`}
                    </button>
                    {showExcluded && (
                      <div className="mt-2 grid grid-cols-1 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-2">
                        {coverOptions.excludedSample.map((ex) => (
                          <div
                            key={ex.employeeId}
                            className="text-[11px] text-slate-600"
                          >
                            <span className="font-mono font-semibold text-slate-800">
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
