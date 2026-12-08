import { useEffect, useState } from 'react';
import apiClient from './api/client';

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await apiClient.get('/health');
        setHealth(response.data);
      } catch (err) {
        setError(err.response?.data?.detail || 'Cannot reach FastAPI backend.');
      } finally {
        setLoading(false);
      }
    };

    checkBackend();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-white">Raahi 2.0</h1>
          <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 border border-indigo-500/30">
            Milestone 2B
          </span>
        </div>

        <p className="text-sm text-slate-400 mb-6">
          Verifying live communication between React, FastAPI, and PostgreSQL.
        </p>

        {loading && (
          <div className="rounded-lg bg-slate-800/70 p-4 text-sm text-slate-300">
            Connecting to backend...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            <p className="font-semibold mb-1">Connection Failed</p>
            <p>{error}</p>
          </div>
        )}

        {!loading && health && (
          <div className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-300">Backend Status</span>
              <span className="font-semibold text-emerald-400 uppercase">{health.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Database</span>
              <span className="font-semibold text-emerald-400 capitalize">{health.database}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">Environment</span>
              <span className="font-mono text-slate-200">{health.environment}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}