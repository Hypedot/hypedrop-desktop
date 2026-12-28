import React, { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';

/** Toggles fullscreen for the closest `data-player` container, so its overlays stay usable. */
export default function FullscreenButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const sync = () => setActive(!!document.fullscreenElement?.contains(buttonRef.current));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void buttonRef.current?.closest('[data-player]')?.requestFullscreen();
  };

  const label = active ? 'Exit fullscreen' : 'Fullscreen';
  const Icon = active ? Minimize : Maximize;

  return (
    <button ref={buttonRef} type="button" onClick={toggle} title={label} aria-label={label} className="p-2 rounded-lg bg-black/60 hover:bg-black/80">
      <Icon size={16} />
    </button>
  );
}
