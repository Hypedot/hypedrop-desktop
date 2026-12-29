import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, BellRing } from 'lucide-react';
import { fetchCreatorClips, type FollowState } from '../lib/follows';
import { followerLabel } from './FollowControl';
import { UserAnimatedBadge } from './AnimatedIcon';
import BetaBadge from './BetaBadge';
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
    (supabase as any).from('profiles').select('name_aura_enabled,name_aura_color,name_color,active_badge,is_head_mod,is_developer,is_moderator,is_beta_tester,active_icon').eq('id', userId).maybeSingle().then(({ data }: any) => {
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

      <div className="p-6 bg-surface border border-line rounded-2xl flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-ice text-ink flex items-center justify-center text-2xl font-bold">
          {username[0]?.toUpperCase()}
        </div>
        <div>
          <p className="text-2xs font-bold text-cyan-400">CREATOR PROFILE</p>
          <h2 className="text-xl font-bold flex items-center gap-1.5" style={profile?.name_aura_enabled ? { color: profile.name_aura_color || '#06B6D4', textShadow: `0 0 8px ${profile.name_aura_color || '#06B6D4'}, 0 0 18px ${profile.name_aura_color || '#06B6D4'}66` } : undefined}>
            <UserAnimatedBadge icon={profile?.active_icon} size={18} />@{username}{profile?.active_badge && <span className="ml-1 text-sm">{profile.active_badge}</span>}
          </h2>
          <p className="text-xs text-soft flex flex-wrap items-center gap-1.5">
            {profile?.is_head_mod && <span className="rounded border border-rose-400/50 bg-rose-500/15 px-1.5 py-px text-2xs font-extrabold text-rose-300">HEAD MOD</span>}
            {profile?.is_developer && <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-px text-2xs font-extrabold text-cyan-300">DEV</span>}
            {!profile?.is_head_mod && profile?.is_moderator && <span className="rounded border border-amber-500/40 bg-amber-500/20 px-1.5 py-px text-2xs font-bold text-amber-400">MOD</span>}
            {profile?.is_beta_tester && <BetaBadge />}
            {followerLabel(follow.count)}
          </p>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-3">Public Clips</h3>
        {clips === null ? (
          <p className="text-xs text-dim">Loading clips...</p>
        ) : clips.length === 0 ? (
          <p className="text-xs text-dim">{clipError || 'No public clips yet.'}</p>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {clips.map(clip => (
              <div key={clip.id} className="bg-surface border border-line rounded-xl overflow-hidden">
                <video src={clip.video_url} controls preload="metadata" playsInline className="w-full aspect-video bg-black" />
                <div className="p-3">
                  <p className="text-xs font-semibold truncate">{clip.title || 'Untitled Clip'}</p>
                  <p className="text-2xs text-dim mt-1">{new Date(clip.created_at).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 p-4 bg-panel border border-line rounded-2xl flex flex-wrap items-center justify-between gap-3">
        {isOwn ? (
          <p className="text-xs text-soft">This is your channel.</p>
        ) : signedIn ? (
          <>
            <p className={`text-sm font-bold ${follow.following ? 'text-emerald-400' : 'text-soft'}`}>
              {follow.following ? 'Following' : 'Not Following'}
            </p>
            <div className="flex items-center gap-2">
              {follow.error && <span className="text-xs text-signal">{follow.error}</span>}
              <button
                onClick={follow.toggleFollow}
                disabled={follow.busy}
                className={`px-4 py-2 rounded-lg text-xs font-bold disabled:opacity-60 ${follow.following ? 'bg-raised hover:bg-lift' : 'bg-ice text-ink hover:bg-white'}`}
              >
                {follow.following ? 'Unfollow' : 'Follow'}
              </button>
              <button
                onClick={follow.toggleNotify}
                disabled={follow.busy || !follow.following}
                aria-pressed={follow.notify}
                aria-label="Live notifications"
                title={!follow.following ? 'Follow to get live notifications' : follow.notify ? 'Live notifications on' : 'Live notifications off'}
                className={`p-2 rounded-lg disabled:opacity-40 ${follow.notify ? 'bg-amber-500/25 text-amber-300' : 'bg-raised text-soft'}`}
              >
                {follow.notify ? <BellRing size={16} /> : <Bell size={16} />}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-soft">Sign in to follow @{username} and get live notifications.</p>
            <button onClick={onSignIn} className="px-8 py-3 rounded-xl bg-signal hover:bg-signal/80 text-sm font-bold ">
              SIGN IN
            </button>
          </>
        )}
      </div>
    </div>
  );
}
