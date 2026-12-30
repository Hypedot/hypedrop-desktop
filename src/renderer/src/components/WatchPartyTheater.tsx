import React, { useMemo, useRef } from 'react';
import { Link2, MonitorUp, Plus, Radio, Send, Trash2 } from 'lucide-react';

type Props = {
  queue: string[];
  currentUrl: string;
  sourceMode: 'link' | 'screen';
  isHost: boolean;
  allowViewerLinks: boolean;
  screenPreview?: React.RefObject<HTMLVideoElement>;
  onInputUrl: (url: string) => void;
  inputUrl: string;
  onPlayNow: (url: string) => void;
  onAdd: (url: string) => void;
  onAdvance: () => void;
  onSourceMode: (mode: 'link' | 'screen') => void;
  onPlayback: (action: 'play' | 'pause' | 'seek', currentTime: number, playbackRate: number) => void;
  onReaction: (emoji: string) => void;
  onAllowViewerLinks: (value: boolean) => void;
  sourceControls?: React.ReactNode;
  chat: React.ReactNode;
};

function embedUrl(url: string) {
  const value = (url || "").trim();
  const youtube = value.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,})/i);
  if (youtube?.[1]) return `https://www.youtube.com/embed/${youtube[1]}?enablejsapi=1&rel=0`;
  const vimeo = value.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo?.[1]) return `https://player.vimeo.com/video/${vimeo[1]}`;
  if (/twitch\.tv/i.test(value)) {
    const channel = value.match(/twitch\.tv\/([^/?#]+)/i)?.[1];
    return channel ? `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${encodeURIComponent(location.hostname)}&muted=false` : value;
  }
  if (/kick\.com/i.test(value)) return value;
  if (/soundcloud\.com/i.test(value)) return `https://w.soundcloud.com/player/?url=${encodeURIComponent(value)}&auto_play=false`;
  return value;
}

export default function WatchPartyTheater(props: Props) {
  const direct = /\.(mp4|webm)(\?|$)/i.test(props.currentUrl);
  const embedded = useMemo(() => embedUrl(props.currentUrl), [props.currentUrl]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const seekRef = useRef<HTMLInputElement | null>(null);
  const playback = (action: 'play' | 'pause' | 'seek') => {
    const currentTime = direct && videoRef.current ? videoRef.current.currentTime : Number(seekRef.current?.value || 0);
    const rate = direct && videoRef.current ? videoRef.current.playbackRate : 1;
    props.onPlayback(action, currentTime, rate);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-4">
      <div className="min-w-0 space-y-3">
        <div className="rounded-2xl border border-line bg-panel p-3">
          <div className="flex gap-2">
            <input value={props.inputUrl} onChange={e => props.onInputUrl(e.target.value)} placeholder="YouTube, Twitch, Kick, Vimeo, SoundCloud or direct .mp4/.webm" className="min-w-0 flex-1 rounded-lg border border-line bg-deep px-3 py-2 text-xs" />
            <button onClick={() => props.onPlayNow(props.inputUrl)} className="rounded-lg bg-ice text-ink px-3 text-xs font-bold">Play Now</button>
            <button onClick={() => props.onAdd(props.inputUrl)} className="flex items-center gap-1 rounded-lg border border-line bg-surface px-3 text-xs font-bold"><Plus size={13} /> Add to Playlist</button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button onClick={() => props.onSourceMode('link')} className={`flex items-center gap-1 rounded-lg px-3 py-2 text-2xs font-bold ${props.sourceMode === 'link' ? 'bg-iris text-white' : 'bg-raised text-soft'}`}><Link2 size={13} /> Synced Link</button>
            <button onClick={() => props.onSourceMode('screen')} className={`flex items-center gap-1 rounded-lg px-3 py-2 text-2xs font-bold ${props.sourceMode === 'screen' ? 'bg-party' : 'bg-raised text-soft'}`}><MonitorUp size={13} /> Stream Screen / Browser</button>
            {props.sourceMode === 'screen' && props.sourceControls}
          </div>
        </div>
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-black">
          {props.sourceMode === 'screen' ? (
            <video ref={props.screenPreview} autoPlay muted={props.isHost} playsInline className="h-full w-full object-contain" />
          ) : props.currentUrl && direct ? (
            <video ref={videoRef} src={props.currentUrl} controls autoPlay playsInline onEnded={props.onAdvance} onPlay={() => playback('play')} onPause={() => playback('pause')} onRateChange={() => playback('play')} onSeeked={() => playback('seek')} className="h-full w-full object-contain" />
          ) : props.currentUrl ? (
            <iframe title="Watch Party Media" src={embedded} className="h-full w-full border-0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-dim"><Radio size={40} /><p className="mt-3 text-xs font-bold">Paste a link to start the Watch Party</p></div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-3">
          <button onClick={() => playback('play')} className="rounded-lg bg-raised px-3 py-2 text-xs font-bold">▶ Play</button>
          <button onClick={() => playback('pause')} className="rounded-lg bg-raised px-3 py-2 text-xs font-bold">Ⅱ Pause</button>
          <span className="text-2xs text-soft">Seek</span>
          <input ref={seekRef} type="range" min="0" max="7200" defaultValue="0" onChange={() => playback('seek')} className="min-w-24 flex-1 accent-[#5C78F0]" />
          <span className="text-2xs text-soft">1×</span>
        </div>
      </div>
      <aside className="space-y-3">
        <div className="rounded-2xl border border-line bg-panel p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Shared Video Queue</h3>
            <span className="flex items-center gap-2">
              {props.isHost && props.queue.length > 1 && (
                <button onClick={props.onAdvance} className="rounded-full bg-raised px-2 py-1 text-2xs font-bold text-soft hover:text-chalk">Next</button>
              )}
              {props.isHost && <button onClick={() => props.onAllowViewerLinks(!props.allowViewerLinks)} className={`rounded-full px-2 py-1 text-2xs font-bold ${props.allowViewerLinks ? 'bg-emerald-500/15 text-emerald-300' : 'bg-raised text-dim'}`}>Allow viewers: {props.allowViewerLinks ? 'ON' : 'OFF'}</button>}
            </span>
          </div>
          <div className="mt-3 max-h-40 space-y-2 overflow-y-auto">
            {props.queue.map((url, index) => <button key={`${url}-${index}`} onClick={() => props.onPlayNow(url)} className="block w-full truncate rounded-lg bg-well p-2 text-left text-2xs text-soft hover:text-cyan-300">{index + 1}. {url}</button>)}
            {!props.queue.length && <p className="text-2xs text-dim">The playlist is empty.</p>}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-panel p-4">
          <p className="text-2xs font-bold text-soft">Reactions</p>
          <div className="mt-2 flex gap-2">{['😂', '🔥', '💀', '👏', '🍿'].map(emoji => <button key={emoji} onClick={() => props.onReaction(emoji)} className="rounded-full border border-line bg-raised p-2 text-base">{emoji}</button>)}</div>
        </div>
        {props.chat}
      </aside>
    </div>
  );
}
