import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { assertUsernameAvailable, USERNAME_HELP } from '../lib/username';

const inputClass = 'w-full bg-[#0D0E12] border border-[#2D3039] rounded-xl px-3 py-2.5 text-sm text-white';

export default function EmailAuthForm({ onSignedIn, onBack }: { onSignedIn: () => void; onBack: () => void }) {
  const [registering, setRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      if (registering) {
        const name = username.trim();
        if (name) await assertUsernameAvailable(name);
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: name ? { username: name } : {} }
        });
        if (error) throw error;
        if (data.session) onSignedIn();
        else {
          setRegistering(false);
          setMessage('Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onSignedIn();
      }
    } catch (err: any) {
      setMessage(err?.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3 text-left">
      <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" className={inputClass} />
      <input type="password" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" className={inputClass} />
      {registering && (
        <input value={username} maxLength={20} onChange={e => setUsername(e.target.value)} placeholder={`Username (optional, ${USERNAME_HELP})`} className={inputClass} />
      )}
      {message && <p className="text-xs text-amber-300">{message}</p>}
      <button type="submit" disabled={busy} className="w-full py-3 bg-[#FF4655] hover:bg-[#FF5D6A] text-white font-semibold rounded-xl text-sm disabled:opacity-60">
        {busy ? 'Please wait...' : registering ? 'Create Account' : 'Sign In'}
      </button>
      <div className="flex justify-between text-xs">
        <button type="button" onClick={onBack} className="text-[#A1A4B0] hover:text-white">Back</button>
        <button type="button" onClick={() => { setRegistering(r => !r); setMessage(''); }} className="text-cyan-400 hover:text-cyan-300">
          {registering ? 'Have an account? Sign in' : 'New here? Create an account'}
        </button>
      </div>
    </form>
  );
}
