import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import EmailAuthForm from './EmailAuthForm';
import Backdrop from './Backdrop';


export default function WelcomeScreen({ onGetStarted, onSignedIn }: { onGetStarted: () => void; onSignedIn: () => void }) {
  const [showEmail, setShowEmail] = useState(false);
  const [problem, setProblem] = useState('');
  const handleOAuth = async (provider: 'discord' | 'google') => {
    setProblem('');
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: 'http://127.0.0.1:54321/callback',
          skipBrowserRedirect: true
        }
      });

      if (error) throw error;
      if (data?.url) {
        if (window.electronAPI?.startOAuth) {
          await window.electronAPI.startOAuth(data.url);
        } else {
          window.open(data.url, '_blank');
        }
      }
    } catch (err: any) {
      console.error("OAuth error:", err);
      if (/port 54321/.test(err?.message || '')) {
        setProblem('Sign-in could not start because another program is in the way. Restart your PC and try again, or continue with email.');
        return;
      }
      const authUrl = `https://tleofeyinfkwdlcfwhtx.supabase.co/auth/v1/authorize?provider=${provider}`;
      if (window.electronAPI?.openExternal) {
        window.electronAPI.openExternal(authUrl);
      } else {
        window.open(authUrl, '_blank');
      }
    }
  };

  return (
    <div className="relative flex h-screen w-screen select-none overflow-hidden text-chalk">
      <Backdrop bright />
      <main className="relative z-10 m-auto grid w-full max-w-[1120px] items-center gap-16 px-10 lg:grid-cols-[minmax(0,1.2fr)_360px]">
        <div>
          <img src="./icon.png" alt="" className="h-14 w-14 rounded-2xl" />
          <h1 className="display mt-8 text-5xl xl:text-[68px]">Welcome to HypeDrop Studio</h1>
          <p className="mt-6 max-w-[46ch] text-lg text-chalk/85">
            It keeps the last seconds of your game, all the time. When something great happens, press one key and it is yours.
          </p>
        </div>
        {showEmail ? (
          <EmailAuthForm onSignedIn={onSignedIn} onBack={() => setShowEmail(false)} />
        ) : (
          <div className="flex flex-col gap-2.5">
            <button onClick={() => handleOAuth('discord')} className="btn-ice h-14 text-base">Continue with Discord</button>
            <button onClick={() => handleOAuth('google')} className="btn-glass h-14 text-base">Continue with Google</button>
            <button onClick={() => setShowEmail(true)} className="btn-glass h-14 text-base">Continue with email</button>
            {problem && <p role="alert" className="text-sm text-red-300">{problem}</p>}
            <button onClick={onGetStarted} className="btn-glass mt-4 h-14 text-base border-cyan-500/40 text-cyan-200">
              Try Early Access <span className="text-chalk/70 font-medium">(No Account Needed)</span>
            </button>
            <p className="mt-1 text-center text-2xs text-dim">
              Record, instant replay, Auto-Clips, trimming and HypeTrim exports work right away — your clips stay on this PC.
            </p>
            <button onClick={onGetStarted} className="text-sm font-medium text-chalk/60 hover:text-chalk">Skip and record as a guest</button>
          </div>
        )}
      </main>
    </div>
  );
}
