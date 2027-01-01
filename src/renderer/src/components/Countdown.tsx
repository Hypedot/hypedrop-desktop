import React, { useEffect, useRef } from 'react';
import TickEdge from './TickEdge';
import { pulse, strike } from '../lib/pulse';

/** Three, two, one. The frame around the number closes as zero gets nearer. `value` 0 is the moment recording begins. */
export default function Countdown({ value, hotkey, onCancel }: { value: number; hotkey: string; onCancel: () => void }) {
  const numberRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    pulse({ ...middle, power: value ? 0.55 + (3 - value) * 0.2 : 1.5, tone: value ? 'beam' : 'signal', sparks: value ? 0 : 90 });
    if (!value) strike();
    numberRef.current?.animate(
      value
        ? [{ scale: 2.6, opacity: 0, filter: 'blur(14px)' }, { scale: 0.94, opacity: 1, filter: 'blur(0)', offset: 0.2 }, { scale: 1, opacity: 1, offset: 0.34 }, { scale: 0.86, opacity: 0.25 }]
        : [{ scale: 0.7 }, { scale: 1.25, offset: 0.35 }, { scale: 1.6, opacity: 0 }],
      { duration: value ? 1000 : 330, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }
    );
  }, [value]);

  return (
    <div className="fixed inset-0 z-[110] grid place-items-center" style={{ background: 'radial-gradient(circle, rgba(4,10,38,.93) 20%, rgba(4,10,38,.62))' }}>
      <div className="grid justify-items-center gap-8">
        <div className="relative grid h-[340px] w-[340px] place-items-center">
          <TickEdge marks={60} filled={1 - value / 3 + (value ? 1 / 3 : 0)} stroke={6} cut={74} tone={value ? 'beam' : 'signal'} />
          <p ref={numberRef} role="timer" aria-live="assertive" className={`numerals ${value ? 'text-[200px]' : 'text-[88px] text-signal'}`}>{value || 'REC'}</p>
        </div>
        <button onClick={onCancel} className={`btn-glass ${value ? '' : 'invisible'}`}>Cancel <kbd className="keycap bg-white/10">{hotkey}</kbd></button>
      </div>
    </div>
  );
}
