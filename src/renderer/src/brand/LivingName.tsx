import React, { useEffect, useRef, useState } from 'react';
import { effectsEnabled, onStrike } from '../lib/pulse';
import { STILL_NAME } from '../lib/graphics';
import BrandArt from './BrandArt';
import type { LivingNameHandle, Mood } from './nameEngine';

/** Building the 3D name takes a moment, so a screen opens first and gets it right after. */
const AFTER_OPENING_MS = 650;
/** Kept this long after it was last seen, so moving between screens is instant and a long game gets its memory back. */
const KEEP_MS = 30000;

type Shared = { canvas: HTMLCanvasElement; name: LivingNameHandle; still: boolean };
let shared: Shared | null = null;
let forget = 0;

const wantsStill = () => document.documentElement.classList.contains(STILL_NAME) || !effectsEnabled() || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function drop() {
  shared?.name.dispose();
  shared?.canvas.remove();
  shared = null;
}

/** One 3D name for the whole app. It moves to whichever screen shows it. */
async function borrow(host: HTMLElement, mood: Mood, wanted: () => boolean) {
  const { createLivingName } = await import('./nameEngine');
  if (!wanted()) return null;
  window.clearTimeout(forget);
  if (shared && shared.still !== wantsStill()) drop();
  if (shared) {
    host.prepend(shared.canvas);
    shared.name.mood(mood);
    return shared;
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'absolute inset-0 h-full w-full';
  host.prepend(canvas);
  try {
    const still = wantsStill();
    shared = { canvas, still, name: createLivingName(canvas, { still, mood }) };
  } catch (error) {
    canvas.remove();
    throw error;
  }
  return shared;
}

/** The 3D name. Until it is ready, and on a PC that cannot draw it, the flat name is shown in its place. */
export default function LivingName({ mood = 'calm', className = '' }: { mood?: Mood; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  const [ready, setReady] = useState(false);
  moodRef.current = mood;

  useEffect(() => {
    let here = true;
    let mine: Shared | null = null;
    const lost = () => { setReady(false); if (shared === mine) drop(); };
    const timer = window.setTimeout(() => {
      borrow(hostRef.current!, moodRef.current, () => here).then(item => {
        if (!item) return;
        mine = item;
        item.canvas.addEventListener('webglcontextlost', lost, { once: true });
        setReady(true);
      }).catch(error => console.warn('[Brand] The 3D name is not available here:', error?.message || error));
    }, shared ? 0 : AFTER_OPENING_MS);
    const stop = onStrike(() => mine?.name.strike());
    return () => {
      here = false;
      stop();
      window.clearTimeout(timer);
      if (!mine) return;
      mine.canvas.removeEventListener('webglcontextlost', lost);
      // The next screen may have taken it already.
      if (mine.canvas.parentElement && mine.canvas.parentElement !== hostRef.current && mine.canvas.isConnected) return;
      window.clearTimeout(forget);
      forget = window.setTimeout(() => { if (!shared?.canvas.isConnected) drop(); }, KEEP_MS);
    };
  }, []);

  useEffect(() => { if (ready) shared?.name.mood(mood); }, [mood, ready]);

  return (
    <div ref={hostRef} role="img" aria-label="Bragbolt" className={`relative ${className}`}>
      {!ready && <div className="absolute inset-0 grid place-items-center"><BrandArt label="" mood={mood} className="w-[62%] max-w-[560px]" /></div>}
    </div>
  );
}
