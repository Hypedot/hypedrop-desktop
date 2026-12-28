import React, { useEffect, useState } from 'react';
import { saveUsername, USERNAME_HELP } from '../lib/username';

export default function UsernameEditor({ userId, username }: { userId: string; username: string }) {
  const [value, setValue] = useState(username);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => setValue(username), [username]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setResult(null);
    try {
      await saveUsername(value.trim(), userId);
      setResult({ ok: true, message: 'Username updated.' });
    } catch (err: any) {
      setResult({ ok: false, message: err?.message || 'Could not update username.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="w-full pt-3 border-t border-[#2D3039]">
      <label className="block text-xs text-[#A1A4B0] mb-1">Username ({USERNAME_HELP})</label>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={e => { setValue(e.target.value); setResult(null); }}
          maxLength={20}
          className="flex-1 min-w-0 bg-[#0D0E12] border border-[#2D3039] rounded-lg p-2 text-sm text-white"
        />
        <button
          type="submit"
          disabled={saving || !value.trim() || value.trim() === username}
          className="px-3 rounded-lg bg-cyan-600 text-xs font-bold disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      {result && <p className={`mt-2 text-xs ${result.ok ? 'text-emerald-400' : 'text-[#FF4655]'}`}>{result.message}</p>}
    </form>
  );
}
