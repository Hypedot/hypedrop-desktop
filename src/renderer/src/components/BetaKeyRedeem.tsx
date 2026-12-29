import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

/**
 * "Redeem Beta Key" — invite-only keys grant the BETA TESTER tag. The code is validated
 * server-side by the redeem_beta_key RPC, so nothing here can self-grant the badge.
 */
export default function BetaKeyRedeem({ signedIn, onSignIn, onRedeemed }: {
  signedIn: boolean;
  onSignIn: () => void;
  onRedeemed: () => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const redeem = async () => {
    const trimmed = code.trim();
    if (!trimmed || busy) return;
    if (!signedIn) {
      onSignIn();
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const { data, error } = await (supabase as any).rpc('redeem_beta_key', { p_code: trimmed });
      if (error) throw error;
      const result = data?.ok === false ? data : (Array.isArray(data) ? data[0] : data);
      if (result && result.ok === false) {
        setMessage({ ok: false, text: result.message || 'That beta key could not be redeemed.' });
      } else {
        setMessage({ ok: true, text: 'Beta key redeemed — welcome to the BETA TESTER program!' });
        setCode('');
        onRedeemed();
      }
    } catch (err: any) {
      setMessage({ ok: false, text: err?.message || 'Could not redeem that beta key.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4">
      <div className="flex items-center gap-2">
        <KeyRound size={15} className="text-violet-300" />
        <p className="text-xs font-semibold text-white">Redeem Beta Key</p>
      </div>
      <p className="mt-1 text-2xs text-dim">Invite-only keys unlock the BETA TESTER tag across HypeDrop Studio and HypeDrop LIVE.</p>
      {!signedIn ? (
        <button onClick={onSignIn} className="mt-3 rounded-lg bg-iris px-3 py-2 text-xs font-bold text-white">
          Sign in to redeem a beta key
        </button>
      ) : (
        <div className="mt-3 flex gap-2">
          <input
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase())}
            onKeyDown={e => { if (e.key === 'Enter') void redeem(); }}
            placeholder="HD-BETA-XXXX"
            maxLength={40}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-well px-3 font-mono text-xs tracking-wider text-white placeholder:text-dim"
          />
          <button
            onClick={() => void redeem()}
            disabled={busy || !code.trim()}
            className="rounded-lg bg-violet-500/80 px-4 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {busy ? 'Redeeming…' : 'Redeem'}
          </button>
        </div>
      )}
      {message && (
        <p className={`mt-2 text-2xs font-semibold ${message.ok ? 'text-emerald-300' : 'text-red-300'}`}>{message.text}</p>
      )}
    </div>
  );
}
