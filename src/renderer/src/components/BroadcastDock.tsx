import React, { useEffect, useRef, useState } from 'react';
import {
  Activity, Bookmark, Check, ChevronDown, ClipboardList, Clock3, Eye, Headphones,
  Link2, Mic, MicOff, Radio, Scissors, Settings2, SlidersHorizontal, VolumeX
} from 'lucide-react';
import type { SettingsTab } from '../lib/settingsNavigation';
import type { BroadcastHealth } from '../lib/broadcastHealth';

type Props = {
  isBroadcasting: boolean;
  isStarting: boolean;
  elapsed: number;
  health?: BroadcastHealth | null;
  streamMuted: boolean;
  micMuted: boolean;
  streamLevel: number;
  micLevel: number;
  meters: { game: number; microphone: number };
  testingAudio: boolean;
  audioError: string | null;
  onTestAudio: () => void;
  clipKey: string;
  markerKey: string;
  onMarkMoment: () => void;
  onGoLive: () => void;
  onEndStream: () => void;
  onToggleStreamMute: () => void;
  onToggleMicMute: () => void;
  onStreamLevel: (level: number) => void;
  onMicLevel: (level: number) => void;
  onToggleChecklist: () => void;
  onSaveClip: (seconds: number) => Promise<void>;
  onOpenSettings: (tab: SettingsTab) => void;
  onCopyLink: () => void;
};

const clipLengths = [10, 15, 30] as const;
const settingsLinks: { label: string; tab: SettingsTab }[] = [
  { label: 'Audio sources', tab: 'audio' },
  { label: 'Video quality', tab: 'video' },
  { label: 'Replay settings', tab: 'replay' },
  { label: 'Keyboard shortcuts', tab: 'keybinds' }
];

function elapsedLabel(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(s / 60) % 60).padStart(2, '0');
  const rest = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${minutes}:${rest}` : `${minutes}:${rest}`;
}

function AudioControl({ label, muted, level, signal, onMute, onLevel, microphone = false, live }: {
  label: string; muted: boolean; level: number; onMute: () => void;
  signal: number; onLevel: (level: number) => void; microphone?: boolean; live: boolean;
}) {
  const Icon = microphone ? (muted ? MicOff : Mic) : (muted ? VolumeX : Headphones);
  const percent = muted || level <= 0 ? 0 : Math.round(Math.max(0, Math.min(1, signal)) * 100);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button type="button" onClick={onMute} disabled={!live} aria-label={`${muted ? 'Unmute' : 'Mute'} ${label}`}
        aria-pressed={muted} title={live ? `${muted ? 'Unmute' : 'Mute'} ${label}` : 'Mute controls are available while live'}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 ${muted ? 'bg-red-500/15 text-red-300' : 'bg-white/5 text-cyan-200 hover:bg-white/10'}`}>
        <Icon size={18} />
      </button>
      <div className="min-w-0">
        <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold text-soft">
          <span>{label}</span><span className="font-mono text-dim">{muted ? 'Muted' : `${level}%`}</span>
        </div>
        <input type="range" min={0} max={100} value={level} onChange={e => onLevel(Number(e.target.value))}
          aria-label={`${label} volume`}
          className="block h-1.5 w-20 cursor-pointer appearance-none rounded-full bg-well accent-cyan-400 sm:w-24"
          style={{ background: `linear-gradient(to right, ${muted ? '#64748b' : '#22d3ee'} ${level}%, #26324c ${level}%)` }} />
        <div role="meter" aria-label={`${label} audio signal`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
          className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-[#26324c] sm:w-24">
          <div className="h-full rounded-full transition-[width] duration-100"
            style={{ width: `${percent}%`, background: 'linear-gradient(90deg, #22c55e, #84cc16 65%, #eab308 82%, #ef4444)' }} />
        </div>
      </div>
    </div>
  );
}

export default function BroadcastDock(props: Props) {
  const [seconds, setSeconds] = useState<number>(30);
  const [menu, setMenu] = useState<'settings' | 'end' | null>(null);
  const [saving, setSaving] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => {
      if (!dockRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  const saveClip = async () => {
    if (saving || !props.isBroadcasting) return;
    setSaving(true);
    try { await props.onSaveClip(seconds); } finally { setSaving(false); }
  };
  const healthy = props.health?.level === 'smooth';
  const waiting = props.health?.level === 'waiting';

  return (
    <div ref={dockRef} data-studio-dock className="relative rounded-2xl border border-line bg-sheet px-3 py-2 shadow-xl shadow-black/30">
      {menu && (
        <div role="dialog" aria-label={menu === 'settings' ? 'Studio settings' : 'End stream confirmation'}
          className="absolute bottom-full right-3 z-50 mb-2 w-60 rounded-xl border border-line bg-sheet p-2 shadow-2xl shadow-black/50">
          {menu === 'settings' ? <>
            <div className="px-2 py-1.5 text-xs font-black text-white">Studio settings</div>
            {settingsLinks.map(link => (
              <button type="button" key={link.tab} onClick={() => { setMenu(null); props.onOpenSettings(link.tab); }}
                className="block w-full rounded-lg px-2 py-2 text-left text-xs font-semibold text-soft hover:bg-white/10 hover:text-white">
                {link.label}
              </button>
            ))}
          </> : <>
            <div className="px-2 py-1.5 text-sm font-bold text-white">End this stream?</div>
            <p className="px-2 pb-2 text-xs text-soft">Your live broadcast will stop.</p>
            <div className="flex gap-2 px-2 pb-1">
              <button type="button" onClick={() => setMenu(null)} className="btn-glass flex-1 text-xs">Cancel</button>
              <button type="button" onClick={() => { setMenu(null); props.onEndStream(); }}
                className="flex-1 rounded-lg bg-red-500 px-2 py-2 text-xs font-bold text-white hover:bg-red-400">End stream</button>
            </div>
          </>}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="status" className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-black ${props.isBroadcasting ? 'bg-red-500/15 text-red-300' : 'bg-well text-soft'}`}>
            <Radio size={16} /> {props.isBroadcasting ? 'LIVE' : 'STANDBY'}
          </div>
          {props.isBroadcasting && <>
            <span className="flex items-center gap-1 text-xs font-semibold text-soft" title="Stream duration"><Clock3 size={14} /> {elapsedLabel(props.elapsed)}</span>
            <span className="flex items-center gap-1 text-xs font-semibold text-soft" title="Current viewers"><Eye size={14} /> {props.health?.viewers ?? 0}</span>
            <span title={props.health?.detail || 'Waiting for stream statistics'}
              className={`hidden items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold lg:flex ${healthy ? 'bg-emerald-500/15 text-emerald-300' : waiting ? 'bg-cyan-500/10 text-cyan-200' : 'bg-amber-500/15 text-amber-300'}`}>
              <Activity size={13} /> {healthy ? 'Healthy' : waiting ? 'Waiting for viewers' : props.health?.label?.replace('LIVE • ', '') || 'Connecting'}
            </span>
          </>}
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-black/15 px-2 py-1">
          <AudioControl label="Desktop" muted={props.streamMuted} level={props.streamLevel} signal={props.meters.game} onMute={props.onToggleStreamMute} onLevel={props.onStreamLevel} live={props.isBroadcasting} />
          <AudioControl label="Mic" muted={props.micMuted} level={props.micLevel} signal={props.meters.microphone} onMute={props.onToggleMicMute} onLevel={props.onMicLevel} microphone live={props.isBroadcasting} />
          {!props.isBroadcasting && <button type="button" onClick={props.onTestAudio} title={props.audioError || 'Test microphone and selected desktop audio locally'}
            className="rounded-lg bg-white/5 px-2 py-1.5 text-2xs font-bold text-cyan-200 hover:bg-white/10">{props.testingAudio ? 'Stop test' : 'Test audio'}</button>}
          {props.audioError && props.testingAudio && <span role="status" className="max-w-32 text-2xs text-amber-300">{props.audioError}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={props.onToggleChecklist} title="Pre-flight checklist" aria-label="Pre-flight checklist"
            className="grid h-9 w-9 place-items-center rounded-lg text-soft hover:bg-white/10"><ClipboardList size={17} /></button>
          <button type="button" onClick={props.onCopyLink} title="Copy watch link" aria-label="Copy watch link"
            className="grid h-9 w-9 place-items-center rounded-lg text-soft hover:bg-white/10"><Link2 size={17} /></button>
          <button type="button" onClick={() => setMenu(menu === 'settings' ? null : 'settings')} aria-expanded={menu === 'settings'}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-white/5 px-2.5 text-xs font-bold text-soft hover:bg-white/10">
            <Settings2 size={16} /> Settings <ChevronDown size={12} />
          </button>
          {props.isBroadcasting && <button type="button" onClick={props.onMarkMoment} title={`Mark this moment for Highlight Studio [${props.markerKey}]`}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-amber-300/15 px-2.5 text-xs font-bold text-amber-300 hover:bg-amber-300/25">
            <Bookmark size={15} /> Mark moment
          </button>}
          <div className="flex h-9 items-center overflow-hidden rounded-lg bg-violet-500/15 text-violet-200 ring-1 ring-violet-400/35">
            <button type="button" disabled={!props.isBroadcasting || saving} onClick={() => { void saveClip(); }}
              title={`Save the last ${seconds} seconds [${props.clipKey}]`}
              className="flex h-full items-center gap-1.5 px-2.5 text-xs font-bold hover:bg-violet-500/20 disabled:opacity-45">
              {saving ? <Check size={15} /> : <Scissors size={15} />} {saving ? 'Saving…' : 'Save clip'}
            </button>
            <select aria-label="Clip length in seconds" value={seconds} onChange={e => setSeconds(Number(e.target.value))}
              className="h-full cursor-pointer border-l border-violet-400/30 bg-transparent px-1 text-xs font-bold outline-none">
              {clipLengths.map(n => <option key={n} value={n} className="bg-sheet text-white">{n}s</option>)}
            </select>
          </div>
          {props.isBroadcasting
            ? <button type="button" onClick={() => setMenu(menu === 'end' ? null : 'end')}
                className="h-9 rounded-lg bg-red-500 px-3 text-xs font-black text-white hover:bg-red-400">End stream</button>
            : <button type="button" disabled={props.isStarting} onClick={props.onGoLive}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-cyan-300 px-3 text-xs font-black text-ink hover:bg-cyan-200 disabled:opacity-50">
                <SlidersHorizontal size={15} /> {props.isStarting ? 'Starting…' : 'Go LIVE'}
              </button>}
        </div>
      </div>
    </div>
  );
}
