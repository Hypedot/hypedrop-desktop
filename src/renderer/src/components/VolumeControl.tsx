import React, { useEffect, useState } from 'react';
import { Volume, Volume1, Volume2 } from 'lucide-react';

const STORAGE_KEY = 'hd_viewer_volume';

/** Local playback volume only; it never touches the broadcast. */
export default function VolumeControl({ videoRef }: { videoRef: React.RefObject<HTMLVideoElement> }) {
  const [volume, setVolume] = useState(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY) ?? 100);
    return Number.isFinite(saved) ? Math.min(100, Math.max(0, saved)) : 100;
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume / 100;
  }, [volume, videoRef]);

  const Icon = volume === 0 ? Volume : volume < 50 ? Volume1 : Volume2;

  return (
    <div className="group flex items-center rounded-lg bg-black/60">
      <input
        type="range"
        min={0}
        max={100}
        value={volume}
        aria-label="Volume"
        onChange={e => {
          setVolume(Number(e.target.value));
          localStorage.setItem(STORAGE_KEY, e.target.value);
        }}
        className={`accent-[#7F97FF] transition-all duration-200 group-hover:w-24 group-hover:ml-3 group-hover:opacity-100 focus:w-24 focus:ml-3 focus:opacity-100 ${open ? 'w-24 ml-3 opacity-100' : 'w-0 opacity-0'}`}
      />
      <button type="button" onClick={() => setOpen(o => !o)} className="p-2" title={`Volume ${volume}%`} aria-label="Volume settings">
        <Icon size={16} />
      </button>
    </div>
  );
}
