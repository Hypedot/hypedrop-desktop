import React from 'react';
import {
  ChevronRight,
  Settings,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Film,
  Scissors,
  CircleDot,
  MoreHorizontal,
  Sliders,
  Smartphone,
  X,
} from 'lucide-react';

export function PreFlightChecklist({ 
  isOpen, 
  onClose, 
  hasMic, 
  hasSource, 
  isBroadcasting 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  hasMic: boolean; 
  hasSource: boolean; 
  isBroadcasting: boolean;
}) {
  if (!isOpen) return null;
  return (
    <div className="absolute left-4 top-4 w-64 bg-[#080a0f] border border-[#2D3039] rounded-xl p-4 pointer-events-auto z-50">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-white">HypeDrop Studio Pre-Flight</h3>
        <button onClick={onClose}><X size={14} className="text-[#5E626F]" /></button>
      </div>
      <div className="space-y-2">
        {[
          { label: 'Microphone', active: hasMic },
          { label: 'Network Speed', active: true },
          { label: 'Camera (Optional)', active: true },
          { label: 'Game Capture', active: hasSource }
        ].map((item, i) => (
          <div key={i} className="flex items-center justify-between text-xs p-2 bg-[#1A1C23] rounded">
            <span className="text-[#A1A4B0]">{item.label}</span>
            <span className={item.active ? "text-emerald-400" : "text-amber-400"}>
              {item.active ? 'Connected' : 'Missing'}
            </span>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-[#5E626F] mt-3">Complete the setup to go LIVE.</p>
    </div>
  );
}

export default function BroadcastDock({
  isBroadcasting,
  liveElapsed,
  streamMuted,
  micMuted,
  hasMic,
  onGoLive,
  onEndStream,
  onToggleStreamMute,
  onToggleMicMute,
  onToggleChecklist,
  onToggleAspect,
  onSaveClip,
  onOpenWatchTogether,
  onOpenSettings,
}: {
  isBroadcasting: boolean;
  liveElapsed: string;
  streamMuted: boolean;
  micMuted: boolean;
  hasMic: boolean;
  onGoLive: () => void;
  onEndStream: () => void;
  onToggleStreamMute: () => void;
  onToggleMicMute: () => void;
  onToggleChecklist: () => void;
  onToggleAspect: () => void;
  onSaveClip: () => void;
  onOpenWatchTogether: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <div className="w-full h-16 bg-[#060709] border-t border-[#2D3039] flex items-center justify-between px-4 gap-3">
      <div className="flex items-center gap-3">
        <button onClick={onToggleChecklist} className="p-2 hover:bg-[#1A1C23] rounded text-[#A1A4B0]" title="Checklist"><ChevronRight size={20} /></button>
        <div className="flex gap-1">
          <button onClick={onOpenWatchTogether} className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Watch2Gether"><Film size={20} /></button>
          <button onClick={onSaveClip} className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Instant Clip [F8]"><Scissors size={20} /></button>
          <button onClick={onToggleAspect} className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Aspect Ratio"><Smartphone size={20} /></button>
          <button className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Local Record"><CircleDot size={20} /></button>
          <button className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Audio Mixer"><Sliders size={20} /></button>
          <button onClick={onOpenSettings} className="p-2 hover:bg-[#1A1C23] rounded text-[#5E626F]" title="Studio Settings"><Settings size={20} /></button>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2">
          <button onClick={onToggleStreamMute} className="text-[#A1A4B0]">
            {streamMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          <input type="range" className="w-20 h-1 bg-[#1A1C23] rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-cyan-500 [&::-webkit-slider-thumb]:rounded-full" />
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onToggleMicMute} className="text-[#A1A4B0]">
            {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <input type="range" className="w-20 h-1 bg-[#1A1C23] rounded-full appearance-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-emerald-500 [&::-webkit-slider-thumb]:rounded-full" />
        </div>
      </div>

      <div>
        {!isBroadcasting ? (
          <button onClick={onGoLive} className="px-6 py-2 bg-red-600 hover:bg-red-500 rounded-lg text-sm font-bold text-white transition-colors">
            Go LIVE
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 bg-red-950/50 border border-red-500/50 rounded-lg flex items-center gap-2">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              <span className="text-red-200 text-xs font-mono font-bold">{liveElapsed}</span>
            </div>
            <button onClick={onEndStream} className="px-4 py-1.5 bg-[#2D3039] hover:bg-[#3D4049] rounded-lg text-xs font-bold text-white transition-colors">
              End
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

