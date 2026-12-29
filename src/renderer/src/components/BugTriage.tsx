import React, { useCallback, useEffect, useState } from 'react';
import { Bug, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  rejected: 'bg-raised text-dim border-line'
};

/** Moderator-only bug bounty triage: verify awards Hype Points server-side via verify_bug_report. */
export default function BugTriage() {
  const [reports, setReports] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data, error: queryError } = await (supabase as any)
        .from('bug_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      setReports(data || []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Could not load bug reports.');
      setReports([]);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const review = async (report: any, status: 'verified' | 'rejected', points = 100) => {
    if (busyId) return;
    setBusyId(report.id);
    try {
      const { error: rpcError } = await (supabase as any).rpc('verify_bug_report', {
        p_report_id: report.id,
        p_status: status,
        p_points: points
      });
      if (rpcError) throw rpcError;
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not update the report.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck size={16} className="text-amber-300" />
        <p className="text-xs text-soft">Verified bugs award the reporter Hype Points automatically. Points are only granted once per report.</p>
      </div>
      {error && <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}
      {reports === null ? (
        <p className="text-sm text-soft">Loading reports…</p>
      ) : reports.length === 0 ? (
        <p className="rounded-xl bg-well border border-line p-6 text-center text-sm text-soft">No bug reports yet.</p>
      ) : (
        <ul className="space-y-3">
          {reports.map((report: any) => {
            const busy = busyId === report.id;
            const pending = report.status === 'pending';
            return (
              <li key={report.id} className="rounded-xl border border-line bg-well p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Bug size={14} className="text-rose-300" />
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold">{report.title}</p>
                  <span className={`rounded-full border px-2 py-0.5 text-2xs font-bold uppercase ${STATUS_STYLE[report.status] || STATUS_STYLE.pending}`}>
                    {report.status}
                  </span>
                  <span className="text-2xs text-dim">{report.severity}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs text-soft">{report.description}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-2xs text-dim">
                  <span>{report.created_at ? new Date(report.created_at).toLocaleString() : ''}</span>
                  {report.points_awarded > 0 && <span className="text-amber-300">+{report.points_awarded} pts awarded</span>}
                  {report.diagnostics?.version && <span>v{report.diagnostics.version}</span>}
                </div>
                {pending && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => void review(report, 'verified', 100)}
                      disabled={busy}
                      className="rounded-lg bg-emerald-500/80 px-3 py-1.5 text-xs font-bold text-ink hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Verify (+100 pts)
                    </button>
                    <button
                      onClick={() => void review(report, 'verified', 200)}
                      disabled={busy}
                      className="rounded-lg bg-emerald-500/60 px-3 py-1.5 text-xs font-bold text-ink hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Verify (+200 pts)
                    </button>
                    <button
                      onClick={() => void review(report, 'rejected')}
                      disabled={busy}
                      className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-soft hover:text-white disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
