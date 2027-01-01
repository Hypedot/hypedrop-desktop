import React, { useEffect, useState } from 'react';
import { Flame, Play, X } from 'lucide-react';
import { Segmented } from './Controls';
import { loadHighlights, toggleHype, type Highlight, type HighlightRange } from '../lib/board';
import { pulse } from '../lib/pulse';
import { UserAnimatedBadge } from './AnimatedIcon';

const RANGES = [{ value: 'day', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }] as const;

/** The clips people hyped the most. Hidden while there are none to show. */
export default function Highlights({ signedIn, onSignIn }: { signedIn: boolean; onSignIn: () => void }) {
  const [range, setRange] = useState<HighlightRange>('week');
  const [clips, setClips] = useState<Highlight[] | null>(null);
  const [everShown, setEverShown] = useState(false);
  const [playing, setPlaying] = useState<Highlight | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let current = true;
    loadHighlights(range).then(data => {
      if (!current) return;
      setClips(data);
      if (data?.length) setEverShown(true);
    }).catch(() => { if (current) setClips([]); });
    return () => { current = false; };
  }, [range, signedIn]);

  useEffect(() => {
    if (!playing) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setPlaying(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [playing]);

  async function hype(clip: Highlight) {
    if (!signedIn) return onSignIn();
    setProblem('');
    const show = (on: boolean) => setClips(list => list?.map(item => (item.clip_id === clip.clip_id && item.hyped_by_me !== on
      ? { ...item, hyped_by_me: on, hypes: Number(item.hypes) + (on ? 1 : -1) } : item)) || null);
    show(!clip.hyped_by_me);
    if (!clip.hyped_by_me) pulse({ power: 0.5, tone: 'gold', sparks: 26 });
    try {
      show(await toggleHype(clip.clip_id));
    } catch (error: any) {
      show(clip.hyped_by_me);
      setProblem(error?.message || 'The hype did not arrive. Try again.');
    }
  }

  if (!everShown) return null;
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 className="display text-xl">Most hyped clips</h2>
        <div className="w-[320px]"><Segmented label="Highlights period" options={RANGES} value={range} onChange={setRange} isPro /></div>
      </div>
      {problem && <p role="status" className="mb-3 text-sm text-red-300">{problem}</p>}
      <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-3">
        {clips?.map((clip, index) => (
          <article key={clip.clip_id} className="min-w-0">
            <button onClick={() => setPlaying(clip)} aria-label={`Play ${clip.title}`} className="group relative block aspect-video w-full overflow-hidden rounded-2xl bg-well">
              <video src={`${clip.video_url}#t=1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
              <span className="absolute inset-0 grid place-items-center opacity-0 transition-opacity group-hover:opacity-100"><span className="grid h-14 w-14 place-items-center rounded-full bg-black/60"><Play size={22} fill="currentColor" /></span></span>
              {index === 0 && Number(clip.hypes) > 0 && <span className="absolute left-3 top-3 rounded-lg bg-amber-300 px-2.5 py-1 text-xs font-bold text-ink">Clip of the {range}</span>}
            </button>
            <div className="mt-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[15px] font-semibold">{clip.title || 'Untitled clip'}</h3>
                <p className="flex items-center gap-1 truncate text-xs text-dim"><UserAnimatedBadge icon={clip.creator_icon} size={13} /><span className="truncate">{clip.creator || 'A Bragbolt player'}</span></p>
              </div>
              <button onClick={() => void hype(clip)} aria-pressed={clip.hyped_by_me} aria-label={`Hype ${clip.title}`} className={`btn px-3 ${clip.hyped_by_me ? 'bg-amber-300 text-ink' : 'bg-raised text-chalk hover:bg-lift'}`}>
                <Flame size={16} fill={clip.hyped_by_me ? 'currentColor' : 'none'} /> {Number(clip.hypes)}
              </button>
            </div>
          </article>
        ))}
      </div>
      {clips && !clips.length && <p className="rounded-2xl bg-panel p-7 text-sm text-soft">No clips in this period yet. Publish one and it shows up here.</p>}
      {playing && (
        <div role="dialog" aria-modal="true" aria-label={playing.title} onClick={() => setPlaying(null)} className="veil-in fixed inset-0 z-[100] grid place-items-center bg-black/85 p-10">
          <div className="w-full max-w-5xl" onClick={event => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h2 className="display truncate text-xl">{playing.title}</h2><button onClick={() => setPlaying(null)} aria-label="Close" className="btn-glass px-2.5"><X size={18} /></button></div>
            <video src={playing.video_url} controls autoPlay className="max-h-[75vh] w-full rounded-2xl bg-black" />
          </div>
        </div>
      )}
    </section>
  );
}
