import React, { useEffect, useRef, useState } from 'react';
import { Check, Play, Scissors, Smartphone, X } from 'lucide-react';
import type { StreamMarker } from '../../../main/streamMarkers';
import { fileUrl } from '../lib/fileUrl';
import { clock, moveEnd, rangeForMarker, reachOfMarker, type Range } from '../lib/highlights';

type Props = {
  clip: { id: string; title: string; filePath: string; markers: StreamMarker[]; durationSec?: number };
  onClose: () => void;
  onSaved: (message: string) => void;
  /** Opens the ordinary trimmer for the whole recording. */
  onTrimWhole: () => void;
};

/** The moments marked during a stream, on its timeline. Each one becomes a clip of its own. */
export default function HighlightStudio({ clip, onClose, onSaved, onTrimWhole }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [selected, setSelected] = useState(0);
  const [ranges, setRanges] = useState<Record<number, Range>>({});
  const [saved, setSaved] = useState<Record<number, string>>({});
  const [title, setTitle] = useState('');
  const [framing, setFraming] = useState<'center' | 'blur'>('center');
  const [busy, setBusy] = useState<'wide' | 'vertical' | null>(null);
  const [error, setError] = useState('');

  const marker = clip.markers[selected];
  const range = ranges[selected] ?? rangeForMarker(marker, duration || marker.t + 5);
  const reach = reachOfMarker(marker, duration || marker.t + 5);
  const rangeRef = useRef(range);
  rangeRef.current = range;

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [busy, onClose]);

  const seek = (seconds: number) => { if (videoRef.current) videoRef.current.currentTime = seconds; };
  function select(index: number) {
    if (busy) return;
    setSelected(index);
    setTitle('');
    setError('');
    seek((ranges[index] ?? rangeForMarker(clip.markers[index], duration)).start);
  }
  function move(side: keyof Range, value: number) {
    const next = moveEnd(range, reach, side, value);
    setRanges({ ...ranges, [selected]: next });
    videoRef.current?.pause();
    seek(next[side]);
  }

  async function save(format: 'wide' | 'vertical') {
    const api = window.electronAPI;
    setBusy(format);
    setError('');
    videoRef.current?.pause();
    try {
      const source = { inputPath: clip.filePath, startSec: range.start, endSec: range.end };
      const result = format === 'wide' ? await api.trimClip?.(source) : await api.exportHypereel?.({ ...source, mode: framing });
      if (!result?.ok || !result.outputPath) throw new Error('The highlight could not be saved.');
      await api.saveClip({
        filePath: result.outputPath,
        title: title.trim() || `${clip.title || 'Stream'}, ${clock(marker.t)}`,
        durationSec: Math.max(1, Math.round(range.end - range.start)),
        source: format === 'wide' ? 'import' : 'hypereel',
        temporary: true
      });
      setSaved({ ...saved, [selected]: format === 'wide' ? 'Saved' : 'Saved 9:16' });
      onSaved(format === 'wide' ? 'Highlight saved to your clips.' : '9:16 highlight saved to your clips.');
    } catch (err: any) {
      setError(err?.message || 'The highlight could not be saved.');
    } finally {
      setBusy(null);
    }
  }

  const length = Math.round((range.end - range.start) * 10) / 10;
  const part = (value: number) => `${((value - reach.start) / Math.max(0.1, reach.end - reach.start)) * 100}%`;

  return (
    <div role="dialog" aria-modal="true" aria-label="Highlight Studio" className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-5">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-sheet">
        <header className="flex items-center justify-between gap-4 px-7 py-5">
          <div className="min-w-0">
            <h2 className="display text-2xl">Highlight Studio</h2>
            <p className="mt-1 truncate text-sm text-soft">{clip.title || 'Stream'}, {clip.markers.length} {clip.markers.length === 1 ? 'moment' : 'moments'} marked</p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            <button onClick={onTrimWhole} disabled={!!busy} className="btn-glass">Trim the whole stream</button>
            <button onClick={onClose} disabled={!!busy} aria-label="Close" className="btn-glass px-2.5"><X size={18} /></button>
          </div>
        </header>

        <div className="overflow-y-auto px-7 pb-7">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <video
              ref={videoRef}
              src={fileUrl(clip.filePath)}
              controls
              onLoadedMetadata={event => {
                const length = event.currentTarget.duration;
                if (!Number.isFinite(length)) return;
                setDuration(length);
                event.currentTarget.currentTime = rangeForMarker(marker, length).start;
              }}
              onTimeUpdate={event => {
                // Playing stops where the highlight ends, but only when it was playing the highlight.
                const { currentTime } = event.currentTarget, { end } = rangeRef.current;
                if (!event.currentTarget.paused && currentTime >= end && currentTime < end + 0.6) event.currentTarget.pause();
              }}
              className="aspect-video max-h-[44vh] w-full rounded-2xl bg-black"
            />

            <div className="space-y-5">
              <label className="block text-sm text-soft">
                Title
                <input value={title} maxLength={100} onChange={event => setTitle(event.target.value)} placeholder={`${clip.title || 'Stream'}, ${clock(marker.t)}`} className="mt-2 h-11 w-full rounded-xl border border-line bg-well px-4 text-sm text-chalk placeholder:text-dim" />
              </label>
              <div>
                <p className="text-sm text-soft">9:16 framing</p>
                <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-well p-1">
                  {([['center', 'Zoom to center'], ['blur', 'Blurred edges']] as const).map(([value, label]) => (
                    <button key={value} aria-pressed={framing === value} onClick={() => setFraming(value)} className={`rounded-lg px-2 py-2 text-xs font-medium ${framing === value ? 'bg-iris text-white' : 'text-soft hover:text-chalk'}`}>{label}</button>
                  ))}
                </div>
              </div>
              <button onClick={() => void save('wide')} disabled={!!busy || !duration} className="btn-ice h-11 w-full"><Scissors size={16} /> {busy === 'wide' ? 'Saving…' : 'Save highlight'}</button>
              <button onClick={() => void save('vertical')} disabled={!!busy || !duration} className="btn-glass h-11 w-full"><Smartphone size={16} /> {busy === 'vertical' ? 'Saving…' : 'Save as 9:16'}</button>
              <p role="status" className={`min-h-[20px] text-sm ${error ? 'text-red-300' : 'text-dim'}`}>{error || (busy ? 'This can take a moment.' : 'Nothing is published. Highlights go to your library.')}</p>
            </div>
          </div>

          <section aria-label="Marked moments" className="mt-6">
            <div className="relative h-9 rounded-xl bg-well">
              {clip.markers.map((item, index) => (
                <button
                  key={item.t}
                  onClick={() => select(index)}
                  aria-label={`Moment at ${clock(item.t)}`}
                  title={clock(item.t)}
                  className="group absolute inset-y-0 w-4 -translate-x-1/2"
                  style={{ left: `${Math.min(99.4, Math.max(0.6, (item.t / Math.max(1, duration || clip.markers.at(-1)!.t)) * 100))}%` }}
                >
                  <span className={`mx-auto block h-full w-1 rounded-full transition-colors ${index === selected ? 'bg-amber-300' : 'bg-cyan-300/60 group-hover:bg-cyan-300'}`} />
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-dim"><span>0:00</span><span>{duration ? clock(duration) : ''}</span></div>
            <ol className="mt-4 flex flex-wrap gap-2">
              {clip.markers.map((item, index) => (
                <li key={item.t}>
                  <button onClick={() => select(index)} aria-current={index === selected} className={`flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold ${index === selected ? 'bg-iris text-white' : 'bg-surface text-soft hover:text-chalk'}`}>
                    {clock(item.t)}
                    {saved[index] && <span className="flex items-center gap-1 text-xs text-amber-300"><Check size={14} strokeWidth={3} /> {saved[index]}</span>}
                  </button>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Length of this highlight" className="mt-6 rounded-2xl bg-well p-5">
            <div className="flex items-center justify-between gap-4 text-sm">
              <button onClick={() => { seek(range.start); void videoRef.current?.play(); }} className="btn-glass h-9"><Play size={14} fill="currentColor" /> Play highlight</button>
              <p className="text-soft"><span className="font-semibold text-chalk">{clock(range.start)}</span> to <span className="font-semibold text-chalk">{clock(range.end)}</span>, {length} seconds</p>
            </div>
            <div aria-hidden className="relative mt-5 h-2 rounded-full bg-raised">
              <span className="absolute inset-y-0 rounded-full bg-beam" style={{ left: part(range.start), right: `calc(100% - ${part(range.end)})` }} />
              <span className="absolute -inset-y-1.5 w-0.5 rounded bg-amber-300" style={{ left: part(marker.t) }} />
            </div>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              {(['start', 'end'] as const).map(side => (
                <label key={side} className="text-xs text-soft">
                  {side === 'start' ? 'Start' : 'End'}
                  <input type="range" min={reach.start} max={reach.end} step={0.1} value={range[side]} disabled={!!busy || !duration} onChange={event => move(side, Number(event.target.value))} aria-valuetext={clock(range[side])} className="mt-2 w-full cursor-pointer accent-[#5C78F0]" />
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
