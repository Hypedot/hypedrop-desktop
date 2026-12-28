import React from 'react';
import { Flame, Megaphone } from 'lucide-react';

type Props = {
  variant: 'top' | 'sidebar';
  onRemoveAds: () => void;
};

export default function AdSlot({ variant, onRemoveAds }: Props) {
  if (variant === 'top') {
    return (
      <div className="w-full rounded-xl border border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-[#171A21] to-amber-500/10 px-4 py-2.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Megaphone size={16} className="text-cyan-400 flex-shrink-0" />
          <p className="text-[11px] text-[#A1A4B0] truncate">
            <span className="font-bold text-white">Sponsor Spotlight</span>
            <span className="mx-2 text-[#5E626F]">•</span>
            Gear up with HypeDrop Pro
          </p>
        </div>
        <button onClick={onRemoveAds} className="text-[10px] font-bold text-amber-300 hover:text-amber-200 whitespace-nowrap">
          Remove Ads
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-2xl border border-amber-500/20 bg-gradient-to-b from-amber-500/10 to-[#1A1C23]">
      <div className="flex items-center gap-2 text-amber-300">
        <Flame size={15} />
        <h3 className="text-xs font-semibold">Sponsor Card</h3>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-[#A1A4B0]">Unlock ad-free streaming and priority capture features.</p>
      <button onClick={onRemoveAds} className="mt-3 text-[10px] font-bold text-cyan-300 hover:text-cyan-200">
        Remove Ads
      </button>
    </div>
  );
}
