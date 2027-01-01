import React, { useEffect, useId, useMemo, useRef } from 'react';
import { motionAllowed, onStrike } from '../lib/pulse';
import { markSvg, wordmarkSvg } from './outlines';
import type { Mood } from './nameEngine';
import './brand.css';

type Props = { mark?: boolean; mood?: Mood; className?: string; label?: string };

/** The Bragbolt name or its B, flat and animated, for everywhere the 3D name would be too small. */
export default function BrandArt({ mark, mood = 'calm', className = '', label = 'Bragbolt' }: Props) {
  const id = useId().replace(/:/g, '');
  const ref = useRef<HTMLSpanElement>(null);
  const art = useMemo(() => ({ __html: mark ? markSvg(id) : wordmarkSvg(id) }), [id, mark]);

  useEffect(() => onStrike(() => {
    const element = ref.current;
    if (!element || !motionAllowed()) return;
    element.classList.remove('bb-struck');
    void element.offsetWidth;
    element.classList.add('bb-struck');
  }), []);

  return <span ref={ref} role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} data-mood={mood} className={`bb ${className}`} dangerouslySetInnerHTML={art} />;
}
