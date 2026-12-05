import { useMemo, useState } from 'react';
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
  onInspectDate,
  onFindCover,
}) {
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');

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
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            {conflicts.length > 0 ? (
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            )}
            Conflict Diagnostics ({conflicts.length})
          </h3>
          <p className="text-xs text-slate-500">
            Mandatory constraint errors block publishing. Filter by rule type, brand, or
            employee and click Inspect Day to jump straight to that schedule date.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'ERROR', 'WARNING'].map((lvl) => (
            <Button
              key={lvl}
              size="sm"
              variant={severityFilter === lvl ? 'primary' : 'secondary'}
              onClick={() => setSeverityFilter(lvl)}
            >
              {lvl === 'ALL'
                ? `All (${conflicts.length})`
                : lvl === 'ERROR'
                  ? `Errors (${summary.errorCount ?? 0})`
                  : `Warnings (${summary.warningCount ?? 0})`}
            </Button>
          ))}
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="space-y-2.5 border-t border-slate-100 pt-3">
          {activeCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  categoryFilter === 'ALL'
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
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
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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
              className={`${inputClassName} w-full sm:w-52`}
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-xs text-emerald-800">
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
        <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
          {filteredConflicts.map((cf) => {
            const catMeta = CATEGORY_META[cf.category] ?? {
              label: cf.category,
              tone: 'slate',
            };
            return (
              <div
                key={cf.id}
                className={`rounded-lg border px-3 py-2.5 text-xs ${
                  cf.severity === 'ERROR'
                    ? 'border-rose-200 bg-rose-50/70 text-rose-950'
                    : 'border-amber-200 bg-amber-50/70 text-amber-950'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                    <Badge tone={cf.severity === 'ERROR' ? 'rose' : 'amber'}>
                      {cf.severity}
                    </Badge>
                    <Badge tone={catMeta.tone}>{catMeta.label}</Badge>
                    {cf.date && (
                      <Badge tone="slate" className="font-mono">
                        {cf.date}
                      </Badge>
                    )}
                    {cf.brandName && (
                      <Badge tone="sky">
                        {cf.brandName}
                        {cf.processCode ? ` · ${cf.processCode}` : ''}
                      </Badge>
                    )}
                    {cf.employee && (
                      <Badge tone="indigo">
                        {cf.employee.fullName} ({cf.employee.employeeCode})
                      </Badge>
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
                          variant="secondary"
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

                <p className="mt-1.5 font-semibold text-slate-900">{cf.title}</p>
                <p className="mt-0.5 text-slate-700">{cf.explanation}</p>
                {cf.suggestedAction && (
                  <p className="mt-0.5 text-slate-600">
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
