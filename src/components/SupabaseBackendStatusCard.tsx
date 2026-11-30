import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';

interface SupabaseBackendStatusCardProps {
  token: string;
  onSynced?: () => Promise<void>;
}

type SupabaseStatusPayload = Awaited<
  ReturnType<typeof apiClient.fetchSupabaseStatus>
>;

export function SupabaseBackendStatusCard({
  token,
  onSynced,
}: SupabaseBackendStatusCardProps) {
  const [status, setStatus] = useState<SupabaseStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSql, setShowSql] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'warn';
    text: string;
  } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient.fetchSupabaseStatus(token);
      setStatus(data);
      if (!data.allTablesReady) {
        setShowSql(true);
      }
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to check Supabase backend status.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSyncNow = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await apiClient.syncSupabaseNow(token);
      setStatus(res.status);
      if (res.syncResult.ok) {
        setFeedback({
          type: 'ok',
          text: `Synced ${res.syncResult.counts.students} student details, ${res.syncResult.counts.eventRankings} event rankings, and ${res.syncResult.counts.houseStandings} house standings to Supabase.`,
        });
      } else {
        setShowSql(true);
        setFeedback({
          type: 'warn',
          text: `Supabase API connected, but tables need one-time creation in Supabase SQL Editor: ${res.syncResult.error ?? 'Run the SQL schema below.'}`,
        });
      }
      if (onSynced) {
        await onSynced();
      }
    } catch (err) {
      setFeedback({
        type: 'warn',
        text:
          err instanceof Error ? err.message : 'Supabase sync request failed.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCopySql = async () => {
    if (!status?.setupSql) return;
    try {
      await navigator.clipboard.writeText(status.setupSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowSql(true);
    }
  };

  if (loading && !status) {
    return (
      <section className="bg-white border border-stone-200 rounded-xl p-5 text-xs text-stone-600">
        Checking Supabase backend connection...
      </section>
    );
  }

  if (!status) return null;

  return (
    <section
      data-testid="supabase-backend-status-card"
      className="bg-white border border-stone-200 rounded-xl p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Database className="w-4 h-4 text-[#1B2A4A]" />
            <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[#1B2A4A]">
              Supabase PostgreSQL Backend
            </span>
            {status.connected ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" />
                {status.allTablesReady
                  ? 'Connected & Tables Active'
                  : 'API Connected · SQL Table Setup Needed'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-3 h-3" />
                Offline
              </span>
            )}
          </div>
          <h3 className="font-display text-2xl font-bold text-[#141413]">
            Student Details, Rankings & Standings Cloud Sync
          </h3>
          <p className="text-xs text-stone-600 font-mono">
            Endpoint: {status.projectUrl ?? 'Not configured'} · Key:{' '}
            {status.keyType} · Records queued:{' '}
            {status.syncedCounts.students} students ·{' '}
            {status.syncedCounts.eventRankings} rankings ·{' '}
            {status.syncedCounts.houseStandings} houses
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSql((prev) => !prev)}
            className="px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            {showSql ? 'Hide SQL Schema' : 'View Supabase SQL Schema'}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncNow()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
            />
            {syncing ? 'Syncing to Supabase...' : 'Sync All Students & Rankings'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Table Health Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {status.tables.map((t) => (
          <div
            key={t.table}
            className="p-3 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#141413] truncate">
                {t.table}
              </span>
              <span
                className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-semibold ${
                  t.ready
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {t.ready ? `${t.rowCount} rows` : 'Run SQL'}
              </span>
            </div>
            <p className="text-[11px] text-stone-600 truncate">
              {t.ready
                ? 'Active in Supabase PostgreSQL'
                : t.error || 'Table not created yet'}
            </p>
          </div>
        ))}
      </div>

      {showSql && (
        <div className="p-4 rounded-lg bg-stone-900 text-stone-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white">
                One-Time Supabase SQL Table Setup
              </p>
              <p className="text-[11px] text-stone-300">
                Open your Supabase project SQL Editor, paste this script, and
                click Run to create the 4 tables (
                <code>invictus_student_entries</code>,{' '}
                <code>invictus_event_rankings</code>,{' '}
                <code>invictus_house_standings</code>,{' '}
                <code>invictus_store</code>).
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-white text-[#141413] hover:bg-stone-200 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied SQL!' : 'Copy SQL Script'}
            </button>
          </div>
          <pre className="text-[11px] font-mono overflow-x-auto max-h-56 p-3 rounded bg-black/50 text-emerald-300 leading-relaxed">
            {status.setupSql}
          </pre>
        </div>
      )}
    </section>
  );
}
