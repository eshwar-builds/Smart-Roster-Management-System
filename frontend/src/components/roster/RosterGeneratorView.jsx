import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Pencil,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Badge, Button, Card, inputClassName } from '../ui/primitives';
import { ChangeResolutionPanel } from './ChangeResolutionPanel';
import { ConflictDiagnosticsPanel } from './ConflictDiagnosticsPanel';
import { EditRosterEntryModal } from './EditRosterEntryModal';
import { RosterViewsHub } from './RosterViewsHub';

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

function dayStatusBadge(status) {
  switch (status) {
    case 'WORKING':
      return <Badge tone="emerald">Working</Badge>;
    case 'WEEKLY_OFF':
      return <Badge tone="sky">Weekly Off</Badge>;
    case 'PUBLIC_HOLIDAY':
      return <Badge tone="indigo">Public Holiday</Badge>;
    case 'PLANNED_LEAVE':
      return <Badge tone="amber">Planned Leave</Badge>;
    case 'COMP_OFF':
      return <Badge tone="indigo">Comp-Off</Badge>;
    default:
      return <Badge tone="rose">Unavailable</Badge>;
  }
}

function coverageBadge(status) {
  switch (status) {
    case 'COVERED':
      return <Badge tone="emerald">Covered</Badge>;
    case 'UNDERSTAFFED':
      return <Badge tone="amber">Understaffed</Badge>;
    case 'UNCOVERED':
      return <Badge tone="rose">Uncovered</Badge>;
    default:
      return <Badge tone="slate">Closed</Badge>;
  }
}

export function RosterGeneratorView({
  rosters,
  brands,
  employees,
  onRefresh,
  onNotify,
}) {
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(12);
  const [generating, setGenerating] = useState(false);

  const [selectedRunId, setSelectedRunId] = useState('');
  const [activeRoster, setActiveRoster] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [validating, setValidating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishBlockMessage, setPublishBlockMessage] = useState('');

  const [previewMode, setPreviewMode] = useState('coverage');
  const [selectedDate, setSelectedDate] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [selectedGapTarget, setSelectedGapTarget] = useState(null);
  const previewSectionRef = useRef(null);

  useEffect(() => {
    if (rosters.length === 0) {
      setSelectedRunId('');
      setActiveRoster(null);
      setPublishBlockMessage('');
      return;
    }
    const exists = rosters.some((r) => r.id === selectedRunId);
    if (!selectedRunId || !exists) {
      void loadRosterDetail(rosters[0].id);
    }
  }, [rosters, selectedRunId]);

  async function loadRosterDetail(id) {
    setSelectedRunId(id);
    setPublishBlockMessage('');
    setLoadingDetail(true);
    try {
      const detail = await api.rosters.getById(id);
      setActiveRoster(detail);
      const firstDate = detail.coverages?.[0]?.date ?? detail.entries?.[0]?.date ?? '';
      setSelectedDate(firstDate);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to load roster details',
        'error',
      );
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleGenerate(e) {
    e.preventDefault();
    setGenerating(true);
    setPublishBlockMessage('');
    try {
      const generated = await api.rosters.generate({
        year: Number(year),
        month: Number(month),
      });
      await onRefresh();
      setActiveRoster(generated);
      setSelectedRunId(generated.id);
      const firstDate =
        generated.coverages?.[0]?.date ?? generated.entries?.[0]?.date ?? '';
      setSelectedDate(firstDate);

      if (generated.summary.errorCount > 0) {
        onNotify(
          `Generated ${generated.label} (v${generated.version}) with ${generated.summary.errorCount} conflict(s) needing attention.`,
          'warning',
        );
      } else {
        onNotify(
          `Generated ${generated.label} (v${generated.version}) cleanly with 100% coverage!`,
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to generate monthly roster',
        'error',
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleValidateRoster() {
    if (!activeRoster) return;
    setValidating(true);
    setPublishBlockMessage('');
    try {
      const validated = await api.rosters.validate(activeRoster.id);
      await onRefresh();
      setActiveRoster(validated);
      if (validated.summary.errorCount > 0) {
        onNotify(
          `Re-validated ${validated.label}: ${validated.summary.errorCount} mandatory error(s) found.`,
          'warning',
        );
      } else {
        onNotify(
          `Re-validated ${validated.label}: zero mandatory errors — ready to publish.`,
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to validate roster',
        'error',
      );
    } finally {
      setValidating(false);
    }
  }

  async function handlePublishRoster() {
    if (!activeRoster) return;
    setPublishing(true);
    setPublishBlockMessage('');
    try {
      const published = await api.rosters.publish(activeRoster.id);
      await onRefresh();
      setActiveRoster(published);
      onNotify(`Published ${published.label} (v${published.version})!`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Cannot publish roster while errors remain.';
      setPublishBlockMessage(message);
      onNotify(message, 'error');
      await onRefresh();
      const fresh = await api.rosters.getById(activeRoster.id);
      setActiveRoster(fresh);
    } finally {
      setPublishing(false);
    }
  }

  async function handleDeleteRun(run) {
    if (!window.confirm(`Delete generated roster "${run.label}" (v${run.version})?`)) {
      return;
    }
    try {
      await api.rosters.remove(run.id);
      await onRefresh();
      if (selectedRunId === run.id) {
        setSelectedRunId('');
        setActiveRoster(null);
      }
      onNotify(`Deleted roster "${run.label}".`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete roster',
        'error',
      );
    }
  }

  function jumpToDatePreview(date, targetMode) {
    setSelectedDate(date);
    setPreviewMode(targetMode);
    previewSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  function handleInspectDate(date, _employeeId, hasBrandProcess) {
    jumpToDatePreview(date, hasBrandProcess ? 'coverage' : 'employees');
  }

  async function handleEditSaved(result) {
    setPublishBlockMessage('');
    setActiveRoster(result.roster);
    await onRefresh();
    const { delta, resolvedConflicts, introducedConflicts } = result.editImpact;
    if (introducedConflicts.length > 0 && delta.errorCountDiff > 0) {
      onNotify(
        `Saved edit with ${introducedConflicts.length} new alert(s) (${result.roster.summary.errorCount} mandatory errors remaining).`,
        'warning',
      );
    } else if (resolvedConflicts.length > 0) {
      onNotify(
        `Saved manual edit — resolved ${resolvedConflicts.length} conflict(s)!`,
      );
    } else {
      onNotify(`Saved manual edit for ${result.editImpact.proposedEntry.date}.`);
    }
  }

  async function handleChangeApplied(updatedRoster, report) {
    setPublishBlockMessage('');
    setActiveRoster(updatedRoster);
    await onRefresh();
    const gapCount = report.deficitSlots?.length ?? 0;
    const absorbedCount = report.absorbedSlots?.length ?? 0;
    if (gapCount > 0) {
      onNotify(
        `Applied change for ${report.affectedEmployee?.fullName ?? 'employee'}: ${gapCount} gap slot(s) need cover (${report.untouchedEmployeesCount} teammates preserved).`,
        'warning',
      );
    } else if (absorbedCount > 0) {
      onNotify(
        `Applied change cleanly — remaining teammates absorbed all ${absorbedCount} slot(s) with zero new gaps!`,
      );
    } else {
      onNotify('Applied mid-month roster change cleanly.');
    }
  }

  const availableDates = useMemo(() => {
    if (!activeRoster) return [];
    const set = new Set([
      ...(activeRoster.coverages ?? []).map((c) => c.date),
      ...(activeRoster.entries ?? []).map((e) => e.date),
    ]);
    return [...set].sort();
  }, [activeRoster]);

  const brandProcessNameById = useMemo(() => {
    const map = new Map();
    for (const b of brands) {
      for (const bp of b.brandProcesses ?? []) {
        map.set(bp.id, `${b.name}: ${bp.process.code}`);
      }
    }
    return map;
  }, [brands]);

  const employeeNameById = useMemo(
    () => new Map(employees.map((e) => [e.id, `${e.fullName} (${e.employeeCode})`])),
    [employees],
  );

  const dayCoverages = useMemo(() => {
    if (!activeRoster || !selectedDate) return [];
    return (activeRoster.coverages ?? []).filter((c) => c.date === selectedDate);
  }, [activeRoster, selectedDate]);

  const dayEntries = useMemo(() => {
    if (!activeRoster || !selectedDate) return [];
    return (activeRoster.entries ?? []).filter((e) => e.date === selectedDate);
  }, [activeRoster, selectedDate]);

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <CalendarRange className="h-4 w-4 text-indigo-600" />
              Generate Monthly Roster
            </h2>
            <p className="text-xs text-slate-500">
              Pick a month and year to generate daily working schedules, weekly offs,
              and brand coverage checks.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="flex flex-wrap items-end gap-3"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Month
              </label>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className={`${inputClassName} w-40`}
              >
                {MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Year
              </label>
              <input
                type="number"
                min={2024}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className={`${inputClassName} w-28`}
              />
            </div>
            <Button type="submit" disabled={generating || employees.length === 0}>
              <Play className="h-4 w-4" />
              {generating ? 'Generating...' : 'Generate Monthly Roster'}
            </Button>
          </form>
        </div>

        {rosters.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-medium text-slate-600">
              Saved Rosters:
            </span>
            {rosters.map((run) => {
              const isSelected = run.id === selectedRunId;
              return (
                <div
                  key={run.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                    isSelected
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void loadRosterDetail(run.id)}
                    className="cursor-pointer font-medium"
                  >
                    {run.label} (v{run.version})
                  </button>
                  <Badge
                    tone={
                      run.status === 'PUBLISHED'
                        ? 'indigo'
                        : run.summary.errorCount > 0
                          ? 'amber'
                          : 'emerald'
                    }
                  >
                    {run.status === 'PUBLISHED'
                      ? 'Published'
                      : `${run.summary.coverageRate}%`}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRun(run)}
                    className="cursor-pointer text-slate-400 hover:text-rose-600"
                    aria-label={`Delete ${run.label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {loadingDetail ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Loading monthly roster details...
        </Card>
      ) : !activeRoster ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          No monthly roster generated yet. Choose a month above and click{' '}
          <strong>Generate Monthly Roster</strong>.
        </Card>
      ) : (
        <>
          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {activeRoster.label} (v{activeRoster.version})
                </span>
                {activeRoster.status === 'PUBLISHED' ? (
                  <Badge tone="emerald">Published</Badge>
                ) : activeRoster.isPublishable ? (
                  <Badge tone="indigo">Validated · Ready to Publish</Badge>
                ) : (
                  <Badge tone="rose">
                    Blocked · {activeRoster.summary.errorCount} Mandatory Error(s)
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={validating || publishing}
                  onClick={() => void handleValidateRoster()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${validating ? 'animate-spin' : ''}`}
                  />
                  {validating ? 'Re-Validating...' : 'Re-Validate Roster'}
                </Button>

                {activeRoster.status === 'PUBLISHED' ? (
                  <Button size="sm" variant="secondary" disabled>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Published
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant={activeRoster.isPublishable ? 'primary' : 'secondary'}
                    disabled={publishing || validating}
                    onClick={() => void handlePublishRoster()}
                  >
                    {activeRoster.isPublishable ? (
                      <Send className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-rose-600" />
                    )}
                    {publishing ? 'Publishing...' : 'Publish Roster'}
                  </Button>
                )}
              </div>
            </div>

            {publishBlockMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{publishBlockMessage}</span>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Active Roster ({activeRoster.label})
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {activeRoster.summary.coverageRate}%
              </p>
              <p className="text-xs text-slate-500">
                v{activeRoster.version} · {activeRoster.status.replace(/_/g, ' ')}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Covered Open Slots
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {activeRoster.summary.coveredSlotCount}
              </p>
              <p className="text-xs text-slate-500">
                of {activeRoster.summary.operatingSlotCount} operating process-days
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Coverage Gaps / Errors
              </p>
              <p className="mt-1 text-2xl font-bold text-rose-700">
                {activeRoster.summary.errorCount}
              </p>
              <p className="text-xs text-slate-500">
                {activeRoster.summary.uncoveredSlotCount} uncovered ·{' '}
                {activeRoster.summary.understaffedSlotCount} short
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Soft Preference Warnings
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {activeRoster.summary.warningCount}
              </p>
              <p className="text-xs text-slate-500">
                shifted flexible offs or streak notes
              </p>
            </Card>
          </div>

          <RosterViewsHub
            activeRoster={activeRoster}
            onSelectDay={jumpToDatePreview}
            onEditCell={({ employeeId, date }) =>
              setEditTarget({
                employeeId,
                date,
                suggestedBrandProcessId: null,
                allowEmployeeSwitch: false,
              })
            }
            onNotify={onNotify}
          />

          <ConflictDiagnosticsPanel
            conflicts={activeRoster.conflicts ?? []}
            summary={activeRoster.summary ?? {}}
            brands={brands}
            employees={employees}
            onInspectDate={handleInspectDate}
            onFindCover={(brandProcessId, date) =>
              setSelectedGapTarget({
                brandProcessId,
                date,
                _ts: Date.now(),
              })
            }
          />

          <ChangeResolutionPanel
            roster={activeRoster}
            employees={employees}
            selectedGapTarget={selectedGapTarget}
            onAssignCover={({ employeeId, date, brandProcessId }) =>
              setEditTarget({
                employeeId,
                date,
                suggestedBrandProcessId: brandProcessId,
                allowEmployeeSwitch: false,
              })
            }
            onRosterUpdated={handleChangeApplied}
            onNotify={onNotify}
          />

          <div ref={previewSectionRef}>
          <Card className="p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={previewMode === 'coverage' ? 'primary' : 'secondary'}
                  onClick={() => setPreviewMode('coverage')}
                >
                  Daily Brand Coverage
                </Button>
                <Button
                  size="sm"
                  variant={previewMode === 'employees' ? 'primary' : 'secondary'}
                  onClick={() => setPreviewMode('employees')}
                >
                  Daily Employee Statuses
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-700">
                  Inspect Day:
                </label>
                <select
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className={`${inputClassName} w-44`}
                >
                  {availableDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {previewMode === 'coverage' ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Brand &amp; Process</th>
                      <th className="px-3 py-2.5">Shift</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Staffing</th>
                      <th className="px-3 py-2.5">Assigned Workers</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dayCoverages.map((cov) => {
                      const hasGap =
                        cov.isOperatingDay &&
                        (cov.coverageStatus === 'UNCOVERED' ||
                          cov.coverageStatus === 'UNDERSTAFFED');
                      return (
                        <tr key={cov.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5">
                            <span className="font-medium text-slate-900">
                              {cov.brandName}
                            </span>{' '}
                            <Badge tone="indigo" className="font-mono">
                              {cov.processCode}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">
                            {cov.shiftName}
                          </td>
                          <td className="px-3 py-2.5">
                            {coverageBadge(cov.coverageStatus)}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-700">
                            {cov.isOperatingDay
                              ? `${cov.assignedStaff} / ${cov.requiredStaff} required`
                              : 'Closed'}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">
                            {cov.assignedEmployeeIds.length === 0
                              ? cov.isOperatingDay
                                ? 'None available'
                                : '—'
                              : cov.assignedEmployeeIds
                                  .map((id) => employeeNameById.get(id) ?? id)
                                  .join(', ')}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {hasGap ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  setEditTarget({
                                    employeeId: '',
                                    date: selectedDate,
                                    suggestedBrandProcessId: cov.brandProcessId,
                                    allowEmployeeSwitch: true,
                                  })
                                }
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Assign Cover
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Employee</th>
                      <th className="px-3 py-2.5">Day Status</th>
                      <th className="px-3 py-2.5">Assigned Processes</th>
                      <th className="px-3 py-2.5">Notes</th>
                      <th className="px-3 py-2.5 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dayEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-xs font-semibold text-indigo-700">
                            {entry.employee.employeeCode}
                          </span>{' '}
                          <span className="font-medium text-slate-900">
                            {entry.employee.fullName}
                          </span>
                          {entry.isManualOverride && (
                            <Badge tone="indigo" className="ml-1.5 text-[10px]">
                              Manual
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {dayStatusBadge(entry.dayStatus)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {entry.assignedBrandProcessIds.length === 0 ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : (
                              entry.assignedBrandProcessIds.map((id) => (
                                <Badge key={id} tone="emerald">
                                  {brandProcessNameById.get(id) ?? id}
                                </Badge>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">
                          {entry.notes || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setEditTarget({
                                employeeId: entry.employeeId,
                                date: selectedDate,
                                suggestedBrandProcessId: null,
                                allowEmployeeSwitch: false,
                              })
                            }
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          </div>
        </>
      )}

      <EditRosterEntryModal
        open={Boolean(editTarget)}
        roster={activeRoster}
        initialTarget={editTarget}
        employees={employees}
        brands={brands}
        onClose={() => setEditTarget(null)}
        onSaved={handleEditSaved}
        onNotify={onNotify}
      />
    </div>
  );
}
