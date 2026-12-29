import React from 'react';
import {
  ChevronRight,
  Settings,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Scissors,
} from 'lucide-react';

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
    <div className="w-full h-16 bg-[#060709] border-t border-[#2D3039] flex items-center justify-between px-4 gap-3">
      <div className="flex items-center gap-3">
        <button onClick={onToggleChecklist} className="p-2 hover:bg-[#1A1C23] rounded text-[#A1A4B0]" title="Checklist"><ChevronRight size={20} /></button>
        <div className="flex gap-1">
          <button onClick={onSaveClip} className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title={`Save the last 30 seconds [${clipKey}]`} aria-label="Save clip"><Scissors size={20} /></button>
          <button onClick={onOpenSettings} className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Studio Settings"><Settings size={20} /></button>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <button onClick={onToggleStreamMute} className="text-[#A1A4B0]">
            {streamMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          <input type="range" min={0} max={100} value={streamLevel} onChange={e => onStreamLevel(Number(e.target.value))} aria-label="Game volume" className="w-20 h-1 bg-[#1A1C23] rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-cyan-500 [&::-webkit-slider-thumb]:rounded-full" />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onToggleMicMute} className="text-[#A1A4B0]">
            {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <input type="range" min={0} max={100} value={micLevel} onChange={e => onMicLevel(Number(e.target.value))} aria-label="Microphone volume" className="w-20 h-1 bg-[#1A1C23] rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-emerald-500 [&::-webkit-slider-thumb]:rounded-full" />
        </div>
      </div>

      <div>
        {isBroadcasting ? (
          <button onClick={onEndStream} className="px-6 py-2 bg-[#FF4655] hover:bg-[#FF4655]/80 rounded-lg text-sm font-bold text-white transition-colors">End Stream</button>
        ) : (
          <button onClick={onGoLive} className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-sm font-bold text-white transition-colors">Go LIVE</button>
        )}
      </div>
    </div>
  );
}
