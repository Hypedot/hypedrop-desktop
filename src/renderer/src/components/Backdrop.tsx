import React from 'react';

/** Deep blue, with violet light falling in from the top right. */
export default function Backdrop({ bright }: { bright?: boolean }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-ink"
      style={{
        backgroundImage: [
          `radial-gradient(60% 75% at 96% -8%, rgba(118, 80, 240, ${bright ? 0.62 : 0.34}), transparent 70%)`,
          `radial-gradient(70% 80% at 0% 0%, rgba(36, 74, 224, ${bright ? 0.6 : 0.36}), transparent 72%)`,
          `linear-gradient(180deg, #0B1340, #060A1F 78%)`
        ].join(', ')
      }}
    />
  );
}
