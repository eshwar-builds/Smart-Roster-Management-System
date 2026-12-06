import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  LayoutGrid,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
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
      return <Badge tone="slate">Weekly Off</Badge>;
    case 'PUBLIC_HOLIDAY':
      return <Badge tone="teal">Public Holiday</Badge>;
    case 'PLANNED_LEAVE':
      return <Badge tone="amber">Planned Leave</Badge>;
    case 'COMP_OFF':
      return <Badge tone="sky">Comp-Off</Badge>;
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
  pods = [],
  brands,
  employees,
  onRefresh,
  onNotify,
  onOpenSetup,
}) {
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(12);
  const [generating, setGenerating] = useState(false);
  const [showGenerateDrawer, setShowGenerateDrawer] = useState(false);

  const [selectedRunId, setSelectedRunId] = useState('');
  const [activeRoster, setActiveRoster] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [validating, setValidating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishBlockMessage, setPublishBlockMessage] = useState('');

  // Focused Priority Workspace Tabs: schedule -> conflicts -> daily -> changes
  const [workspaceTab, setWorkspaceTab] = useState('schedule');
  const [severityOverride, setSeverityOverride] = useState(null);
  const [previewMode, setPreviewMode] = useState('coverage');
  const [selectedDate, setSelectedDate] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [selectedGapTarget, setSelectedGapTarget] = useState(null);

  useEffect(() => {
    if (rosters.length === 0) {
      setSelectedRunId('');
      setActiveRoster(null);
      setPublishBlockMessage('');
      setShowGenerateDrawer(true);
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
      setShowGenerateDrawer(false);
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
    setWorkspaceTab('daily');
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
    const subjectLabel = report.affectedEmployee?.fullName
      ?? (report.affectedBrandProcess
        ? `${report.affectedBrandProcess.brandName} · ${report.affectedBrandProcess.processCode}`
        : 'change');
    if (gapCount > 0) {
      onNotify(
        `Applied change for ${subjectLabel}: ${gapCount} gap slot(s) need cover (${report.untouchedEmployeesCount} teammates preserved).`,
        'warning',
      );
    } else if (absorbedCount > 0) {
      onNotify(
        `Applied change for ${subjectLabel} cleanly — all ${absorbedCount} slot(s) remain covered!`,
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

  const currentDateIdx = availableDates.indexOf(selectedDate);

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

  const activeEmployeeCount = useMemo(
    () => employees.filter((e) => e.isActive).length,
    [employees],
  );
  const singleBrandCount = useMemo(
    () => brands.filter((b) => b.teamStructure === 'SINGLE_RESOURCE').length,
    [brands],
  );
  const multiBrandCount = useMemo(
    () => brands.length - singleBrandCount,
    [brands.length, singleBrandCount],
  );
  const openGapCount =
    (activeRoster?.summary?.uncoveredSlotCount ?? 0) +
    (activeRoster?.summary?.understaffedSlotCount ?? 0);

  return (
    <div className="space-y-4">
      {/* Layer 1: Hero Month Header & Action Bar */}
      <Card className="p-5 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold tracking-wider text-teal-800 uppercase">
              Operations Schedule Workspace
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
                <CalendarRange className="h-5 w-5 text-zinc-800" />
                {activeRoster ? `${activeRoster.label} (v${activeRoster.version})` : 'Monthly Roster'}
              </h2>

              {activeRoster && (
                activeRoster.status === 'PUBLISHED' ? (
                  <Badge tone="emerald">Published</Badge>
                ) : activeRoster.isPublishable ? (
                  <Badge tone="teal">Validated · Ready to Publish</Badge>
                ) : (
                  <Badge tone="rose">
                    Blocked · {activeRoster.summary.errorCount} Mandatory Alert(s)
                  </Badge>
                )
              )}
            </div>
            <p className="text-xs text-zinc-600 sm:text-sm">
              {activeRoster && !activeRoster.isPublishable
                ? `Review ${openGapCount} uncovered/short slot(s) in Conflicts & Resolution (for example, 365-day single-staff brands on days off) or click any matrix cell to assign cover.`
                : 'Inspect full-month team schedules, resolve staffing gaps, or simulate mid-month availability and brand rule changes.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setShowGenerateDrawer((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" />
              Generate Month
            </Button>

            {activeRoster && (
              <>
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
              </>
            )}
          </div>
        </div>

        {showGenerateDrawer && (
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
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
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Year
              </label>
              <input
                type="number"
                min={2024}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className={`${inputClassName} w-24`}
              />
            </div>
            <Button type="submit" disabled={generating || employees.length === 0}>
              <Play className="h-3.5 w-3.5" />
              {generating ? 'Generating...' : 'Generate Monthly Roster'}
            </Button>
            {rosters.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowGenerateDrawer(false)}
              >
                Cancel
              </Button>
            )}
          </form>
        )}

        {rosters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2.5">
            <span className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
              Saved Months:
            </span>
            {rosters.map((run) => {
              const isSelected = run.id === selectedRunId;
              return (
                <div
                  key={run.id}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                    isSelected
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void loadRosterDetail(run.id)}
                    className="cursor-pointer font-medium"
                  >
                    {run.label} (v{run.version})
                  </button>
                  <span
                    className={`rounded px-1 py-0.5 font-mono text-[10px] ${
                      isSelected
                        ? 'bg-white/15 text-white'
                        : 'bg-zinc-100 text-zinc-700'
                    }`}
                  >
                    {run.status === 'PUBLISHED'
                      ? 'Published'
                      : `${run.summary.coverageRate}%`}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRun(run)}
                    className={`cursor-pointer ${
                      isSelected
                        ? 'text-zinc-300 hover:text-rose-300'
                        : 'text-zinc-400 hover:text-rose-600'
                    }`}
                    aria-label={`Delete ${run.label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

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

      {loadingDetail ? (
        <Card className="p-10 text-center text-sm text-zinc-500">
          Loading monthly roster details...
        </Card>
      ) : !activeRoster ? (
        <Card className="p-10 text-center text-sm text-zinc-500">
          No monthly roster generated yet. Choose a month above and click{' '}
          <strong>Generate Monthly Roster</strong>.
        </Card>
      ) : (
        <>
          {/* Layer 2: Executive Health Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs font-medium text-zinc-500">
                Schedule Coverage
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-zinc-900 tabular-nums">
                  {activeRoster.summary.coverageRate}%
                </span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {activeRoster.summary.coveredSlotCount} /{' '}
                  {activeRoster.summary.operatingSlotCount} slots
                </span>
              </div>
            </Card>

            <button
              type="button"
              onClick={() => {
                setSeverityOverride({ value: 'ERROR', _ts: Date.now() });
                setWorkspaceTab('conflicts');
              }}
              className="cursor-pointer rounded-lg border border-zinc-200/90 bg-white p-4 text-left transition hover:border-rose-300"
            >
              <p className="text-xs font-medium text-zinc-500">
                Mandatory Alerts
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-rose-700 tabular-nums">
                  {activeRoster.summary.errorCount}
                </span>
                <span className="text-xs text-zinc-500 tabular-nums">
                  across {openGapCount} gap slot(s) · click to fix
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSeverityOverride({ value: 'WARNING', _ts: Date.now() });
                setWorkspaceTab('conflicts');
              }}
              className="cursor-pointer rounded-lg border border-zinc-200/90 bg-white p-4 text-left transition hover:border-amber-300"
            >
              <p className="text-xs font-medium text-zinc-500">
                Preference Notices
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-amber-700 tabular-nums">
                  {activeRoster.summary.warningCount}
                </span>
                <span className="text-xs text-zinc-500">
                  shifted target offs / streaks
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSetup?.('team')}
              className="cursor-pointer rounded-lg border border-zinc-200/90 bg-white p-4 text-left transition hover:border-zinc-400"
            >
              <p className="text-xs font-medium text-zinc-500">
                Team &amp; Brand Scope
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-zinc-900 tabular-nums">
                  {activeEmployeeCount}/{employees.length}
                </span>
                <span className="text-xs text-zinc-500">
                  {pods.length} pods · {singleBrandCount} single / {multiBrandCount} multi
                </span>
              </div>
            </button>
          </div>

          {/* Layer 3: Focused Priority-Ordered Workspace Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/90 p-1">
            <button
              type="button"
              onClick={() => setWorkspaceTab('schedule')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition sm:text-sm ${
                workspaceTab === 'schedule'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Schedule Views
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceTab('conflicts')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition sm:text-sm ${
                workspaceTab === 'conflicts'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Conflicts &amp; Resolution
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                  activeRoster.summary.errorCount > 0
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-zinc-200/70 text-zinc-700'
                }`}
              >
                {activeRoster.conflicts.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceTab('daily')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition sm:text-sm ${
                workspaceTab === 'daily'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Day-by-Day Inspector
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceTab('changes')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition sm:text-sm ${
                workspaceTab === 'changes'
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              Mid-Month Changes
            </button>
          </div>

          {workspaceTab === 'schedule' ? (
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
          ) : workspaceTab === 'conflicts' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-7">
                <ConflictDiagnosticsPanel
                  conflicts={activeRoster.conflicts ?? []}
                  summary={activeRoster.summary ?? {}}
                  brands={brands}
                  employees={employees}
                  severityOverride={severityOverride}
                  onInspectDate={handleInspectDate}
                  onFindCover={(brandProcessId, date) =>
                    setSelectedGapTarget({
                      brandProcessId,
                      date,
                      _ts: Date.now(),
                    })
                  }
                />
              </div>
              <div className="lg:col-span-5">
                <ChangeResolutionPanel
                  roster={activeRoster}
                  employees={employees}
                  mode="resolver"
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
              </div>
            </div>
          ) : workspaceTab === 'daily' ? (
            <Card className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('coverage')}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition ${
                      previewMode === 'coverage'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Daily Brand Coverage
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('employees')}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition ${
                      previewMode === 'employees'
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Daily Employee Statuses
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={currentDateIdx <= 0}
                    onClick={() =>
                      setSelectedDate(availableDates[currentDateIdx - 1])
                    }
                    aria-label="Previous day"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <select
                    aria-label="Inspect Day"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className={`${inputClassName} w-36 font-mono text-xs`}
                  >
                    {availableDates.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={
                      currentDateIdx < 0 ||
                      currentDateIdx >= availableDates.length - 1
                    }
                    onClick={() =>
                      setSelectedDate(availableDates[currentDateIdx + 1])
                    }
                    aria-label="Next day"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {previewMode === 'coverage' ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
                    <thead className="bg-zinc-50 text-xs font-medium text-zinc-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Brand &amp; Process</th>
                        <th className="px-3 py-2.5">Shift</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5">Staffing</th>
                        <th className="px-3 py-2.5">Assigned Workers</th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {dayCoverages.map((cov) => {
                        const hasGap =
                          cov.isOperatingDay &&
                          (cov.coverageStatus === 'UNCOVERED' ||
                            cov.coverageStatus === 'UNDERSTAFFED');
                        return (
                          <tr key={cov.id} className="hover:bg-zinc-50/70">
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-medium text-zinc-900">
                                  {cov.brandName}
                                </span>
                                <Badge tone="teal" className="font-mono">
                                  {cov.processCode}
                                </Badge>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-zinc-600 whitespace-nowrap">
                              {cov.shiftName}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {coverageBadge(cov.coverageStatus)}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-zinc-700 whitespace-nowrap tabular-nums">
                              {cov.isOperatingDay
                                ? `${cov.assignedStaff} / ${cov.requiredStaff} required`
                                : 'Closed'}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-zinc-600">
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
                                <span className="text-xs text-zinc-400">—</span>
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
                  <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
                    <thead className="bg-zinc-50 text-xs font-medium text-zinc-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Employee</th>
                        <th className="px-3 py-2.5">Day Status</th>
                        <th className="px-3 py-2.5">Assigned Processes</th>
                        <th className="px-3 py-2.5">Notes</th>
                        <th className="px-3 py-2.5 text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {dayEntries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-zinc-50/70">
                          <td className="px-3 py-2.5">
                            <span className="font-mono text-xs font-medium text-zinc-500">
                              {entry.employee.employeeCode}
                            </span>{' '}
                            <span className="font-medium text-zinc-900">
                              {entry.employee.fullName}
                            </span>
                            {entry.isManualOverride && (
                              <Badge tone="slate" className="ml-1.5 text-[10px]">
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
                                <span className="text-xs text-zinc-400">—</span>
                              ) : (
                                entry.assignedBrandProcessIds.map((id) => (
                                  <Badge key={id} tone="emerald">
                                    {brandProcessNameById.get(id) ?? id}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-zinc-600">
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
          ) : (
            <ChangeResolutionPanel
              roster={activeRoster}
              employees={employees}
              brands={brands}
              mode="simulator"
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
          )}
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
