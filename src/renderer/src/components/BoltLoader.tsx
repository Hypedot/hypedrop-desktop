import React from 'react';

type Props = {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
};

/** The capture frame, charging up. */
export default function BoltLoader({ label = 'Loading Bragbolt…', size = 'md' }: Props) {
  const width = size === 'sm' ? 56 : size === 'lg' ? 144 : 96;
  return (
    <div className="flex select-none flex-col items-center justify-center p-6" role="status" aria-label={label}>
      <svg width={width} height={width * 0.5625} viewBox="0 0 96 54" fill="none" strokeWidth="3" aria-hidden>
        <path d="M2 2H80L94 16V52H16L2 38Z" stroke="rgba(255,255,255,.2)" />
        <path className="loader-edge" d="M2 2H80L94 16V52H16L2 38Z" pathLength="100" strokeDasharray="28 72" stroke="#8FA6FF" />
        <path d="M54 12L38 29h9l-5 13 16-17h-9z" fill="#EAEEFF" />
      </svg>
      {label && <span className="mt-4 text-sm text-soft">{label}</span>}
    </div>
  );
}
