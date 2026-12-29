import React from 'react';
import {
  ListChecks,
  MicOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import AnimatedIcon from './AnimatedIcon';

export default function BroadcastDock({
  isBroadcasting,
  streamMuted,
  micMuted,
  onGoLive,
  onEndStream,
  onToggleStreamMute,
  onToggleMicMute,
  onToggleChecklist,
  onSaveClip,
  onOpenSettings,
  streamLevel,
  micLevel,
  onStreamLevel,
  onMicLevel,
  clipKey,
}: {
  isBroadcasting: boolean;
  streamMuted: boolean;
  micMuted: boolean;
  onGoLive: () => void;
  onEndStream: () => void;
  onToggleStreamMute: () => void;
  onToggleMicMute: () => void;
  onToggleChecklist: () => void;
  onSaveClip: () => void;
  onOpenSettings: () => void;
  streamLevel: number;
  micLevel: number;
  onStreamLevel: (level: number) => void;
  onMicLevel: (level: number) => void;
  clipKey: string;
}) {
  return (
    <div className="w-full h-16 rounded-2xl bg-sheet ring-1 ring-line flex items-center justify-between px-4 gap-3">
      <div className="flex items-center gap-3">
        <button onClick={onToggleChecklist} className="p-2 hover:bg-surface rounded text-soft" title="Checklist"><ListChecks size={20} /></button>
        <div className="flex gap-1">
          <button onClick={onSaveClip} className="p-2 hover:bg-surface rounded text-dim" title={`Save the last 30 seconds [${clipKey}]`} aria-label="Save clip"><AnimatedIcon icon="scissors" size={20} interaction="click-replay" /></button>
          <button onClick={onOpenSettings} className="p-2 hover:bg-surface rounded text-dim" title="Studio Settings"><AnimatedIcon icon="settings" size={20} interaction="click-replay" /></button>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <button onClick={onToggleStreamMute} className="text-soft">
            {streamMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          <input type="range" min={0} max={100} value={streamLevel} onChange={e => onStreamLevel(Number(e.target.value))} aria-label="Game volume" className="w-20 h-1 bg-surface rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:rounded-full" />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onToggleMicMute} className="text-soft">
            {micMuted ? <MicOff size={20} /> : <AnimatedIcon icon="microphone" size={20} interaction="click-toggle" active={!micMuted} />}
          </button>
          <input type="range" min={0} max={100} value={micLevel} onChange={e => onMicLevel(Number(e.target.value))} aria-label="Microphone volume" className="w-20 h-1 bg-surface rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:rounded-full" />
        </div>
      </div>

      <div>
        {isBroadcasting ? (
          <button onClick={onEndStream} className="px-6 py-2 bg-signal hover:bg-red-400 rounded-xl text-sm font-semibold text-ink transition-colors">End stream</button>
        ) : (
          <button onClick={onGoLive} className="px-6 py-2 bg-ice text-ink hover:bg-white rounded-xl text-sm font-semibold transition-colors">Go LIVE</button>
        )}
      </div>
    </div>
  );
}
