import React, { useId, useLayoutEffect, useRef, useState } from 'react';

type Props = {
  /** Number of marks around the edge. */
  marks: number;
  /** How much of the edge is lit, from 0 to 1. */
  filled: number;
  stroke?: number;
  /** Size of the two cut corners. */
  cut?: number;
  tone?: 'beam' | 'signal' | 'gold';
};

/** The edge of a frame, made of marks that light up. The app shows time and progress this way everywhere. */
export default function TickEdge({ marks, filled, stroke = 4, cut = 26, tone = 'beam' }: Props) {
  const id = useId();
  const mark = stroke <= 2 ? '8.2 1.8' : '7.6 2.4';
  const lit = Math.min(marks, Math.max(0, Math.round(filled * marks)));
  const ref = useRef<SVGSVGElement>(null);
  const [edge, setEdge] = useState('');
  useLayoutEffect(() => {
    const svg = ref.current!;
    const measure = () => {
      const a = stroke / 2, w = svg.clientWidth - a, h = svg.clientHeight - a;
      if (w > 0 && h > 0) setEdge(`M${a} ${a}H${w - cut}L${w} ${a + cut}V${h}H${a + cut}L${a} ${h - cut}Z`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [stroke, cut]);

  return (
    <svg ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" strokeWidth={stroke}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100%" y2="100%">
          <stop stopColor="#6C88FF" />
          <stop offset="1" stopColor="#A98BFF" />
        </linearGradient>
      </defs>
      <path d={edge} pathLength={marks * 10} strokeDasharray={mark} stroke="rgba(100,128,235,.36)" />
      {lit > 0 && (
        <path
          d={edge}
          pathLength={marks * 10}
          strokeDasharray={`${Array(lit).fill(mark).join(' ')} 0 ${marks * 10}`}
          stroke={tone === 'signal' ? '#FF4D5E' : tone === 'gold' ? '#FFCB66' : `url(#${id})`}
        />
      )}
    </svg>
  );
}
