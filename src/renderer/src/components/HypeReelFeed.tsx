import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, Heart, Play, Scissors, Volume2, VolumeX, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { toggleHype } from '../lib/board';
import { UserAnimatedBadge } from './AnimatedIcon';

const ROLE_BADGES = [
  { key: 'is_head_mod', label: 'HEAD MOD', className: 'border-rose-400/50 bg-rose-500/15 text-rose-300' },
  { key: 'is_developer', label: 'DEV', className: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300' },
  { key: 'is_moderator', label: 'MOD', className: 'border-amber-400/50 bg-amber-500/15 text-amber-300' },
  { key: 'is_pro', label: 'PRO', className: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300' },
  { key: 'is_beta_tester', label: 'BETA TESTER', className: 'border-violet-400/50 bg-violet-500/15 text-violet-300' }
] as const;

function clipDuration(clip: any) {
  return Number(clip?.duration_sec ?? clip?.duration_seconds ?? clip?.duration ?? clip?.durationSec ?? 0) || 0;
}

function clipUrl(clip: any) {
  const explicit = clip?.video_url || clip?.url || clip?.clip_url;
  if (typeof explicit === 'string' && explicit) return explicit;
  const path = clip?.storage_path || clip?.file_path;
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return (supabase as any).storage.from('clips').getPublicUrl(path).data?.publicUrl || '';
}

function initials(value: string) {
  return value.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'BB';
}

export default function HypeReelFeed({ session, onCreate, onClose }: { session: any; onCreate: () => void; onClose: () => void }) {
  const [clips, setClips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hypeBusy, setHypeBusy] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const { data, error: queryError } = await (supabase as any).rpc('get_hypereel_feed');
        let rows: any[] = [];
        if (queryError && (queryError.code === 'PGRST202' || queryError.code === '42883')) {
          const { data: direct, error: directError } = await supabase
            .from('clips')
            .select('id,title,video_url,aspect_ratio,duration_sec,created_at,user_id,creator_handle,discord_handle')
            .eq('is_hypereel', true)
            .not('video_url', 'is', null)
            .order('created_at', { ascending: false })
            .limit(50);
          if (directError) throw directError;
          rows = (direct || []).map((clip: any) => ({ ...clip, clip_id: String(clip.id), hypes: 0, hyped_by_me: false }));
        } else if (queryError) {
          throw queryError;
        } else {
          rows = data || [];
        }
        rows = rows.filter((clip: any) => clipUrl(clip) && clipDuration(clip) <= 60);
        const userIds = Array.from(new Set(rows.map((clip: any) => clip.user_id).filter(Boolean)));
        const { data: profiles } = userIds.length
          ? await supabase.from('profiles').select('id,username,avatar_url,active_icon,is_head_mod,is_developer,is_moderator,is_beta_tester,pro_expires_at').in('id', userIds)
          : { data: [] };
        const profileById = new Map((profiles || []).map((profile: any) => [profile.id, {
          ...profile,
          is_pro: !!profile.pro_expires_at && new Date(profile.pro_expires_at).getTime() > Date.now()
        }]));
        if (!cancelled) {
          setClips(rows.map((clip: any) => ({ ...clip, id: clip.clip_id, profiles: profileById.get(clip.user_id) || {} })));
          setActiveIndex(0);
        }
      } catch (err: any) {
        if (!cancelled) {
          console.warn('[Sparks] Could not load:', err?.message || err);
          setError(/fetch|network/i.test(String(err?.message)) ? 'Sparks could not be reached. Check your connection.' : err?.message || 'Could not load Sparks.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [session?.user?.id, attempt]);

  const activeClip = clips[activeIndex];
  const activeUrl = activeClip ? clipUrl(activeClip) : '';

  const scrollTo = (index: number) => {
    const next = Math.max(0, Math.min(clips.length - 1, index));
    setActiveIndex(next);
    videoRefs.current.forEach((video, key) => {
      if (key !== String(clips[next]?.id)) video.pause();
    });
    feedRef.current?.children[next]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); scrollTo(activeIndex + 1); }
      if (event.key === 'ArrowUp') { event.preventDefault(); scrollTo(activeIndex - 1); }
      if (event.key === 'Escape') onClose();
      if (event.key.toLowerCase() === 'm') setMuted(value => !value);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, clips, onClose]);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    const onWheel = (event: WheelEvent) => {
      const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : 0;
      if (delta) {
        event.preventDefault();
        scrollTo(activeIndex + (delta > 0 ? 1 : -1));
      }
    };
    feed.addEventListener('wheel', onWheel, { passive: false });
    return () => feed.removeEventListener('wheel', onWheel);
  }, [activeIndex, clips]);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || clips.length === 0) return;
    const pauseInactive = () => {
      const sections = Array.from(feed.children) as HTMLElement[];
      const center = feed.scrollTop + feed.clientHeight / 2;
      let nearest = 0;
      let nearestDistance = Infinity;
      sections.forEach((section, index) => {
        const distance = Math.abs(section.offsetTop + section.offsetHeight / 2 - center);
        if (distance < nearestDistance) { nearestDistance = distance; nearest = index; }
      });
      setActiveIndex(nearest);
      videoRefs.current.forEach((video, key) => {
        const index = clips.findIndex(clip => String(clip.id) === key);
        if (index !== nearest) video.pause();
      });
    };
    feed.addEventListener('scroll', pauseInactive, { passive: true });
    return () => feed.removeEventListener('scroll', pauseInactive);
  }, [clips]);

  useEffect(() => {
    const video = activeClip ? videoRefs.current.get(String(activeClip.id)) : null;
    if (!video || !activeUrl) return;
    setProgress(0);
    setPlaying(true);
    video.muted = muted;
    video.currentTime = 0;
    void video.play().catch(() => setPlaying(false));
  }, [activeUrl, muted, activeClip?.id]);

  useEffect(() => {
    videoRefs.current.forEach(video => {
      video.muted = muted;
      if (video.src !== activeUrl) video.pause();
    });
  }, [muted, activeUrl]);

  const handleHype = async () => {
    if (!activeClip || !session?.user) return;
    setHypeBusy(String(activeClip.id));
    try {
      const hyped = await toggleHype(String(activeClip.id));
      const currentHypes = Number(activeClip.hypes ?? 0) || 0;
      setClips(current => current.map(clip => clip.id === activeClip.id
        ? { ...clip, hyped_by_me: hyped, hypes: Math.max(0, currentHypes + (hyped ? 1 : -1)) }
        : clip));
    } catch (err) {
      console.warn('[Sparks] Hype failed:', err);
    } finally {
      setHypeBusy(null);
    }
  };

  const duration = useMemo(() => clipDuration(activeClip), [activeClip]);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-ink pt-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(92,120,240,.22),transparent_48%),linear-gradient(180deg,rgba(5,10,40,.9),rgba(5,10,40,.35)_35%,rgba(5,10,40,.92))]" />
      <header className="relative z-20 flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-iris text-white shadow-[0_0_30px_rgba(92,120,240,.45)]"><Play size={18} fill="currentColor" /></div>
          <div>
            <p className="display text-lg leading-none">Sparks</p>
            <p className="mt-1 text-2xs text-soft">Short highlights, up to 60 seconds</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onCreate} className="flex items-center gap-2 rounded-xl bg-ice px-4 py-2 text-xs font-bold text-ink transition-colors hover:bg-white"><Scissors size={15} /> Create with BoltCut</button>
          <button onClick={onClose} aria-label="Close Sparks" className="rounded-xl bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"><X size={18} /></button>
        </div>
      </header>

      <div ref={feedRef} className="relative z-10 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {loading ? (
          <div className="grid h-full place-items-center text-sm text-soft">Loading Sparks…</div>
        ) : error ? (
          <div className="grid h-full place-items-center px-6 text-center">
            <div>
              <p role="alert" className="text-sm text-chalk">{error}</p>
              <button onClick={() => setAttempt(value => value + 1)} className="btn-ice mt-5">Try again</button>
            </div>
          </div>
        ) : clips.length === 0 ? (
          <div className="grid h-full place-items-center px-6 text-center">
            <div>
              <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-iris/20 text-iris"><Play size={28} /></div>
              <p className="display text-2xl">No Sparks yet</p>
              <p className="mt-2 text-sm text-soft">Publish a clip up to 60 seconds and choose Sparks.</p>
              <button onClick={onCreate} className="btn-ice mt-5">Create with BoltCut</button>
            </div>
          </div>
        ) : clips.map((clip, index) => {
          const url = clipUrl(clip);
          const isActive = index === activeIndex;
          const profile = clip.profiles || {};
          const username = clip.creator_handle || clip.discord_handle || profile.username || 'Bragbolt Creator';
          const roles = ROLE_BADGES.filter(role => profile[role.key])
            .filter(role => role.key !== 'is_moderator' || (!profile.is_head_mod && !profile.is_developer));
          const hypes = Number(clip.hypes ?? clip.clip_hypes?.[0]?.count ?? 0) || 0;
          const isVertical = clip.aspect_ratio !== '16:9';
          return (
            <section key={clip.id} data-index={index} className="relative flex h-full snap-start snap-always items-center justify-center overflow-hidden">
              <div className={`relative h-full max-h-full w-full overflow-hidden ${isVertical ? 'max-w-[520px]' : 'max-w-[980px]'}`}>
                <video
                  ref={element => { if (element) videoRefs.current.set(String(clip.id), element); else videoRefs.current.delete(String(clip.id)); }}
                  src={url}
                  className={`h-full w-full bg-black ${isVertical ? 'object-cover' : 'object-contain'}`}
                  playsInline
                  loop
                  muted={muted}
                  preload={isActive ? 'auto' : 'metadata'}
                  onTimeUpdate={event => { if (isActive) setProgress((event.target as HTMLVideoElement).currentTime / Math.max(1, clipDuration(clip))); }}
                  onPlay={() => { if (isActive) setPlaying(true); }}
                  onPause={() => { if (isActive) setPlaying(false); }}
                />
                {!isVertical && <div className="absolute inset-0 -z-10 scale-110 bg-cover bg-center opacity-30 blur-3xl" style={{ backgroundImage: `url(${url})` }} />}
              </div>

              {isActive && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/35 to-transparent px-5 pb-7 pt-24">
                  <div className="pointer-events-auto flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-3">
                        <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border border-white/20 bg-iris text-sm font-black text-white">
                          {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : initials(username)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <UserAnimatedBadge icon={profile.active_icon} size={16} />
                            <p className="truncate text-sm font-bold text-white">{username}</p>
                            {roles.map(role => <span key={role.key} className={`rounded border px-1.5 py-px text-[9px] font-extrabold ${role.className}`}>{role.label}</span>)}
                          </div>
                          <p className="mt-1 truncate text-xs text-white/65">{clip.title || 'Untitled Spark'}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-3">
                      <button onClick={handleHype} disabled={!session?.user || hypeBusy === String(clip.id)} title={session?.user ? undefined : 'Sign in to hype clips'} className={`grid h-12 w-12 place-items-center rounded-full border transition-all ${clip.hyped_by_me ? 'border-rose-300 bg-rose-500/80 text-white' : 'border-white/20 bg-black/35 text-white hover:bg-black/55'}`} aria-label="Hype clip">
                        <Heart size={21} fill={clip.hyped_by_me ? 'currentColor' : 'none'} />
                      </button>
                      <span className="rounded bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white/80">{hypes} hype{hypes === 1 ? '' : 's'}</span>
                    </div>
                  </div>
                  <div className="pointer-events-auto mt-4 flex items-center gap-3">
                    <button onClick={() => setMuted(value => !value)} className="rounded-full bg-black/45 p-2.5 text-white transition-colors hover:bg-black/65" aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-ice transition-[width]" style={{ width: `${Math.min(100, progress * 100)}%` }} /></div>
                    <span className="rounded bg-black/45 px-2.5 py-1 text-[10px] font-bold text-white/80">≤ {Math.ceil(duration)}s</span>
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {!loading && !error && clips.length > 0 && (
        <div className="pointer-events-none absolute right-5 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-2">
          <button onClick={() => scrollTo(activeIndex - 1)} disabled={activeIndex === 0} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/65 disabled:opacity-30" aria-label="Previous clip"><ChevronUp size={18} /></button>
          <button onClick={() => scrollTo(activeIndex + 1)} disabled={activeIndex >= clips.length - 1} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/65 disabled:opacity-30" aria-label="Next clip"><ChevronDown size={18} /></button>
        </div>
      )}

      {!loading && !error && clips.length > 0 && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5">
          {clips.map((clip, index) => <span key={clip.id} className={`h-1.5 rounded-full transition-all ${index === activeIndex ? 'w-7 bg-ice' : 'w-1.5 bg-white/35'}`} />)}
        </div>
      )}

      {playing && activeClip && (
        <button onClick={() => { const video = videoRefs.current.get(String(activeClip.id)); if (video) { if (video.paused) void video.play(); else video.pause(); } }} className="absolute left-5 top-24 z-30 hidden items-center gap-2 rounded bg-black/40 px-3 py-2 text-xs font-semibold text-white/75 backdrop-blur transition-colors hover:text-white lg:flex" aria-label="Play or pause">
          <Flame size={14} className="text-ice" /> Bragbolt LIVE
        </button>
      )}
    </div>
  );
}
