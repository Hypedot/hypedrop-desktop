import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import EmailAuthForm from './EmailAuthForm';
import LivingName from '../brand/LivingName';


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
    <div className="relative flex h-screen w-screen select-none flex-col overflow-hidden bg-ink text-chalk">
      <LivingName className="min-h-[220px] w-full flex-1" />
      <main className="relative z-10 mx-auto grid w-full max-w-[1060px] items-start gap-x-16 gap-y-8 px-10 pb-[7vh] md:grid-cols-[minmax(0,1.15fr)_360px]">
        <div>
          <h1 className="display text-[34px] !leading-[1.12] xl:text-[44px]">Something great happens. Press one key.</h1>
          <p className="mt-5 max-w-[46ch] text-lg text-chalk/85">
            Bragbolt keeps the last seconds of your game, all the time. One press, and the moment is yours to brag about.
          </p>
        </div>
        {showEmail ? (
          <EmailAuthForm onSignedIn={onSignedIn} onBack={() => setShowEmail(false)} />
        ) : (
          <div className="flex flex-col gap-2.5">
            <button onClick={() => handleOAuth('discord')} className="btn-ice h-12 text-base">Continue with Discord</button>
            <button onClick={() => handleOAuth('google')} className="btn-glass h-12 text-base">Continue with Google</button>
            <button onClick={() => setShowEmail(true)} className="btn-glass h-12 text-base">Continue with email</button>
            {problem && <p role="alert" className="text-sm text-red-300">{problem}</p>}
            <button onClick={onGetStarted} className="btn-glass mt-3 h-12 text-base text-cyan-200">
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
