import { useEffect, useState } from 'react';

interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'disconnected';
  timestamp: string;
  error?: string;
}

const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestError, setRequestError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkBackend() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/health`);
        const data = (await res.json()) as HealthResponse;
        if (active) {
          setHealth(data);
          setRequestError(null);
        }
      } catch (err) {
        if (active) {
          setRequestError(
            err instanceof Error ? err.message : 'Unable to reach backend API',
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void checkBackend();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            DataStraw Operations Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Smart Roster Management System
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Phase 2 Foundation: Project structure, database models, and API health
            monitoring.
          </p>
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            System Connection Status
          </h2>

          {loading ? (
            <p className="mt-3 text-sm text-slate-500">
              Checking backend and database connection...
            </p>
          ) : requestError ? (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-medium">Backend API unreachable</p>
              <p className="mt-1 text-amber-800">
                {requestError} ({API_BASE_URL})
              </p>
            </div>
          ) : (
            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-xs font-medium text-slate-500">Backend API</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {health?.status === 'ok' ? 'Connected' : 'Degraded'}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-xs font-medium text-slate-500">
                  PostgreSQL (Neon)
                </dt>
                <dd
                  className={`mt-1 text-sm font-semibold ${
                    health?.database === 'connected'
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {health?.database === 'connected' ? 'Connected' : 'Disconnected'}
                </dd>
              </div>
            </dl>
          )}
        </section>
      </div>
    </main>
  );
}

export default App;
