import React, { useState } from 'react';
import {
  ChevronRight,
  Settings,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Monitor,
  LayoutGrid,
  Sparkles,
  Film,
  Scissors,
  CircleDot,
  MoreHorizontal,
  Sliders,
  Smartphone,
  CheckCircle2,
  X,
} from 'lucide-react';

export function PreFlightChecklist({ onClose }: { onClose: () => void }) {
  return (
    <div className="absolute left-4 top-4 w-64 bg-[#080a0f] border border-[#2D3039] rounded-xl p-4 pointer-events-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-white">Pre-Flight Checklist</h3>
        <button onClick={onClose}><X size={14} className="text-[#5E626F]" /></button>
      </div>
      <div className="space-y-2">
        {[
          { label: 'Microphone', status: 'connected' },
          { label: 'Network Speed', status: 'connected' },
          { label: 'Camera', status: 'optional' },
          { label: 'Game Capture', status: 'active' }
        ].map((item, i) => (
          <div key={i} className="flex items-center justify-between text-xs p-2 bg-[#1A1C23] rounded">
            <span className="text-[#A1A4B0]">{item.label}</span>
            <span className="text-emerald-400">{item.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BroadcastDock({ onGoLive }: { onGoLive: () => void }) {
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [isLive, setIsLive] = useState(false);

  return (
    <div className="absolute inset-0 flex flex-col pointer-events-none">
      {/* Checklist */}
      {checklistOpen && (
        <div className="absolute left-4 top-4 w-64 bg-[#080a0f] border border-[#2D3039] rounded-xl p-4 pointer-events-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-white">Pre-Flight Checklist</h3>
            <button onClick={() => setChecklistOpen(false)}><X size={14} className="text-[#5E626F]" /></button>
          </div>
          <div className="space-y-2">
            {[
              { label: 'Microphone', status: 'connected' },
              { label: 'Network Speed', status: 'connected' },
              { label: 'Camera', status: 'optional' },
              { label: 'Game Capture', status: 'active' }
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between text-xs p-2 bg-[#1A1C23] rounded">
                <span className="text-[#A1A4B0]">{item.label}</span>
                <span className="text-emerald-400">{item.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Center Stage */}
      <div className="flex-1 flex items-center justify-center p-20">
        <div className="w-full aspect-video bg-[#090d16] border border-[#2D3039] rounded-xl flex items-center justify-center">
          <span className="text-[#5E626F] text-sm">Broadcasting Stage</span>
        </div>
      </div>

      {/* Bottom Dock */}
      <div className="h-16 bg-[#060709] border-t border-[#2D3039] flex items-center px-4 gap-4 pointer-events-auto">
        <button onClick={() => setChecklistOpen(!checklistOpen)} className="p-2 hover:bg-[#1A1C23] rounded"><ChevronRight size={20} /></button>
        <div className="flex gap-2">
          {[Sparkles, Film, Scissors, CircleDot, MoreHorizontal, Sliders, Smartphone].map((Icon, i) => (
            <button key={i} className="p-2 hover:bg-[#1A1C23] rounded"><Icon size={20} /></button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <button className="p-2"><Mic size={20} /></button>
          <button className="p-2"><MicOff size={20} /></button>
          <div className="w-24 h-1 bg-[#1A1C23] rounded-full overflow-hidden">
            <div className="w-1/2 h-full bg-cyan-500"></div>
            <div className="w-1/2 h-full bg-[#7f8c8d]"></div>
          </div>
          <div className="w-24 h-1 bg-[#1A1C23] rounded-full overflow-hidden">
            <div className="w-1/2 h-full bg-volume2"></div>
            <div className="w-1/2 h-full bg-volumex"></div>
          </div>
        </div>
        <button
          onClick={onGoLive}
          className="px-6 py-2 bg-red-600 rounded-lg text-sm font-bold hover:bg-red-500"
        >
          {isLive ? 'LIVE' : 'Go LIVE'}
        </button>
      </div>
    </div>
  );
}
