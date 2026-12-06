import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Link2,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react';
import { AssignmentsView } from './components/management/AssignmentsView';
import { BrandsProcessesView } from './components/management/BrandsProcessesView';
import { TeamManagementView } from './components/management/TeamManagementView';
import { WorkingRulesView } from './components/management/WorkingRulesView';
import { RosterGeneratorView } from './components/roster/RosterGeneratorView';
import { Button, Card } from './components/ui/primitives';
import { api, API_BASE_URL } from './lib/api';

export function App() {
  // Roster is the main Home workspace; operational catalogs live in secondary setup tabs.
  const [activeTab, setActiveTab] = useState('roster');
  const [health, setHealth] = useState(null);
  const [pods, setPods] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [brands, setBrands] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [rosters, setRosters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [slowWakeNotice, setSlowWakeNotice] = useState(false);
  const [banner, setBanner] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setBanner({ message, type });
  }, []);

  const refreshAll = useCallback(async () => {
    async function loadWorkspaceOnce() {
      return Promise.all([
        api.health(),
        api.pods.list(),
        api.employees.list(),
        api.shifts.list(),
        api.processes.list(),
        api.brands.list(),
        api.assignments.list(),
        api.holidays.list(),
        api.leaves.list(),
        api.rosters.list(),
      ]);
    }

    const wakeTimer = setTimeout(() => setSlowWakeNotice(true), 2500);
    try {
      let results;
      const retryDelaysMs = [1500, 3500];
      let lastError = null;
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
        try {
          results = await loadWorkspaceOnce();
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (attempt < retryDelaysMs.length) {
            await new Promise((resolve) =>
              setTimeout(resolve, retryDelaysMs[attempt]),
            );
          }
        }
      }
      if (!results) {
        throw lastError ?? new Error('Failed to load workspace data');
      }

      const [
        healthRes,
        podsRes,
        employeesRes,
        shiftsRes,
        processesRes,
        brandsRes,
        assignmentsRes,
        holidaysRes,
        leavesRes,
        rostersRes,
      ] = results;

      setHealth(healthRes);
      setPods(podsRes);
      setEmployees(employeesRes);
      setShifts(shiftsRes);
      setProcesses(processesRes);
      setBrands(brandsRes);
      setAssignments(assignmentsRes);
      setHolidays(holidaysRes);
      setLeaves(leavesRes);
      setRosters(rostersRes);
      setBanner((prev) => (prev?.type === 'error' ? null : prev));
    } catch (err) {
      setHealth(null);
      const rawMessage =
        err instanceof Error
          ? err.message
          : 'Failed to load workspace data from backend';
      const friendlyMessage =
        rawMessage === 'Failed to fetch'
          ? `Cannot reach the API server (${API_BASE_URL}). Free cloud servers can take ~30–50 seconds to wake up — wait a moment and click Refresh.`
          : rawMessage;
      notify(friendlyMessage, 'error');
    } finally {
      clearTimeout(wakeTimer);
      setSlowWakeNotice(false);
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const activeAssignmentsCount = useMemo(
    () => assignments.filter((a) => a.isActive).length,
    [assignments],
  );

  const setupTabs = [
    {
      id: 'team',
      label: 'Team & Pods',
      icon: Users,
      count: employees.length,
    },
    {
      id: 'brands',
      label: 'Brands & Shifts',
      icon: Briefcase,
      count: brands.length,
    },
    {
      id: 'assignments',
      label: 'Assignments',
      icon: Link2,
      count: activeAssignmentsCount,
    },
    {
      id: 'rules',
      label: 'Rules & Leaves',
      icon: CalendarDays,
      count: holidays.length + leaves.length,
    },
  ];

  const isConnected = health?.database === 'connected';

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-xs font-semibold tracking-tight text-white">
              DS
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-zinc-900 sm:text-base">
                Smart Roster
              </h1>
              <p className="text-[11px] text-zinc-500">
                DataStraw CX &amp; D2C Operations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                isConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isConnected ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              />
              {isConnected ? 'Neon DB Connected' : 'Backend / DB Offline'}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refreshAll()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        <nav
          aria-label="Workspace navigation"
          className="border-t border-zinc-100 bg-white"
        >
          <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                activeTab === 'roster'
                  ? 'border-zinc-900 text-zinc-950'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <CalendarRange className="h-4 w-4" />
              <span>Monthly Roster</span>
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700">
                {rosters.length}
              </span>
            </button>

            <span
              className="mx-2 h-4 w-px shrink-0 bg-zinc-200"
              aria-hidden="true"
            />
            <span className="mr-1 hidden text-[11px] font-medium tracking-wider text-zinc-400 uppercase sm:inline">
              Setup
            </span>

            {setupTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                    isActive
                      ? 'border-zinc-900 text-zinc-950 font-semibold'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs sm:text-sm ${
              banner.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : banner.type === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.type === 'error' ? (
                <XCircle className="h-4 w-4 shrink-0" />
              ) : banner.type === 'warning' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="cursor-pointer text-xs font-medium underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <Card className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-700">
              Loading operations workspace...
            </p>
            {slowWakeNotice && (
              <p className="text-xs text-zinc-500">
                Waking up free cloud server &amp; PostgreSQL compute — first load after idle can take ~30–50 seconds.
              </p>
            )}
          </Card>
        ) : activeTab === 'roster' ? (
          <RosterGeneratorView
            rosters={rosters}
            pods={pods}
            brands={brands}
            employees={employees}
            onRefresh={refreshAll}
            onNotify={notify}
            onOpenSetup={(tab) => setActiveTab(tab)}
          />
        ) : activeTab === 'team' ? (
          <TeamManagementView
            pods={pods}
            employees={employees}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        ) : activeTab === 'brands' ? (
          <BrandsProcessesView
            brands={brands}
            processes={processes}
            shifts={shifts}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        ) : activeTab === 'assignments' ? (
          <AssignmentsView
            assignments={assignments}
            employees={employees}
            brands={brands}
            shifts={shifts}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        ) : (
          <WorkingRulesView
            brands={brands}
            employees={employees}
            holidays={holidays}
            leaves={leaves}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}
      </main>
    </div>
  );
}

export default App;
