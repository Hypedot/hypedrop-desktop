import React from 'react';
import { Video, Sparkles, ArrowRight, MessageSquare, Mail, Globe } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function WelcomeScreen({ onGetStarted }: { onGetStarted: () => void }) {
  const handleOAuth = async (provider: 'discord' | 'google' | 'email') => {
    if (provider === 'email') {
      const authUrl = `https://tleofeyinfkwdlcfwhtx.supabase.co/auth/v1/authorize?provider=email`;
      if (window.electronAPI?.openExternal) {
        window.electronAPI.openExternal(authUrl);
      } else {
        window.open(authUrl, '_blank');
      }
      return;
    }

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
      const authUrl = `https://tleofeyinfkwdlcfwhtx.supabase.co/auth/v1/authorize?provider=${provider}`;
      if (window.electronAPI?.openExternal) {
        window.electronAPI.openExternal(authUrl);
      } else {
        window.open(authUrl, '_blank');
      }
    }
  };

  return (
    <div className="flex-1 bg-[#0B0C10] flex items-center justify-center p-8 select-none">
      <div className="max-w-md w-full bg-[#12141C] border border-[#1A1C23] rounded-2xl p-8 shadow-2xl flex flex-col items-center text-center relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#FF4655] to-[#FF8E97]" />
        
        <div className="w-16 h-16 bg-gradient-to-br from-[#FF4655]/20 to-[#FF4655]/10 rounded-2xl flex items-center justify-center mb-6 border border-[#FF4655]/30">
          <Video className="w-8 h-8 text-[#FF4655]" />
        </div>

        <h1 className="text-2xl font-bold text-white mb-2">Welcome to HypeDrop Studio</h1>
        <p className="text-sm text-[#A1A4B0] mb-8 leading-relaxed">
          Capture your greatest gaming moments, clip highlights instantly with replay buffer, and share them with the world.
        </p>

        <div className="w-full space-y-3">
          <button
            onClick={onGetStarted}
            className="w-full py-3.5 bg-[#FF4655] hover:bg-[#FF5D6A] text-white font-semibold rounded-xl shadow-[0_0_20px_rgba(255,70,85,0.4)] transition-all flex items-center justify-center gap-2 group cursor-pointer"
          >
            <span>Get Started / Continue as Guest</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>

          <button
            onClick={() => handleOAuth('discord')}
            className="w-full py-3 bg-[#5865F2] hover:bg-[#4752C4] text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Continue with Discord</span>
          </button>

          <button
            onClick={() => handleOAuth('google')}
            className="w-full py-3 bg-[#1A1C23] hover:bg-[#252832] border border-[#2D3039] text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
          >
            <Globe className="w-4 h-4 text-cyan-400" />
            <span>Continue with Google</span>
          </button>

          <button
            onClick={() => handleOAuth('email')}
            className="w-full py-3 bg-[#1A1C23] hover:bg-[#252832] border border-[#2D3039] text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer text-sm"
          >
            <Mail className="w-4 h-4 text-[#FF4655]" />
            <span>Continue with Email</span>
          </button>
        </div>
      </div>
    </div>
  );
}


