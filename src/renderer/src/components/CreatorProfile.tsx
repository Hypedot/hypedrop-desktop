import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, BellRing } from 'lucide-react';
import { fetchCreatorClips, type FollowState } from '../lib/follows';
import { followerLabel } from './FollowControl';
import { supabase } from '../lib/supabase';

type Props = {
  username: string;
  userId: string;
  follow: FollowState;
  signedIn: boolean;
  isOwn: boolean;
  onBack: () => void;
  onSignIn: () => void;
};

export default function CreatorProfile({ username, userId, follow, signedIn, isOwn, onBack, onSignIn }: Props) {
  const [clips, setClips] = useState<any[] | null>(null);
  const [clipError, setClipError] = useState('');
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    let cancelled = false;
    setClips(null);
    setClipError('');
    (supabase as any).from('profiles').select('name_aura_enabled,name_aura_color,name_color,active_badge').eq('id', userId).maybeSingle().then(({ data }: any) => {
      if (!cancelled) setProfile(data);
    });
    fetchCreatorClips(username, userId)
      .then(data => { if (!cancelled) setClips(data); })
      .catch(err => { if (!cancelled) { setClips([]); setClipError(err?.message || 'Could not load clips.'); } });
    return () => { cancelled = true; };
  }, [username, userId]);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-xs text-cyan-300 hover:text-cyan-200">
        <ArrowLeft size={14} /> Back to stream
      </button>

      <div className="p-6 bg-[#1A1C23] border border-[#2D3039] rounded-2xl flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-cyan-600 flex items-center justify-center text-2xl font-black">
          {username[0]?.toUpperCase()}
        </div>
        <div>
          <p className="text-[10px] font-bold tracking-widest text-cyan-400">CREATOR PROFILE</p>
          <h2 className="text-xl font-bold" style={profile?.name_aura_enabled ? { color: profile.name_aura_color || '#06B6D4', textShadow: `0 0 8px ${profile.name_aura_color || '#06B6D4'}, 0 0 18px ${profile.name_aura_color || '#06B6D4'}66` } : undefined}>
            @{username}{profile?.active_badge && <span className="ml-1 text-sm">{profile.active_badge}</span>}
          </h2>
          <p className="text-xs text-[#A1A4B0]">{followerLabel(follow.count)}</p>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-3">Public Clips</h3>
        {clips === null ? (
          <p className="text-xs text-[#5E626F]">Loading clips...</p>
        ) : clips.length === 0 ? (
          <p className="text-xs text-[#5E626F]">{clipError || 'No public clips yet.'}</p>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {clips.map(clip => (
              <div key={clip.id} className="bg-[#1A1C23] border border-[#2D3039] rounded-xl overflow-hidden">
                <video src={clip.video_url} controls preload="metadata" playsInline className="w-full aspect-video bg-black" />
                <div className="p-3">
                  <p className="text-xs font-semibold truncate">{clip.title || 'Untitled Clip'}</p>
                  <p className="text-[10px] text-[#5E626F] mt-1">{new Date(clip.created_at).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 p-4 bg-[#12141C] border border-[#2D3039] rounded-2xl flex flex-wrap items-center justify-between gap-3">
        {isOwn ? (
          <p className="text-xs text-[#A1A4B0]">This is your channel.</p>
        ) : signedIn ? (
          <>
            <p className={`text-sm font-bold ${follow.following ? 'text-emerald-400' : 'text-[#A1A4B0]'}`}>
              {follow.following ? 'Following' : 'Not Following'}
            </p>
            <div className="flex items-center gap-2">
              {follow.error && <span className="text-xs text-[#FF4655]">{follow.error}</span>}
              <button
                onClick={follow.toggleFollow}
                disabled={follow.busy}
                className={`px-4 py-2 rounded-lg text-xs font-bold disabled:opacity-60 ${follow.following ? 'bg-[#252832] hover:bg-[#2D3039]' : 'bg-cyan-600 hover:bg-cyan-500'}`}
              >
                {follow.following ? 'Unfollow' : 'Follow'}
              </button>
              <button
                onClick={follow.toggleNotify}
                disabled={follow.busy || !follow.following}
                aria-pressed={follow.notify}
                aria-label="Live notifications"
                title={!follow.following ? 'Follow to get live notifications' : follow.notify ? 'Live notifications on' : 'Live notifications off'}
                className={`p-2 rounded-lg disabled:opacity-40 ${follow.notify ? 'bg-amber-500/25 text-amber-300' : 'bg-[#252832] text-[#A1A4B0]'}`}
              >
                {follow.notify ? <BellRing size={16} /> : <Bell size={16} />}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-[#A1A4B0]">Sign in to follow @{username} and get live notifications.</p>
            <button onClick={onSignIn} className="px-8 py-3 rounded-xl bg-[#FF4655] hover:bg-[#FF4655]/80 text-sm font-black tracking-wider">
              SIGN IN
            </button>
          </>
        )}
      </div>
    </div>
  );
}
