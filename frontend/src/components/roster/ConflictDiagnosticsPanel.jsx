import { useEffect, useMemo, useState } from 'react';
import {
  CalendarSearch,
  CheckCircle2,
  FilterX,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { Badge, Button, Card, inputClassName } from '../ui/primitives';

const CATEGORY_META = {
  UNCOVERED_PROCESS: { label: 'Uncovered Process', tone: 'rose' },
  UNDERSTAFFED_PROCESS: { label: 'Understaffed Process', tone: 'rose' },
  OFF_LEAVE_CONFLICT: { label: 'Off / Leave Gap', tone: 'rose' },
  MULTI_BRAND_CASCADE: { label: 'Multi-Brand Cascade', tone: 'rose' },
  WORKLOAD_OVERLOAD: { label: 'Inactive / Leave Overlap', tone: 'rose' },
  INCOMPATIBLE_SHIFT: { label: 'Shift Conflict', tone: 'rose' },
  PREFERENCE_OVERRIDDEN: { label: 'Preference / Weekly Off', tone: 'amber' },
  CONSECUTIVE_DAYS_EXCEEDED: { label: 'Work Streak Limit', tone: 'amber' },
};

const CATEGORY_ORDER = Object.keys(CATEGORY_META);

export function ConflictDiagnosticsPanel({
  conflicts = [],
  summary = {},
  brands = [],
  employees = [],
  severityOverride = null,
  onInspectDate,
  onFindCover,
}) {
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');

  useEffect(() => {
    if (severityOverride?.value) {
      setSeverityFilter(severityOverride.value);
    }
  }, [severityOverride]);

  const categoryCounts = useMemo(() => {
    if (summary.byCategory) return summary.byCategory;
    const counts = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, 0]));
    for (const cf of conflicts) {
      if (counts[cf.category] !== undefined) counts[cf.category] += 1;
    }
    return counts;
  }, [conflicts, summary.byCategory]);

  const activeCategories = useMemo(
    () => CATEGORY_ORDER.filter((cat) => (categoryCounts[cat] ?? 0) > 0),
    [categoryCounts],
  );

  const filteredConflicts = useMemo(() => {
    return conflicts.filter((cf) => {
      if (severityFilter !== 'ALL' && cf.severity !== severityFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL' && cf.category !== categoryFilter) {
        return false;
      }
      if (brandFilter !== 'ALL' && cf.brandId !== brandFilter) {
        return false;
      }
      if (employeeFilter !== 'ALL' && cf.employeeId !== employeeFilter) {
        return false;
      }
      return true;
    });
  }, [conflicts, severityFilter, categoryFilter, brandFilter, employeeFilter]);

  const hasActiveFilters =
    severityFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    brandFilter !== 'ALL' ||
    employeeFilter !== 'ALL';

  function resetFilters() {
    setSeverityFilter('ALL');
    setCategoryFilter('ALL');
    setBrandFilter('ALL');
    setEmployeeFilter('ALL');
  }

  return (
    <Card className="p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
            {conflicts.length > 0 ? (
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            Conflict Diagnostics ({conflicts.length})
          </h3>
          <p className="text-xs text-zinc-500">
            Blocking errors must be resolved before publishing. Click Find Cover
            or Inspect Day to fix an item.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/80 p-1">
          {['ALL', 'ERROR', 'WARNING'].map((lvl) => {
            const active = severityFilter === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setSeverityFilter(lvl)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {lvl === 'ALL'
                  ? `All (${conflicts.length})`
                  : lvl === 'ERROR'
                    ? `Errors (${summary.errorCount ?? 0})`
                    : `Warnings (${summary.warningCount ?? 0})`}
              </button>
            );
          })}
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="space-y-2.5 border-t border-zinc-100 pt-3">
          {activeCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  categoryFilter === 'ALL'
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                All Categories
              </button>
              {activeCategories.map((cat) => {
                const meta = CATEGORY_META[cat];
                const isSelected = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) => (prev === cat ? 'ALL' : cat))
                    }
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      isSelected
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {meta.label} ({categoryCounts[cat]})
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter conflicts by brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className={`${inputClassName} w-full sm:w-48`}
            >
              <option value="ALL">All Brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter conflicts by employee"
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className={`${inputClassName} w-full sm:w-56`}
            >
              <option value="ALL">All Employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeCode})
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <FilterX className="h-3.5 w-3.5" />
                Reset Filters
              </Button>
            )}
          </div>
        </div>
      )}

      {filteredConflicts.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-xs text-emerald-900">
          <span>
            {conflicts.length === 0
              ? 'Zero constraint violations or warnings found. This roster is ready to publish.'
              : 'No conflicts match the selected filters.'}
          </span>
          {hasActiveFilters && (
            <Button size="sm" variant="secondary" onClick={resetFilters}>
              Clear Filters
            </Button>
          )}
        </div>
      ) : (
        <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
          {filteredConflicts.map((cf) => {
            const catMeta = CATEGORY_META[cf.category] ?? {
              label: cf.category,
              tone: 'slate',
            };
            const isError = cf.severity === 'ERROR';
            return (
              <div
                key={cf.id}
                className={`rounded-lg border border-l-[3px] px-3 py-2.5 text-xs ${
                  isError
                    ? 'border-zinc-200 border-l-rose-500 bg-white text-zinc-900'
                    : 'border-zinc-200 border-l-amber-500 bg-white text-zinc-900'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={isError ? 'rose' : 'amber'}>
                      {cf.severity}
                    </Badge>
                    <Badge tone="slate">{catMeta.label}</Badge>
                    {cf.date && (
                      <span className="font-mono text-[11px] font-medium text-zinc-600">
                        {cf.date}
                      </span>
                    )}
                    {cf.brandName && (
                      <Badge tone="teal">
                        {cf.brandName}
                        {cf.processCode ? ` · ${cf.processCode}` : ''}
                      </Badge>
                    )}
                    {cf.employee && (
                      <span className="text-[11px] font-medium text-zinc-700">
                        · {cf.employee.fullName} ({cf.employee.employeeCode})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {cf.date &&
                      cf.brandProcessId &&
                      (cf.category === 'UNCOVERED_PROCESS' ||
                        cf.category === 'UNDERSTAFFED_PROCESS') &&
                      onFindCover && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            onFindCover(cf.brandProcessId, cf.date)
                          }
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Find Cover
                        </Button>
                      )}
                    {cf.date && onInspectDate && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          onInspectDate(
                            cf.date,
                            cf.employeeId,
                            Boolean(cf.brandProcessId),
                          )
                        }
                      >
                        <CalendarSearch className="h-3.5 w-3.5" />
                        Inspect Day
                      </Button>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 font-semibold text-zinc-900">{cf.title}</p>
                <p className="mt-0.5 text-zinc-600">{cf.explanation}</p>
                {cf.suggestedAction && (
                  <p className="mt-0.5 text-zinc-500">
                    Suggested fix: {cf.suggestedAction}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
