import { DB } from '../../../shared/serverNames';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, KeyRound, Search, ShieldCheck, UserCog, Users, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

const db = supabase as any;

type AdminUser = {
  id: string;
  username: string;
  email: string | null;
  level: number;
  [DB.points]: number;
  is_head_mod: boolean;
  is_developer: boolean;
  is_moderator: boolean;
  is_beta_tester: boolean;
  created_at: string;
};

type BetaKey = {
  code: string;
  label: string | null;
  max_uses: number;
  uses_count: number;
  remaining_uses?: number;
  expires_at: string | null;
  created_at: string;
};

function RoleBadges({ user }: { user: Pick<AdminUser, 'is_head_mod' | 'is_developer' | 'is_moderator' | 'is_beta_tester'> }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {user.is_head_mod && <span className="rounded border border-rose-400/50 bg-rose-500/15 px-1.5 py-px text-2xs font-extrabold text-rose-300">HEAD MOD</span>}
      {user.is_developer && <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-px text-2xs font-extrabold text-cyan-300">DEV</span>}
      {user.is_moderator && !user.is_head_mod && <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-px text-2xs font-extrabold text-amber-300">MOD</span>}
      {user.is_beta_tester && <span className="rounded border border-violet-400/50 bg-violet-500/15 px-1.5 py-px text-2xs font-extrabold text-violet-300">BETA</span>}
    </span>
  );
}

/** Head-mod only: invite key generator + team role management. */
export default function UserManagement() {
  return (
    <div className="space-y-6">
      <BetaKeyGenerator />
      <TeamRoles />
    </div>
  );
}

function BetaKeyGenerator() {
  const [count, setCount] = useState<1 | 5 | 10>(1);
  const [maxUses, setMaxUses] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<BetaKey[]>([]);
  const [keys, setKeys] = useState<BetaKey[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    try {
      const { data, error: rpcError } = await db.rpc('admin_list_beta_keys');
      if (rpcError) throw rpcError;
      setKeys(data || []);
    } catch (err: any) {
      setError(err?.message || 'Could not load beta keys.');
    }
  }, []);

  useEffect(() => { void loadKeys(); }, [loadKeys]);

  const generate = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { data, error: rpcError } = await db.rpc('admin_generate_beta_keys', {
        p_count: count,
        p_max_uses: Math.max(1, maxUses),
        p_note: note.trim() || null
      });
      if (rpcError) throw rpcError;
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      setFresh(rows);
      await loadKeys();
    } catch (err: any) {
      setError(err?.message || 'Could not generate beta keys.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(tag);
      setTimeout(() => setCopied(current => (current === tag ? null : current)), 1500);
    } catch {}
  };

  return (
    <section className="rounded-2xl border border-line bg-well p-5">
      <div className="flex items-center gap-2">
        <KeyRound size={16} className="text-amber-300" />
        <h3 className="text-sm font-bold">Beta Key Generator</h3>
      </div>
      <p className="mt-1 text-xs text-soft">Create invite-only keys for the beta tester program.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr_auto]">
        <label className="text-2xs text-dim">
          Quantity
          <select value={count} onChange={e => setCount(Number(e.target.value) as 1 | 5 | 10)} className="mt-1 block h-9 rounded-lg border border-line bg-deep px-2 text-xs text-white">
            <option value={1}>1</option>
            <option value={5}>5</option>
            <option value={10}>10</option>
          </select>
        </label>
        <label className="text-2xs text-dim">
          Max uses per key
          <input
            type="number"
            min={1}
            max={100}
            value={maxUses}
            onChange={e => setMaxUses(Math.max(1, Number(e.target.value) || 1))}
            className="mt-1 block h-9 w-full rounded-lg border border-line bg-deep px-3 text-xs text-white"
          />
        </label>
        <label className="text-2xs text-dim sm:col-span-1">
          Note <span className="text-dim">(optional)</span>
          <input
            value={note}
            onChange={e => setNote(e.target.value)}
            maxLength={120}
            placeholder="e.g. Stream team"
            className="mt-1 block h-9 w-full rounded-lg border border-line bg-deep px-3 text-xs text-white"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          onClick={() => void generate()}
          disabled={busy}
          className="rounded-xl bg-amber-300 px-4 py-2 text-xs font-bold text-ink hover:bg-amber-200 disabled:opacity-50"
        >
          {busy ? 'Generating…' : 'Generate Keys'}
        </button>
        {fresh.length > 1 && (
          <button
            onClick={() => void copy(fresh.map(k => k.code).join('\n'), 'all')}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-soft hover:text-white"
          >
            {copied === 'all' ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
            Copy all
          </button>
        )}
      </div>
      {error && <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}

      {fresh.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {fresh.map(key => (
            <li key={key.code} className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
              <code className="flex-1 truncate text-xs font-bold text-amber-200">{key.code}</code>
              <span className="text-2xs text-dim">{key.max_uses} use{key.max_uses === 1 ? '' : 's'}</span>
              <button onClick={() => void copy(key.code, key.code)} aria-label={`Copy ${key.code}`} className="rounded-md p-1.5 text-soft hover:bg-raised hover:text-white">
                {copied === key.code ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <h4 className="mt-6 text-2xs font-bold uppercase tracking-wider text-dim">Active keys</h4>
      {keys === null ? (
        <p className="mt-2 text-xs text-soft">Loading keys…</p>
      ) : keys.length === 0 ? (
        <p className="mt-2 text-xs text-dim">No beta keys yet.</p>
      ) : (
        <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {keys.map(key => {
            const remaining = key.remaining_uses ?? Math.max(key.max_uses - key.uses_count, 0);
            return (
              <li key={key.code} className="flex items-center gap-2 rounded-lg border border-line bg-deep px-3 py-2">
                <code className="flex-1 truncate text-xs text-chalk">{key.code}</code>
                {key.label && <span className="max-w-[120px] truncate text-2xs text-dim">{key.label}</span>}
                <span className={`text-2xs font-bold ${remaining > 0 ? 'text-emerald-300' : 'text-dim'}`}>
                  {remaining}/{key.max_uses} left
                </span>
                <button onClick={() => void copy(key.code, key.code)} aria-label={`Copy ${key.code}`} className="rounded-md p-1.5 text-soft hover:bg-raised hover:text-white">
                  {copied === key.code ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TeamRoles() {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const debounceRef = useRef<number | null>(null);

  const search = useCallback(async (value: string) => {
    try {
      const { data, error: rpcError } = await db.rpc('admin_search_users', { p_query: value });
      if (rpcError) throw rpcError;
      setUsers(data || []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'User search failed.');
      setUsers([]);
    }
  }, []);

  useEffect(() => { void search(''); }, [search]);

  const onQueryChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => void search(value.trim()), 300);
  };

  const setRole = async (user: AdminUser, field: 'is_developer' | 'is_moderator', value: boolean) => {
    if (busyId) return;
    setBusyId(user.id);
    setError(null);
    const previous = users;
    setUsers(list => list?.map(item => item.id === user.id ? { ...item, [field]: value } : item) || list);
    try {
      const { error: rpcError } = await db.rpc('admin_set_user_roles', {
        p_target_user_id: user.id,
        p_is_moderator: field === 'is_moderator' ? value : user.is_moderator,
        p_is_developer: field === 'is_developer' ? value : user.is_developer
      });
      if (rpcError) throw rpcError;
    } catch (err: any) {
      setUsers(previous);
      setError(err?.message || 'Could not update roles.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-well p-5">
      <div className="flex items-center gap-2">
        <Users size={16} className="text-cyan-300" />
        <h3 className="text-sm font-bold">Team &amp; User Roles</h3>
      </div>
      <p className="mt-1 text-xs text-soft">Search players and toggle Developer (DEV) or Moderator (MOD) access.</p>

      <div className="relative mt-4">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-dim" />
        <input
          value={query}
          onChange={e => onQueryChange(e.target.value)}
          placeholder="Search by username or email — empty shows recent users"
          className="h-10 w-full rounded-xl border border-line bg-deep pl-9 pr-8 text-sm text-white placeholder:text-dim"
        />
        {query && (
          <button onClick={() => onQueryChange('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-dim hover:text-white">
            <X size={14} />
          </button>
        )}
      </div>
      {error && <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}

      {users === null ? (
        <p className="mt-4 text-xs text-soft">Loading users…</p>
      ) : users.length === 0 ? (
        <p className="mt-4 rounded-xl border border-line bg-deep p-6 text-center text-xs text-dim">No users match that search.</p>
      ) : (
        <ul className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
          {users.map(user => {
            const busy = busyId === user.id;
            return (
              <li key={user.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-deep px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-semibold text-white">
                    <span className="truncate">@{user.username}</span>
                    <RoleBadges user={user} />
                  </p>
                  <p className="truncate text-2xs text-dim">
                    {user.email || 'no email'} · LVL {user.level} · {user[DB.points]} pts
                    {user.created_at ? ` · joined ${new Date(user.created_at).toLocaleDateString()}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void setRole(user, 'is_developer', !user.is_developer)}
                    disabled={busy || user.is_head_mod}
                    title={user.is_head_mod ? 'Head mods always have every role' : 'Toggle Developer'}
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-2xs font-bold transition-colors disabled:opacity-50 ${user.is_developer ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300' : 'border-line bg-surface text-dim hover:text-white'}`}
                  >
                    <UserCog size={12} /> DEV
                  </button>
                  <button
                    onClick={() => void setRole(user, 'is_moderator', !user.is_moderator)}
                    disabled={busy || user.is_head_mod}
                    title={user.is_head_mod ? 'Head mods always have every role' : 'Toggle Moderator'}
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-2xs font-bold transition-colors disabled:opacity-50 ${user.is_moderator ? 'border-amber-400/60 bg-amber-500/15 text-amber-300' : 'border-line bg-surface text-dim hover:text-white'}`}
                  >
                    <ShieldCheck size={12} /> MOD
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
