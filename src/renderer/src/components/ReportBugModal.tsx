import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Bug, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

const SEVERITIES = [
  { value: 'minor', label: 'Minor' },
  { value: 'major', label: 'Major' },
  { value: 'critical', label: 'Critical' }
] as const;

/**
 * In-app bug report. Diagnostics (version, OS, GPU, encoder, capture settings) are attached
 * automatically; an optional webhook URL also mirrors the report to a chat channel.
 */
export default function ReportBugModal({ onClose, userId, diagnostics, onSignIn }: {
  onClose: () => void;
  userId: string;
  diagnostics: Record<string, any>;
  onSignIn: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'minor' | 'major' | 'critical'>('minor');
  const [webhookUrl, setWebhookUrl] = useState(() => localStorage.getItem('hd_bug_webhook') || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!title.trim() || !description.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem('hd_bug_webhook', webhookUrl);
      const payload = {
        user_id: userId,
        title: title.trim().slice(0, 140),
        description: description.trim().slice(0, 4000),
        severity,
        diagnostics,
        status: 'pending'
      };
      const { error: insertError } = await (supabase as any).from('bug_reports').insert(payload);
      if (insertError) throw insertError;

      const hook = webhookUrl.trim();
      if (hook) {
        try {
          await fetch(hook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              embeds: [{
                title: `Bug report: ${payload.title} [${severity}]`,
                description: `${payload.description.slice(0, 1500)}\n\nDiagnostics: \`${JSON.stringify(diagnostics).slice(0, 800)}\``,
                color: severity === 'critical' ? 0xff4655 : severity === 'major' ? 0xf59e0b : 0x38bdf8
              }]
            })
          });
        } catch (webhookError) {
          console.warn('[BugReport] Webhook mirror failed:', webhookError);
        }
      }
      setDone(true);
    } catch (err: any) {
      setError(err?.message || 'Could not send the bug report.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-sm p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bug-report-title"
        className="w-full max-w-lg rounded-2xl border border-line bg-sheet p-6 shadow-2xl"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <Bug size={18} className="text-rose-300" />
            <h2 id="bug-report-title" className="text-lg font-bold">Report a Bug</h2>
          </div>
          <button onClick={onClose} className="text-dim hover:text-white" aria-label="Close"><X size={18} /></button>
        </div>

        {done ? (
          <div className="mt-6">
            <p className="text-sm text-emerald-300 font-semibold">Thanks — your report was sent to the HypeDrop team.</p>
            <p className="mt-2 text-xs text-soft">Verified bugs earn Hype Points through the bug bounty program. You can follow its status in Bug Triage if you are a moderator.</p>
            <button onClick={onClose} className="mt-5 w-full rounded-xl bg-ice py-2.5 text-xs font-bold text-ink">Done</button>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <p className="text-2xs text-dim">
              Diagnostics are attached automatically: app version, OS, GPU and encoder info.
            </p>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={140}
              placeholder="Short summary"
              className="w-full rounded-lg border border-line bg-well px-3 py-2.5 text-sm"
            />
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={4000}
              rows={5}
              placeholder="What happened? What did you expect? Steps to reproduce help a lot."
              className="w-full rounded-lg border border-line bg-well px-3 py-2.5 text-sm"
            />
            <div className="flex gap-2">
              {SEVERITIES.map(option => (
                <button
                  key={option.value}
                  onClick={() => setSeverity(option.value)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-bold ${severity === option.value ? 'border-rose-400/60 bg-rose-500/15 text-rose-200' : 'border-line bg-well text-soft'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <label className="block text-xs text-soft">
              Notification webhook <span className="text-dim">(optional)</span>
              <input
                value={webhookUrl}
                onChange={e => setWebhookUrl(e.target.value)}
                placeholder="https://… webhook URL"
                className="mt-1 w-full rounded-lg border border-line bg-well px-3 py-2 text-sm"
              />
            </label>
            {error && <p className="text-xs text-red-300">{error}</p>}
            <div className="flex gap-2 pt-1">
              <button onClick={onClose} className="flex-1 rounded-xl bg-raised py-2.5 text-xs font-bold">Cancel</button>
              <button
                onClick={() => void submit()}
                disabled={busy || !title.trim() || !description.trim()}
                className="flex-1 rounded-xl bg-rose-400 py-2.5 text-xs font-bold text-ink hover:bg-rose-300 disabled:opacity-50"
              >
                {busy ? 'Sending…' : 'Send report'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
