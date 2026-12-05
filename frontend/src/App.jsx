import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Database,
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
import { Badge, Button, Card } from './components/ui/primitives';
import { api } from './lib/api';

export function App() {
  const [activeTab, setActiveTab] = useState('team');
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
  const [banner, setBanner] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setBanner({ message, type });
  }, []);

  const refreshAll = useCallback(async () => {
    try {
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
      ] = await Promise.all([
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
    } catch (err) {
      setHealth(null);
      const rawMessage =
        err instanceof Error
          ? err.message
          : 'Failed to load workspace data from backend';
      const friendlyMessage =
        rawMessage === 'Failed to fetch'
          ? 'Cannot reach the backend server (http://localhost:4000). Make sure the backend is running and click Refresh.'
          : rawMessage;
      notify(friendlyMessage, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const singleResourceCount = useMemo(
    () => brands.filter((b) => b.teamStructure === 'SINGLE_RESOURCE').length,
    [brands],
  );
  const multiEmployeeCount = useMemo(
    () =>
      brands.filter(
        (b) =>
          b.teamStructure === 'MULTI_EMPLOYEE_SPLIT' ||
          b.teamStructure === 'MULTI_EMPLOYEE_SHARED',
      ).length,
    [brands],
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
              DataStraw Operations Workspace
            </p>
            <h1 className="text-xl font-bold text-slate-900">
              Smart Roster Management System
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Badge
              tone={health?.database === 'connected' ? 'emerald' : 'rose'}
            >
              <Database className="h-3.5 w-3.5" />
              {health?.database === 'connected'
                ? 'Neon DB Connected'
                : 'Backend / DB Offline'}
            </Badge>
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
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
              banner.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : banner.type === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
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
              className="cursor-pointer text-xs font-medium underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Pods &amp; Employees
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {employees.length}
            </p>
            <p className="text-xs text-slate-500">across {pods.length} pod(s)</p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">D2C Brands</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {brands.length}
            </p>
            <p className="text-xs text-slate-500">
              {singleResourceCount} single · {multiEmployeeCount} multi
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Processes &amp; Shifts
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {processes.length}
            </p>
            <p className="text-xs text-slate-500">{shifts.length} shift rule(s)</p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Active Assignments
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {assignments.filter((a) => a.isActive).length}
            </p>
            <p className="text-xs text-slate-500">
              {assignments.length} total link(s)
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Holidays &amp; Leaves
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {holidays.length}
            </p>
            <p className="text-xs text-slate-500">
              {leaves.filter((l) => l.status === 'APPROVED').length} approved
              leave/comp-off(s)
            </p>
          </Card>
        </section>

        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <Button
            variant={activeTab === 'team' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveTab('team')}
          >
            <Users className="h-4 w-4" />
            Pods &amp; Employees
          </Button>
          <Button
            variant={activeTab === 'brands' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveTab('brands')}
          >
            <Briefcase className="h-4 w-4" />
            Brands, Processes &amp; Shifts
          </Button>
          <Button
            variant={activeTab === 'assignments' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveTab('assignments')}
          >
            <Link2 className="h-4 w-4" />
            Resource Assignments
          </Button>
          <Button
            variant={activeTab === 'rules' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveTab('rules')}
          >
            <CalendarDays className="h-4 w-4" />
            Working Rules &amp; Leaves
          </Button>
          <Button
            variant={activeTab === 'roster' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveTab('roster')}
          >
            <CalendarRange className="h-4 w-4" />
            Monthly Roster ({rosters.length})
          </Button>
        </nav>

        {loading ? (
          <Card className="p-10 text-center text-sm text-slate-500">
            Loading operations data...
          </Card>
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
        ) : activeTab === 'rules' ? (
          <WorkingRulesView
            brands={brands}
            employees={employees}
            holidays={holidays}
            leaves={leaves}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        ) : (
          <RosterGeneratorView
            rosters={rosters}
            brands={brands}
            employees={employees}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}
      </main>
    </div>
  );
}

export default App;
