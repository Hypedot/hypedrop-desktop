import React from 'react';

type Props = {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
};

/** The capture frame, filling up. */
export default function HypeLoader({ label = 'Loading HypeDrop Studio…', size = 'md' }: Props) {
  const width = size === 'sm' ? 56 : size === 'lg' ? 144 : 96;
  return (
    <div className="flex select-none flex-col items-center justify-center p-6" role="status" aria-label={label}>
      <svg width={width} height={width * 0.5625} viewBox="0 0 96 54" fill="none" strokeWidth="3" aria-hidden>
        <rect x="2" y="2" width="92" height="50" rx="12" stroke="rgba(255,255,255,.2)" />
        <rect className="loader-edge" x="2" y="2" width="92" height="50" rx="12" pathLength="100" strokeDasharray="28 72" stroke="#EAEEFF" strokeLinecap="round" />
      </svg>
      {label && <span className="mt-4 text-sm text-soft">{label}</span>}
    </div>
  );
}
