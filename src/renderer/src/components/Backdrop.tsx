import React from 'react';

/** Deep blue, with violet light falling in from the top right. */
export default function Backdrop({ bright }: { bright?: boolean }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-ink"
      style={{
        backgroundImage: [
          `radial-gradient(60% 75% at 96% -8%, rgba(82, 48, 190, ${bright ? 0.4 : 0.2}), transparent 70%)`,
          `radial-gradient(70% 80% at 0% 0%, rgba(18, 40, 150, ${bright ? 0.45 : 0.2}), transparent 72%)`,
          `linear-gradient(180deg, #07103A, #040A26 70%)`
        ].join(', ')
      }}
    />
  );
}
